import { format, parseISO } from 'date-fns';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getVehicleModel,
  PART_CATEGORY_ORDER,
  PART_CATEGORY_TITLES,
  vehicleModels,
} from '../maintenance/catalog';
import {
  DEFAULT_REMIND_INTERVAL_KM,
  FALLBACK_MONTHLY_KM,
  formatEstimatedTimeFromDays,
  getPartSummaries,
  logPartMaintenance,
  monthlyKmEstimate,
  recordOdo,
} from '../maintenance/engine';
import {
  applyForm,
  maintenanceToForm,
  parseOdo,
  removedPartNames,
  validateForm,
  type SetupItem,
} from '../maintenance/form';
import type {
  MaintenancePart,
  PartHealth,
  PartServiceRecord,
  PartSummary,
  ServiceAgeRange,
  UsageLevel,
  VehicleMaintenanceState,
} from '../maintenance/types';
import { translations } from '../i18n/translations';
import { scheduleOdoReminderForState } from '../services/maintenanceNotifications';
import { useScheduleStore } from '../store/scheduleStore';

interface Props {
  visible: boolean;
  maintenance: VehicleMaintenanceState | null;
  onClose: () => void;
  onChange: (next: VehicleMaintenanceState) => void;
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  primary?: boolean;
  dark?: boolean;
}

interface ServiceActionModalState {
  partId: string;
  partName: string;
  action: 'replace' | 'check';
  odoText: string;
  status: PartHealth;
}

const usageLevels: UsageLevel[] = ['light', 'occasional', 'frequent'];
const REMIND_PRESETS = [300, 500, 1000] as const;
const HEALTH_OPTIONS: PartHealth[] = ['ok', 'warning', 'danger', 'overdue'];

const URGENCY_META: Record<
  PartHealth,
  {
    label: string;
    barColor: string;
    badgeBg: string;
    badgeText: string;
    badgeBgDark: string;
    badgeTextDark: string;
  }
> = {
  ok: {
    label: 'Còn ổn',
    barColor: '#16a34a',
    badgeBg: '#dcfce7',
    badgeText: '#166534',
    badgeBgDark: 'rgba(34, 197, 94, 0.18)',
    badgeTextDark: '#4ade80',
  },
  warning: {
    label: 'Sắp tới mốc',
    barColor: '#f59e0b',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    badgeBgDark: 'rgba(245, 158, 11, 0.2)',
    badgeTextDark: '#fbbf24',
  },
  danger: {
    label: 'Cần làm sớm',
    barColor: '#ef4444',
    badgeBg: '#fee2e2',
    badgeText: '#b91c1c',
    badgeBgDark: 'rgba(239, 68, 68, 0.22)',
    badgeTextDark: '#f87171',
  },
  overdue: {
    label: 'Quá hạn',
    barColor: '#881337',
    badgeBg: '#ffe4e6',
    badgeText: '#881337',
    badgeBgDark: 'rgba(136, 19, 55, 0.45)',
    badgeTextDark: '#fda4af',
  },
};

function formatPartIntervalLabel(part: MaintenancePart): string {
  const chunks: string[] = [];
  if (part.intervalKm !== undefined) {
    const maxKm = part.maxIntervalKm ?? part.intervalKm;
    chunks.push(
      maxKm > part.intervalKm
        ? `${part.intervalKm.toLocaleString('vi-VN')}–${maxKm.toLocaleString('vi-VN')} km`
        : `${part.intervalKm.toLocaleString('vi-VN')} km`,
    );
  }
  if (part.intervalMonths !== undefined && part.intervalKm === undefined) {
    const maxM = part.maxIntervalMonths ?? part.intervalMonths;
    if (part.intervalMonths % 12 === 0 && maxM % 12 === 0) {
      const y1 = part.intervalMonths / 12;
      const y2 = maxM / 12;
      chunks.push(y2 > y1 ? `${y1}–${y2} năm` : `${y1} năm`);
    } else {
      chunks.push(
        maxM > part.intervalMonths
          ? `${part.intervalMonths}–${maxM} tháng`
          : `${part.intervalMonths} tháng`,
      );
    }
  }
  return chunks.join(' · ');
}

function formatRecordLine(record: PartServiceRecord): string {
  let dateStr = '';
  try {
    dateStr = format(parseISO(record.at), 'dd/MM/yy');
  } catch {
    dateStr = format(new Date(), 'dd/MM/yy');
  }
  const odoStr = `${record.odo.toLocaleString('vi-VN')} km`;
  if (record.action === 'replace') {
    return `${dateStr} · ${odoStr} · Thay mới`;
  }
  return `${dateStr} · ${odoStr} · Kiểm tra (${URGENCY_META[record.status].label})`;
}

const Button = ({ title, onPress, primary = false, dark = false }: ButtonProps) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={[
      styles.button,
      dark && styles.buttonDark,
      primary && styles.primary,
    ]}
  >
    <Text
      style={[
        styles.buttonText,
        dark && styles.buttonTextDark,
        primary && styles.primaryText,
      ]}
    >
      {title}
    </Text>
  </Pressable>
);

const emptySetupItem = (): SetupItem => ({
  source: 'unknown',
  odo: '',
  age: 'unknown',
});

export function VehicleMaintenanceModal({
  visible,
  maintenance,
  onClose,
  onChange,
}: Props) {
  const insets = useSafeAreaInsets();
  const { language, theme } = useScheduleStore();
  const dark = theme === 'dark';
  const t = translations[language];

  const [modelId, setModelId] = useState<string>(vehicleModels[0].id);
  const [setupOdoText, setSetupOdoText] = useState('');
  const [quickOdoText, setQuickOdoText] = useState('');
  const [remindKmText, setRemindKmText] = useState(String(DEFAULT_REMIND_INTERVAL_KM));
  const [customRemindInput, setCustomRemindInput] = useState(false);
  const [showAdvancedUsage, setShowAdvancedUsage] = useState(false);
  const [dustFlood, setDustFlood] = useState<UsageLevel>('light');
  const [heavyLoad, setHeavyLoad] = useState<UsageLevel>('light');
  const [setup, setSetup] = useState<Record<string, SetupItem>>({});
  const [isEditing, setIsEditing] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [serviceDialog, setServiceDialog] =
    useState<ServiceActionModalState | null>(null);

  const model = getVehicleModel(modelId) ?? vehicleModels[0];
  const summaries = useMemo(
    () => (maintenance ? getPartSummaries(maintenance) : []),
    [maintenance],
  );
  const speed = useMemo(
    () =>
      maintenance
        ? monthlyKmEstimate(maintenance.odoHistory, maintenance.defaultMonthlyKm)
        : null,
    [maintenance],
  );

  const showSetup = !maintenance || isEditing;
  const topSafePadding = Math.max(insets.top, Platform.OS === 'ios' ? 54 : 18);
  const bottomSafePadding = Math.max(insets.bottom, 24);

  const usageLabels: Record<UsageLevel, string> = {
    light: t.maintenanceUsageLight,
    occasional: t.maintenanceUsageOccasional,
    frequent: t.maintenanceUsageFrequent,
  };
  const ageOptions: { key: Exclude<ServiceAgeRange, 'unknown'>; label: string }[] = [
    { key: 'under-1', label: t.maintenanceAgeUnder1 },
    { key: '1-3', label: t.maintenanceAge1To3 },
    { key: '3-6', label: t.maintenanceAge3To6 },
    { key: '6-12', label: t.maintenanceAge6To12 },
    { key: '1-2y', label: t.maintenanceAge1To2 },
    { key: 'over-2y', label: t.maintenanceAgeOver2 },
  ];

  const toggleDrawer = (partId: string) => {
    setExpandedIds((prev) => ({ ...prev, [partId]: !prev[partId] }));
  };

  const setupFor = (id: string): SetupItem => setup[id] ?? emptySetupItem();
  const updateSetup = (id: string, patch: Partial<SetupItem>) => {
    setSetup((current) => ({
      ...current,
      [id]: { ...(current[id] ?? emptySetupItem()), ...patch },
    }));
  };

  const loadSetup = (state: VehicleMaintenanceState) => {
    const form = maintenanceToForm(state);
    setModelId(form.modelId);
    setSetupOdoText(form.odoText);
    const rKm = form.remindIntervalKm ?? String(DEFAULT_REMIND_INTERVAL_KM);
    setRemindKmText(rKm);
    setCustomRemindInput(!REMIND_PRESETS.includes(Number(rKm) as 300 | 500 | 1000));
    setDustFlood(form.dustFlood);
    setHeavyLoad(form.heavyLoad);
    setShowAdvancedUsage(form.dustFlood !== 'light' || form.heavyLoad !== 'light');
    setSetup(form.setup);
  };

  const openSetup = () => {
    if (maintenance) loadSetup(maintenance);
    setIsEditing(true);
  };

  const saveSetup = async (keepHistory: boolean) => {
    let next: VehicleMaintenanceState;
    try {
      next = applyForm(
        maintenance,
        {
          modelId,
          odoText: setupOdoText,
          monthlyKm: String(maintenance?.defaultMonthlyKm ?? FALLBACK_MONTHLY_KM),
          remindIntervalKm: remindKmText,
          dustFlood,
          heavyLoad,
          setup,
        },
        keepHistory,
      );
    } catch (error) {
      Alert.alert(
        'Dữ liệu chưa hợp lệ',
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại.',
      );
      return;
    }

    onChange(next);
    setIsEditing(false);
    await scheduleOdoReminderForState(next).catch(() => {});
  };

  const continueSetup = () => {
    const oldModel = maintenance ? getVehicleModel(maintenance.modelId) : undefined;
    if (maintenance && oldModel && oldModel.id !== model.id) {
      const removed = removedPartNames(maintenance, model.id);
      const message = [
        ...(removed.length ? [`Loại xe mới không có: ${removed.join(', ')}.`] : []),
        'Giữ lịch sử các mục trùng nhau hay xóa mới?',
      ].join('\n');
      Alert.alert('Đổi loại xe', message, [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa lịch sử',
          style: 'destructive',
          onPress: () => void saveSetup(false),
        },
        {
          text: 'Giữ lịch sử',
          onPress: () => void saveSetup(true),
        },
      ]);
      return;
    }
    void saveSetup(true);
  };

  const finishSetup = () => {
    const setupParts = model.parts.filter((part) => part.kind !== 'SYMPTOM_ONLY');
    const form = {
      modelId: model.id,
      odoText: setupOdoText,
      monthlyKm: String(maintenance?.defaultMonthlyKm ?? FALLBACK_MONTHLY_KM),
      remindIntervalKm: remindKmText,
      dustFlood,
      heavyLoad,
      setup: Object.fromEntries(setupParts.map((part) => [part.id, setupFor(part.id)])),
    };
    const validationError = validateForm(form);
    if (validationError) {
      Alert.alert('Dữ liệu chưa hợp lệ', validationError);
      return;
    }
    const odo = parseOdo(setupOdoText);
    if (odo === null) {
      Alert.alert('Dữ liệu chưa hợp lệ', 'ODO phải là số nguyên không âm.');
      return;
    }

    if (maintenance && odo < maintenance.odo) {
      Alert.alert(t.maintenanceOdoLowerTitle, t.maintenanceOdoLowerMessage, [
        { text: t.cancelBtn, style: 'cancel' },
        {
          text: t.maintenanceOdoLowerAction,
          style: 'destructive',
          onPress: continueSetup,
        },
      ]);
      return;
    }

    continueSetup();
  };

  const submitOdo = async () => {
    if (!maintenance) return;
    const odo = parseOdo(quickOdoText.trim());
    if (odo === null) {
      Alert.alert('ODO không hợp lệ', 'Nhập số km bằng số nguyên không âm.');
      return;
    }
    try {
      const next = recordOdo(maintenance, odo);
      onChange(next);
      setQuickOdoText('');
      await scheduleOdoReminderForState(next).catch(() => {});
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật ODO',
        error instanceof Error ? error.message : 'Dữ liệu chưa hợp lệ.',
      );
    }
  };

  const handleQuickChangeRemindInterval = async (km: number) => {
    if (!maintenance) return;
    const next: VehicleMaintenanceState = {
      ...maintenance,
      remindIntervalKm: km,
    };
    onChange(next);
    setRemindKmText(String(km));
    await scheduleOdoReminderForState(next).catch(() => {});
  };

  const openServiceDialog = (
    item: PartSummary,
    action: 'replace' | 'check',
  ) => {
    if (!maintenance) return;
    setServiceDialog({
      partId: item.part.id,
      partName: item.part.name,
      action,
      odoText: String(maintenance.odo),
      status: action === 'replace' ? 'ok' : item.status,
    });
  };

  const submitServiceDialog = async () => {
    if (!maintenance || !serviceDialog) return;
    const enteredOdo = parseOdo(serviceDialog.odoText.trim());
    if (enteredOdo === null) {
      Alert.alert('ODO không hợp lệ', 'Vui lòng nhập số nguyên không âm.');
      return;
    }
    try {
      const next = logPartMaintenance(maintenance, {
        partId: serviceDialog.partId,
        odo: enteredOdo,
        action: serviceDialog.action,
        status: serviceDialog.status,
      });
      onChange(next);
      setExpandedIds((prev) => ({ ...prev, [serviceDialog.partId]: true }));
      setServiceDialog(null);
      await scheduleOdoReminderForState(next).catch(() => {});
    } catch (error) {
      Alert.alert(
        'Không thể lưu',
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại số ODO.',
      );
    }
  };

  const closeModal = () => {
    setServiceDialog(null);
    setIsEditing(false);
    onClose();
  };

  const renderDrawerContent = (item: PartSummary) => (
    <View style={[styles.drawerBody, dark && styles.drawerBodyDark]}>
      {item.part.guideNote ? (
        <Text style={[styles.purposeText, dark && styles.subDark]}>
          {item.part.guideNote}
        </Text>
      ) : null}

      <View style={[styles.historyBox, dark && styles.historyBoxDark]}>
        <View style={styles.historyHeaderRow}>
          <Text style={[styles.historyTitle, dark && styles.textDark]}>
            Lịch sử gần nhất
          </Text>
          <Text style={styles.replaceCountText}>
            Đã thay: {item.replaceCount} lần
          </Text>
        </View>

        {item.serviceHistory.length === 0 ? (
          <Text style={[styles.historyEmptyText, dark && styles.subDark]}>
            Chưa có lịch sử
          </Text>
        ) : (
          item.serviceHistory.map((rec, idx) => (
            <View key={`${rec.at}-${idx}`} style={styles.historyLineRow}>
              <View
                style={[
                  styles.historyDot,
                  { backgroundColor: URGENCY_META[rec.status].barColor },
                ]}
              />
              <Text style={[styles.historyLineText, dark && styles.textDark]}>
                {formatRecordLine(rec)}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );

  const renderPartSummaryCard = (item: PartSummary) => {
    const isExpanded = !!expandedIds[item.part.id];
    const meta = URGENCY_META[item.status];

    if (item.part.kind === 'SYMPTOM_ONLY') {
      const hasInspected = item.serviceHistory.length > 0;
      return (
        <View
          key={item.part.id}
          style={[
            styles.card,
            styles.symptomCard,
            dark && styles.cardDark,
            hasInspected &&
              item.status === 'overdue' &&
              (dark ? styles.overdueDark : styles.overdue),
            hasInspected &&
              item.status === 'danger' &&
              (dark ? styles.dangerDark : styles.danger),
            hasInspected &&
              item.status === 'warning' &&
              (dark ? styles.warningDark : styles.warning),
          ]}
        >
          <Pressable
            onPress={() => toggleDrawer(item.part.id)}
            style={styles.partHeaderRow}
          >
            <Text style={[styles.strong, styles.flexTitle, dark && styles.textDark]}>
              {item.part.name}
            </Text>
            <View style={styles.headerRightGroup}>
              {hasInspected ? (
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: dark ? meta.badgeBgDark : meta.badgeBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: dark ? meta.badgeTextDark : meta.badgeText },
                    ]}
                  >
                    {meta.label}
                  </Text>
                </View>
              ) : (
                <View style={[styles.statusBadge, styles.symptomBadge]}>
                  <Text style={styles.symptomBadgeText}>Theo dõi</Text>
                </View>
              )}
              <View style={[styles.chevronBox, dark && styles.chevronBoxDark]}>
                <Text style={[styles.chevronArrow, dark && styles.textDark]}>
                  {isExpanded ? '▴' : '▾'}
                </Text>
              </View>
            </View>
          </Pressable>

          {hasInspected && (
            <View style={[styles.urgencyTrack, dark && styles.urgencyTrackDark]}>
              <View
                style={[
                  styles.urgencyFill,
                  {
                    width: `${Math.max(15, item.urgencyPct)}%`,
                    backgroundColor: meta.barColor,
                  },
                ]}
              />
            </View>
          )}

          <View style={styles.row}>
            <Button
              title="Vừa thay mới"
              onPress={() => openServiceDialog(item, 'replace')}
              dark={dark}
            />
            <Button
              title="Vừa kiểm tra"
              onPress={() => openServiceDialog(item, 'check')}
              dark={dark}
            />
          </View>

          {isExpanded && renderDrawerContent(item)}
        </View>
      );
    }

    const intervalText = formatPartIntervalLabel(item.part);

    const detailSegments: string[] = [];
    if (item.status === 'overdue') {
      if (
        item.wearKm !== null &&
        item.effectiveMinKm !== null &&
        item.effectiveMaxKm !== null
      ) {
        const rangeStr =
          item.effectiveMaxKm > item.effectiveMinKm
            ? `${item.effectiveMinKm.toLocaleString('vi-VN')}–${item.effectiveMaxKm.toLocaleString('vi-VN')}`
            : item.effectiveMaxKm.toLocaleString('vi-VN');
        detailSegments.push(
          `Đã đi ${item.wearKm.toLocaleString('vi-VN')} / ${rangeStr} km`,
        );
      }
      if (item.overKm > 0) {
        detailSegments.push(`quá hạn ${item.overKm.toLocaleString('vi-VN')} km`);
      }
      if (item.overMonths > 0) {
        detailSegments.push(`quá ${item.overMonths.toLocaleString('vi-VN')} tháng`);
      }
    } else {
      if (
        item.wearKm !== null &&
        item.effectiveMinKm !== null &&
        item.effectiveMaxKm !== null
      ) {
        const rangeStr =
          item.effectiveMaxKm > item.effectiveMinKm
            ? `${item.effectiveMinKm.toLocaleString('vi-VN')}–${item.effectiveMaxKm.toLocaleString('vi-VN')}`
            : item.effectiveMaxKm.toLocaleString('vi-VN');
        detailSegments.push(
          `Đã đi ${item.wearKm.toLocaleString('vi-VN')} / ${rangeStr} km`,
        );

        if (item.remainingKm !== null && item.remainingKm > 0) {
          detailSegments.push(`còn ${item.remainingKm.toLocaleString('vi-VN')} km tới mốc`);
        } else if (item.remainingMaxKm !== null && item.remainingMaxKm >= 0) {
          detailSegments.push(
            `còn tối đa ${item.remainingMaxKm.toLocaleString('vi-VN')} km`,
          );
        }
      } else if (item.remainingMonths !== null) {
        const remM =
          item.remainingMonths > 0
            ? item.remainingMonths
            : (item.remainingMaxMonths ?? 0);
        detailSegments.push(`Còn ~${remM} tháng`);
      }

      if (
        item.estimatedDaysRemaining !== null &&
        item.estimatedDaysRemaining > 0
      ) {
        detailSegments.push(
          formatEstimatedTimeFromDays(item.estimatedDaysRemaining, language),
        );
      }
    }

    const check = item.checkMilestone;
    let checkText: string | null = null;
    if (check) {
      const checkRangeLabel =
        check.maxKm > check.minKm
          ? `${check.minKm.toLocaleString('vi-VN')}–${check.maxKm.toLocaleString('vi-VN')} km`
          : `${check.minKm.toLocaleString('vi-VN')} km`;
      if (check.overKm > 0) {
        checkText = `Kiểm tra định kỳ (${checkRangeLabel}): quá ${check.overKm.toLocaleString('vi-VN')} km`;
      } else if (check.due) {
        checkText = `Kiểm tra định kỳ (${checkRangeLabel}): đã tới mốc`;
      } else {
        const estStr =
          check.estimatedDaysRemaining !== null && check.estimatedDaysRemaining > 0
            ? ` (${formatEstimatedTimeFromDays(check.estimatedDaysRemaining, language)})`
            : '';
        checkText = `Kiểm tra mỗi ${checkRangeLabel}: còn ${check.remainingKm.toLocaleString('vi-VN')} km${estStr}`;
      }
    }

    return (
      <View
        key={item.part.id}
        style={[
          styles.card,
          dark && styles.cardDark,
          item.status === 'overdue' &&
            (dark ? styles.overdueDark : styles.overdue),
          item.status === 'danger' &&
            (dark ? styles.dangerDark : styles.danger),
          item.status === 'warning' &&
            (dark ? styles.warningDark : styles.warning),
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => toggleDrawer(item.part.id)}
          style={styles.partHeaderRow}
        >
          <Text style={[styles.strong, styles.flexTitle, dark && styles.textDark]}>
            {item.part.name}
            {intervalText ? (
              <Text style={[styles.partIntervalInline, dark && styles.textDark]}>
                {' '}· {intervalText}
              </Text>
            ) : null}
          </Text>

          <View style={styles.headerRightGroup}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: dark ? meta.badgeBgDark : meta.badgeBg },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: dark ? meta.badgeTextDark : meta.badgeText },
                ]}
              >
                {meta.label}
              </Text>
            </View>
            <View style={[styles.chevronBox, dark && styles.chevronBoxDark]}>
              <Text style={[styles.chevronArrow, dark && styles.textDark]}>
                {isExpanded ? '▴' : '▾'}
              </Text>
            </View>
          </View>
        </Pressable>

        {/* Thanh mức độ nguy cấp 4 cấp màu */}
        <View style={[styles.urgencyTrack, dark && styles.urgencyTrackDark]}>
          <View
            style={[
              styles.urgencyFill,
              {
                width: `${Math.max(6, Math.min(100, item.urgencyPct))}%`,
                backgroundColor: meta.barColor,
              },
            ]}
          />
        </View>

        {detailSegments.length > 0 && (
          <Text style={[styles.detailLine, dark && styles.textDark]}>
            {detailSegments.join(' · ')}
          </Text>
        )}

        {checkText && (
          <Text
            style={[
              styles.checkLine,
              check?.due ? styles.checkLineDue : dark && styles.textDark,
            ]}
          >
            • {checkText}
          </Text>
        )}

        <View style={styles.row}>
          <Button
            title="Vừa thay mới"
            onPress={() => openServiceDialog(item, 'replace')}
            dark={dark}
          />
          <Button
            title="Vừa kiểm tra"
            onPress={() => openServiceDialog(item, 'check')}
            dark={dark}
          />
        </View>

        {isExpanded && renderDrawerContent(item)}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={closeModal}
    >
      <StatusBar style={dark ? 'light' : 'dark'} hidden={false} />
      <View style={[styles.root, dark && styles.rootDark]}>
        <View
          style={[
            styles.header,
            dark && styles.headerDark,
            { paddingTop: topSafePadding },
          ]}
        >
          <Text style={[styles.title, dark && styles.textDark]}>Bảo dưỡng xe</Text>
          <Button title="Đóng" onPress={closeModal} dark={dark} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: bottomSafePadding },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {showSetup ? (
            <>
              <View style={[styles.card, dark && styles.cardDark]}>
                <Text style={[styles.label, dark && styles.textDark]}>Loại xe</Text>
                <View style={styles.row}>
                  {vehicleModels.map((item) => (
                    <Button
                      key={item.id}
                      title={item.name}
                      onPress={() => setModelId(item.id)}
                      primary={item.id === model.id}
                      dark={dark}
                    />
                  ))}
                </View>

                <Text style={[styles.label, dark && styles.textDark]}>
                  ODO hiện tại (km)
                </Text>
                <TextInput
                  style={[styles.input, dark && styles.inputDark]}
                  keyboardType="number-pad"
                  placeholder="Ví dụ: 12000"
                  placeholderTextColor="#94a3b8"
                  value={setupOdoText}
                  onChangeText={setSetupOdoText}
                />

                <Text style={[styles.label, dark && styles.textDark]}>
                  Nhắc hỏi ODO mỗi
                </Text>
                <View style={styles.row}>
                  {REMIND_PRESETS.map((preset) => (
                    <Button
                      key={preset}
                      title={`${preset.toLocaleString('vi-VN')} km`}
                      onPress={() => {
                        setCustomRemindInput(false);
                        setRemindKmText(String(preset));
                      }}
                      primary={!customRemindInput && Number(remindKmText) === preset}
                      dark={dark}
                    />
                  ))}
                  <Button
                    title="Tùy chỉnh"
                    onPress={() => setCustomRemindInput(true)}
                    primary={customRemindInput}
                    dark={dark}
                  />
                </View>
                {customRemindInput && (
                  <TextInput
                    style={[styles.input, dark && styles.inputDark]}
                    keyboardType="number-pad"
                    placeholder="Nhập số km (>= 100)"
                    placeholderTextColor="#94a3b8"
                    value={remindKmText}
                    onChangeText={setRemindKmText}
                  />
                )}
              </View>

              <Pressable
                onPress={() => setShowAdvancedUsage((v) => !v)}
                style={[styles.collapseToggle, dark && styles.cardDark]}
              >
                <Text style={[styles.collapseTitle, dark && styles.textDark]}>
                  Điều kiện khắc nghiệt
                </Text>
                <Text style={[styles.collapseAction, dark && styles.subDark]}>
                  {showAdvancedUsage ? '▴' : '▾'}
                </Text>
              </Pressable>

              {showAdvancedUsage && (
                <View style={[styles.card, dark && styles.cardDark]}>
                  <Text style={[styles.labelSmall, dark && styles.textDark]}>
                    {t.maintenanceDustFloodTitle}
                  </Text>
                  <View style={styles.row}>
                    {usageLevels.map((lv) => (
                      <Button
                        key={lv}
                        title={usageLabels[lv]}
                        onPress={() => setDustFlood(lv)}
                        primary={dustFlood === lv}
                        dark={dark}
                      />
                    ))}
                  </View>

                  <Text style={[styles.labelSmall, dark && styles.textDark]}>
                    {t.maintenanceHeavyLoadTitle}
                  </Text>
                  <View style={styles.row}>
                    {usageLevels.map((lv) => (
                      <Button
                        key={lv}
                        title={usageLabels[lv]}
                        onPress={() => setHeavyLoad(lv)}
                        primary={heavyLoad === lv}
                        dark={dark}
                      />
                    ))}
                  </View>
                </View>
              )}

              {PART_CATEGORY_ORDER.map((categoryId) => {
                const partsInCategory = model.parts.filter(
                  (p) => p.category === categoryId && p.kind !== 'SYMPTOM_ONLY',
                );
                if (partsInCategory.length === 0) return null;
                return (
                  <View key={categoryId} style={styles.categoryGroup}>
                    <Text style={[styles.categoryHeader, dark && styles.textDark]}>
                      {PART_CATEGORY_TITLES[categoryId]}
                    </Text>
                    {partsInCategory.map((part) => {
                      const item = setupFor(part.id);
                      const intervalText = formatPartIntervalLabel(part);
                      return (
                        <View key={part.id} style={[styles.card, dark && styles.cardDark]}>
                          <Text style={[styles.strong, dark && styles.textDark]}>
                            {part.name}
                            {intervalText ? (
                              <Text style={[styles.partIntervalInline, dark && styles.textDark]}>
                                {' '}· {intervalText}
                              </Text>
                            ) : null}
                          </Text>
                          <View style={styles.row}>
                            {part.kind !== 'TIME_ONLY' && (
                              <Button
                                title="Nhớ ODO"
                                onPress={() => updateSetup(part.id, { source: 'exact' })}
                                primary={item.source === 'exact'}
                                dark={dark}
                              />
                            )}
                            <Button
                              title="Nhớ thời gian"
                              onPress={() => updateSetup(part.id, { source: 'estimated' })}
                              primary={item.source === 'estimated'}
                              dark={dark}
                            />
                            <Button
                              title="Không nhớ"
                              onPress={() =>
                                updateSetup(part.id, {
                                  source: 'unknown',
                                  age: 'unknown',
                                })
                              }
                              primary={item.source === 'unknown'}
                              dark={dark}
                            />
                          </View>

                          {item.source === 'exact' && part.kind !== 'TIME_ONLY' ? (
                            <TextInput
                              style={[styles.input, dark && styles.inputDark]}
                              keyboardType="number-pad"
                              placeholder="ODO lúc thay gần nhất"
                              placeholderTextColor="#94a3b8"
                              value={item.odo}
                              onChangeText={(value) => updateSetup(part.id, { odo: value })}
                            />
                          ) : item.source === 'estimated' ? (
                            <View style={styles.row}>
                              {ageOptions.map((age) => (
                                <Button
                                  key={age.key}
                                  title={age.label}
                                  onPress={() => updateSetup(part.id, { age: age.key })}
                                  primary={item.age === age.key}
                                  dark={dark}
                                />
                              ))}
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                );
              })}

              <Button
                title="Lưu thiết lập"
                onPress={finishSetup}
                primary
                dark={dark}
              />
            </>
          ) : maintenance ? (
            <>
              {/* Khung ODO tối giản */}
              <View style={[styles.card, dark && styles.cardDark]}>
                <View style={styles.summaryHeaderRow}>
                  <Text style={[styles.vehicleTitle, dark && styles.textDark]}>
                    {getVehicleModel(maintenance.modelId)?.id === 'underbone'
                      ? 'Xe số'
                      : 'Xe tay ga'}{' '}
                    · {maintenance.odo.toLocaleString('vi-VN')} km
                  </Text>
                  {speed?.learned && (
                    <Text style={[styles.badgeText, dark && styles.subDark]}>
                      ~{speed.value.toLocaleString('vi-VN')} km/tháng
                    </Text>
                  )}
                </View>

                <View style={styles.odoUpdateRow}>
                  <TextInput
                    style={[styles.input, styles.odoFlexInput, dark && styles.inputDark]}
                    keyboardType="number-pad"
                    placeholder="Nhập ODO mới..."
                    placeholderTextColor="#94a3b8"
                    value={quickOdoText}
                    onChangeText={setQuickOdoText}
                  />
                  <Button
                    title="Cập nhật"
                    onPress={() => void submitOdo()}
                    primary
                    dark={dark}
                  />
                </View>

                <View style={styles.thresholdSection}>
                  <Text style={[styles.thresholdLabel, dark && styles.subDark]}>
                    Nhắc mỗi:
                  </Text>
                  <View style={styles.row}>
                    {REMIND_PRESETS.map((km) => (
                      <Button
                        key={km}
                        title={`${km.toLocaleString('vi-VN')} km`}
                        onPress={() => void handleQuickChangeRemindInterval(km)}
                        primary={
                          (maintenance.remindIntervalKm ?? DEFAULT_REMIND_INTERVAL_KM) === km
                        }
                        dark={dark}
                      />
                    ))}
                  </View>
                </View>
              </View>

              {/* Chú giải 4 màu gọn trên 1 thanh */}
              <View style={[styles.legendBar, dark && styles.cardDark]}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#16a34a' }]} />
                  <Text style={[styles.legendText, dark && styles.subDark]}>Ổn</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
                  <Text style={[styles.legendText, dark && styles.subDark]}>Sắp tới</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
                  <Text style={[styles.legendText, dark && styles.subDark]}>Sớm</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#881337' }]} />
                  <Text style={[styles.legendText, dark && styles.subDark]}>Quá hạn</Text>
                </View>
              </View>

              {PART_CATEGORY_ORDER.map((categoryId) => {
                const groupItems = summaries.filter(
                  (s) => s.part.category === categoryId,
                );
                if (groupItems.length === 0) return null;
                return (
                  <View key={categoryId} style={styles.categoryGroup}>
                    <Text style={[styles.categoryHeader, dark && styles.textDark]}>
                      {PART_CATEGORY_TITLES[categoryId]}
                    </Text>
                    {groupItems.map(renderPartSummaryCard)}
                  </View>
                );
              })}

              <Button title="Thiết lập lại xe" onPress={openSetup} dark={dark} />
            </>
          ) : null}
        </ScrollView>

        {/* Hộp thoại tối giản khi bấm Vừa thay mới / Vừa kiểm tra */}
        {serviceDialog && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.dialogOverlay}
          >
            <View style={[styles.dialogCard, dark && styles.cardDark]}>
              <Text style={[styles.dialogTitle, dark && styles.textDark]}>
                {serviceDialog.action === 'replace' ? 'Thay mới' : 'Kiểm tra'} ·{' '}
                {serviceDialog.partName}
              </Text>

              <Text style={[styles.labelSmall, dark && styles.textDark]}>
                ODO hiện tại (km)
              </Text>
              <TextInput
                style={[styles.input, dark && styles.inputDark]}
                keyboardType="number-pad"
                value={serviceDialog.odoText}
                onChangeText={(val) =>
                  setServiceDialog((prev) =>
                    prev ? { ...prev, odoText: val } : null,
                  )
                }
                placeholder="Nhập ODO"
                placeholderTextColor="#94a3b8"
              />

              {serviceDialog.action === 'check' && (
                <View style={styles.statusPickerSection}>
                  <Text style={[styles.labelSmall, dark && styles.textDark]}>
                    Tình trạng
                  </Text>
                  <View style={styles.statusGrid}>
                    {HEALTH_OPTIONS.map((opt) => {
                      const optMeta = URGENCY_META[opt];
                      const selected = serviceDialog.status === opt;
                      return (
                        <Pressable
                          key={opt}
                          onPress={() =>
                            setServiceDialog((prev) =>
                              prev ? { ...prev, status: opt } : null,
                            )
                          }
                          style={[
                            styles.statusOptionBtn,
                            dark && styles.buttonDark,
                            selected && {
                              borderColor: optMeta.barColor,
                              backgroundColor: dark
                                ? optMeta.badgeBgDark
                                : optMeta.badgeBg,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.legendDot,
                              { backgroundColor: optMeta.barColor },
                            ]}
                          />
                          <Text
                            style={[
                              styles.statusOptionText,
                              dark && styles.textDark,
                              selected && {
                                color: dark
                                  ? optMeta.badgeTextDark
                                  : optMeta.badgeText,
                                fontWeight: '800',
                              },
                            ]}
                          >
                            {optMeta.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={styles.dialogActionsRow}>
                <Button
                  title="Hủy"
                  onPress={() => setServiceDialog(null)}
                  dark={dark}
                />
                <Button
                  title="Lưu"
                  onPress={() => void submitServiceDialog()}
                  primary
                  dark={dark}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f5f5f7' },
  rootDark: { backgroundColor: '#0b1120' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerDark: {
    backgroundColor: '#111827',
    borderBottomColor: '#1e293b',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#111827' },
  content: { padding: 18, gap: 12 },
  purposeText: { color: '#475569', lineHeight: 19, fontSize: 13 },
  label: { fontSize: 14, fontWeight: '700', color: '#1e293b', marginTop: 2 },
  labelSmall: { fontSize: 13, fontWeight: '700', color: '#1e293b' },
  categoryGroup: { gap: 10, marginTop: 4 },
  categoryHeader: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 4,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#ffffff',
  },
  buttonDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  primary: { backgroundColor: '#f59e0b', borderColor: '#f59e0b' },
  buttonText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  buttonTextDark: { color: '#e2e8f0' },
  primaryText: { color: '#111827' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: 16,
  },
  inputDark: {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    color: '#f8fafc',
  },
  card: {
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardDark: {
    backgroundColor: '#111827',
    borderColor: '#334155',
  },
  symptomCard: {
    borderStyle: 'dashed',
    borderColor: '#94a3b8',
  },
  collapseToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  collapseTitle: {
    flex: 1,
    fontWeight: '700',
    color: '#1e293b',
    fontSize: 14,
  },
  collapseAction: {
    color: '#64748b',
    fontWeight: '800',
    fontSize: 15,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  vehicleTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  badgeText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '700',
  },
  odoUpdateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  odoFlexInput: {
    flex: 1,
  },
  thresholdSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  thresholdLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  legendBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  partHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chevronBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronBoxDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  chevronArrow: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
  },
  flexTitle: {
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  symptomBadge: {
    backgroundColor: '#e2e8f0',
  },
  symptomBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  urgencyTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
  },
  urgencyTrackDark: {
    backgroundColor: '#1e293b',
  },
  urgencyFill: {
    height: '100%',
    borderRadius: 4,
  },
  detailLine: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
    lineHeight: 19,
  },
  partIntervalInline: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  checkLine: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    lineHeight: 18,
  },
  checkLineDue: {
    color: '#d97706',
    fontWeight: '800',
  },
  drawerBody: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  drawerBodyDark: {
    borderTopColor: '#334155',
  },
  historyBox: {
    gap: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  historyBoxDark: {
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
  },
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  replaceCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#d97706',
  },
  historyEmptyText: {
    fontSize: 12,
    color: '#94a3b8',
  },
  historyLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  historyLineText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e293b',
  },
  dialogOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 50,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    padding: 18,
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  statusPickerSection: {
    gap: 8,
    marginTop: 2,
  },
  statusGrid: {
    gap: 8,
  },
  statusOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  statusOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  dialogActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  strong: { fontWeight: '800', color: '#1e293b', fontSize: 15 },
  textDark: { color: '#f8fafc' },
  subDark: { color: '#94a3b8' },
  warning: { borderColor: '#fbbf24', backgroundColor: '#fffbeb' },
  warningDark: { borderColor: '#d97706', backgroundColor: 'rgba(245, 158, 11, 0.1)' },
  danger: { borderColor: '#f87171', backgroundColor: '#fef2f2' },
  dangerDark: { borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.12)' },
  overdue: { borderColor: '#9f1239', backgroundColor: '#fff1f2' },
  overdueDark: { borderColor: '#be123c', backgroundColor: 'rgba(136, 19, 55, 0.22)' },
});
