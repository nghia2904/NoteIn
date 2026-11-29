import { format } from 'date-fns';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import { getVehicleModel, vehicleModels } from '../maintenance/catalog';
import {
  DEFAULT_REMIND_INTERVAL_KM,
  FALLBACK_MONTHLY_KM,
  formatEstimatedTimeFromDays,
  getNextOdoReminderPlan,
  getPartSummaries,
  monthlyKmEstimate,
  odoUpdatedDaysAgo,
  recordOdo,
  servicePart,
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

const usageLevels: UsageLevel[] = ['light', 'occasional', 'frequent'];
const REMIND_PRESETS = [300, 500, 1000] as const;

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

interface UsageSelectorProps {
  title: string;
  description: string;
  value: UsageLevel;
  labels: Record<UsageLevel, string>;
  dark: boolean;
  onChange: (value: UsageLevel) => void;
}

function UsageSelector({
  title,
  description,
  value,
  labels,
  dark,
  onChange,
}: UsageSelectorProps) {
  return (
    <View style={styles.selector}>
      <Text style={[styles.labelSmall, dark && styles.textDark]}>{title}</Text>
      <Text style={[styles.copy, dark && styles.subDark]}>{description}</Text>
      <View style={styles.row}>
        {usageLevels.map((level) => (
          <Button
            key={level}
            title={labels[level]}
            onPress={() => onChange(level)}
            primary={value === level}
            dark={dark}
          />
        ))}
      </View>
    </View>
  );
}

const emptySetupItem = (): SetupItem => ({
  source: 'unknown',
  odo: '',
  age: 'unknown',
});

function buildPostUpdateSummaryMessage(
  next: VehicleMaintenanceState,
  language: 'vi' | 'en',
): string {
  const summaries = getPartSummaries(next);
  const plan = getNextOdoReminderPlan(next);
  const overdueItems = summaries.filter((s) => s.status === 'overdue');
  const upcomingKmItems = summaries
    .filter((s): s is PartSummary & { remainingKm: number } =>
      s.status !== 'overdue' && s.remainingKm !== null && s.remainingKm > 0,
    )
    .sort((a, b) => a.remainingKm - b.remainingKm)
    .slice(0, 3);

  const lines: string[] = [];

  if (plan.speed.learned) {
    lines.push(
      `• Tốc độ 2 lần ODO gần nhất: ~${plan.speed.value.toLocaleString('vi-VN')} km/tháng (~${plan.speed.monthsPer2000Km.toLocaleString('vi-VN')} tháng / 2.000 km).`,
    );
  } else {
    lines.push(
      '• Đã lưu mốc ODO đầu tiên. Hệ thống sẽ hỏi lại sau 1 tháng để tính tốc độ thực tế.',
    );
  }

  if (overdueItems.length > 0) {
    lines.push(
      `• Cần bảo dưỡng ngay: ${overdueItems.map((i) => i.part.name).join(', ')}.`,
    );
  }

  if (upcomingKmItems.length > 0) {
    const detailText = upcomingKmItems
      .map((item) => {
        const est =
          item.estimatedDaysRemaining !== null && item.estimatedDaysRemaining > 0
            ? ` (${formatEstimatedTimeFromDays(item.estimatedDaysRemaining, language)})`
            : '';
        return `${item.part.name}: còn ${item.remainingKm.toLocaleString('vi-VN')} km${est}`;
      })
      .join('\n  - ');
    lines.push(`• Dự kiến bảo dưỡng sắp tới:\n  - ${detailText}`);
  }

  if (plan.mode === 'learned-distance') {
    lines.push(
      `• Hẹn hỏi ODO lần tới: sau ~${plan.daysFromLastOdo} ngày (${format(plan.targetDate, 'dd/MM/yyyy')}, khi đi thêm ~${plan.remindIntervalKm.toLocaleString('vi-VN')} km).`,
    );
  } else {
    lines.push(
      `• Hẹn hỏi ODO lần tới: sau 30 ngày (${format(plan.targetDate, 'dd/MM/yyyy')}).`,
    );
  }

  return lines.join('\n');
}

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
  const [lastReportBanner, setLastReportBanner] = useState<string | null>(null);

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
  const reminderPlan = useMemo(
    () => (maintenance ? getNextOdoReminderPlan(maintenance) : null),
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
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại thông tin.',
      );
      return;
    }

    onChange(next);
    setIsEditing(false);
    setLastReportBanner(buildPostUpdateSummaryMessage(next, language));

    try {
      await scheduleOdoReminderForState(next);
    } catch {
      Alert.alert(
        'Không thể bật nhắc ODO',
        'Thông tin xe đã được lưu. Vui lòng kiểm tra quyền thông báo trong Cài đặt.',
      );
    }
  };

  const continueSetup = () => {
    const oldModel = maintenance ? getVehicleModel(maintenance.modelId) : undefined;
    if (maintenance && oldModel && oldModel.id !== model.id) {
      const removed = removedPartNames(maintenance, model.id);
      const message = [
        ...(removed.length
          ? [`Loại xe mới không có: ${removed.join(', ')}.`]
          : []),
        'Bạn muốn giữ lịch sử các hạng mục trùng nhau hay xóa lịch sử cũ?',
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
    const form = {
      modelId: model.id,
      odoText: setupOdoText,
      monthlyKm: String(maintenance?.defaultMonthlyKm ?? FALLBACK_MONTHLY_KM),
      remindIntervalKm: remindKmText,
      dustFlood,
      heavyLoad,
      setup: Object.fromEntries(model.parts.map((part) => [part.id, setupFor(part.id)])),
    };
    const validationError = validateForm(form);
    if (validationError) {
      Alert.alert('Dữ liệu chưa hợp lệ', validationError);
      return;
    }
    const odo = parseOdo(setupOdoText);
    if (odo === null) {
      Alert.alert('Dữ liệu chưa hợp lệ', 'ODO hiện tại phải là số nguyên không âm.');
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
      Alert.alert('ODO không hợp lệ', 'Nhập ODO bằng số nguyên không âm.');
      return;
    }
    try {
      const next = recordOdo(maintenance, odo);
      onChange(next);
      setQuickOdoText('');
      const summaryMsg = buildPostUpdateSummaryMessage(next, language);
      setLastReportBanner(summaryMsg);
      await scheduleOdoReminderForState(next).catch(() => {});
      Alert.alert('Đã cập nhật ODO & Lịch bảo dưỡng', summaryMsg);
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

  const confirmService = (partId: string, partName: string) => {
    Alert.alert(
      t.maintenanceServiceConfirmTitle,
      t.maintenanceServiceConfirmMessage.replace('{name}', partName),
      [
        { text: t.cancelBtn, style: 'cancel' },
        {
          text: t.maintenanceServiceConfirmAction,
          onPress: () => {
            if (!maintenance) return;
            const next = servicePart(maintenance, partId);
            onChange(next);
            setLastReportBanner(buildPostUpdateSummaryMessage(next, language));
          },
        },
      ],
    );
  };

  const closeModal = () => {
    setIsEditing(false);
    onClose();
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
                <Text style={[styles.label, dark && styles.textDark]}>1. Chọn loại xe</Text>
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
                  2. Số km (ODO) hiện tại trên đồng hồ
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
                  3. Nhắc hỏi ODO mỗi khi đi thêm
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
                    placeholder="Nhập số km nhắc hẹn (tối thiểu 100 km)"
                    placeholderTextColor="#94a3b8"
                    value={remindKmText}
                    onChangeText={setRemindKmText}
                  />
                )}
                <Text style={[styles.copy, dark && styles.subDark]}>
                  Lần đầu NoteIn sẽ hỏi lại sau 1 tháng để tính tốc độ chạy thực tế. Từ lần thứ 2, hệ thống tự động hẹn ngày nhắc dựa theo 2 lần nhập ODO liền kề gần nhất.
                </Text>
              </View>

              {/* Collapsible Advanced Conditions */}
              <Pressable
                onPress={() => setShowAdvancedUsage((v) => !v)}
                style={[styles.collapseToggle, dark && styles.cardDark]}
              >
                <Text style={[styles.collapseTitle, dark && styles.textDark]}>
                  Điều kiện sử dụng khắc nghiệt (tùy chọn)
                </Text>
                <Text style={[styles.collapseAction, dark && styles.subDark]}>
                  {showAdvancedUsage ? 'Thu gọn ▴' : 'Mở rộng ▾'}
                </Text>
              </Pressable>

              {showAdvancedUsage && (
                <View style={[styles.card, dark && styles.cardDark]}>
                  <UsageSelector
                    title={t.maintenanceDustFloodTitle}
                    description={t.maintenanceDustFloodDescription}
                    value={dustFlood}
                    labels={usageLabels}
                    dark={dark}
                    onChange={setDustFlood}
                  />
                  <UsageSelector
                    title={t.maintenanceHeavyLoadTitle}
                    description={t.maintenanceHeavyLoadDescription}
                    value={heavyLoad}
                    labels={usageLabels}
                    dark={dark}
                    onChange={setHeavyLoad}
                  />
                </View>
              )}

              <Text style={[styles.label, dark && styles.textDark]}>
                4. Lịch sử linh kiện (nếu nhớ)
              </Text>
              <Text style={[styles.copy, dark && styles.subDark]}>
                Mặc định để “Không nhớ” nếu bạn không chắc — NoteIn sẽ ước tính mốc an toàn để nhắc kiểm tra sớm.
              </Text>

              {model.parts.map((part) => {
                const item = setupFor(part.id);
                return (
                  <View key={part.id} style={[styles.card, dark && styles.cardDark]}>
                    <Text style={[styles.strong, dark && styles.textDark]}>
                      {part.name}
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
                        title="Nhớ khoảng thời gian"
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
                        placeholder="ODO lúc bảo dưỡng gần nhất (VD: 10500)"
                        placeholderTextColor="#94a3b8"
                        value={item.odo}
                        onChangeText={(value) => updateSetup(part.id, { odo: value })}
                      />
                    ) : item.source === 'exact' ? (
                      <Text style={[styles.copy, dark && styles.subDark]}>
                        {t.maintenanceTimeOnlyRecent}
                      </Text>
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
                    ) : item.source === 'unknown' ? (
                      <Text style={[styles.copy, dark && styles.subDark]}>
                        Giả định an toàn: đã dùng khoảng nửa chu kỳ, nên kiểm tra ở lần ghé tiệm tới.
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              <Button
                title="Lưu & Bật nhắc hẹn thông minh"
                onPress={finishSetup}
                primary
                dark={dark}
              />
            </>
          ) : maintenance ? (
            <>
              {/* Top Vehicle & Learned Pace Summary Card */}
              <View style={[styles.card, dark && styles.cardDark]}>
                <View style={styles.summaryHeaderRow}>
                  <Text style={[styles.vehicleTitle, dark && styles.textDark]}>
                    {getVehicleModel(maintenance.modelId)?.id === 'underbone'
                      ? 'Xe số'
                      : 'Xe tay ga'}{' '}
                    · {maintenance.odo.toLocaleString('vi-VN')} km
                  </Text>
                  <Text style={[styles.badgeText, dark && styles.subDark]}>
                    {odoUpdatedDaysAgo(maintenance) === 0
                      ? 'Vừa cập nhật hôm nay'
                      : `${odoUpdatedDaysAgo(maintenance)} ngày trước`}
                  </Text>
                </View>

                {speed?.learned ? (
                  <Text style={[styles.copy, dark && styles.subDark]}>
                    Tốc độ (2 lần ODO gần nhất):{' '}
                    <Text style={[styles.strong, dark && styles.textDark]}>
                      ~{speed.value.toLocaleString('vi-VN')} km/tháng
                    </Text>{' '}
                    · Đi 2.000 km mất khoảng{' '}
                    <Text style={[styles.strong, dark && styles.textDark]}>
                      {speed.monthsPer2000Km.toLocaleString('vi-VN')} tháng
                    </Text>
                  </Text>
                ) : (
                  <Text style={[styles.copy, dark && styles.subDark]}>
                    Đang chờ mốc ODO thứ 2 (sau ~1 tháng) để tính tốc độ chạy thực tế của bạn.
                  </Text>
                )}

                {reminderPlan && (
                  <View style={[styles.reminderBanner, dark && styles.reminderBannerDark]}>
                    <Text style={[styles.reminderBannerText, dark && styles.textDark]}>
                      {reminderPlan.mode === 'initial-month'
                        ? `Lịch nhắc hỏi ODO lần 2: ngày ${format(reminderPlan.targetDate, 'dd/MM/yyyy')} (sau 1 tháng)`
                        : `Lịch nhắc hỏi ODO kế tiếp: ngày ${format(reminderPlan.targetDate, 'dd/MM/yyyy')} (~${reminderPlan.daysFromLastOdo} ngày nữa, khi chạy thêm ~${reminderPlan.remindIntervalKm.toLocaleString('vi-VN')} km)`}
                    </Text>
                  </View>
                )}

                {/* Quick ODO Input */}
                <View style={styles.odoUpdateRow}>
                  <TextInput
                    style={[styles.input, styles.odoFlexInput, dark && styles.inputDark]}
                    keyboardType="number-pad"
                    placeholder="Nhập số km hiện tại..."
                    placeholderTextColor="#94a3b8"
                    value={quickOdoText}
                    onChangeText={setQuickOdoText}
                  />
                  <Button
                    title="Cập nhật ODO"
                    onPress={() => void submitOdo()}
                    primary
                    dark={dark}
                  />
                </View>

                {/* Quick Reminder Distance Threshold Selector */}
                <View style={styles.thresholdSection}>
                  <Text style={[styles.copy, dark && styles.subDark]}>
                    Nhắc hỏi lại mỗi khi đi thêm:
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

              {lastReportBanner && (
                <View style={[styles.reportCard, dark && styles.reportCardDark]}>
                  <Text style={[styles.strong, dark && styles.textDark]}>
                    Báo cáo ước tính sau cập nhật
                  </Text>
                  <Text style={[styles.copy, dark && styles.subDark]}>
                    {lastReportBanner}
                  </Text>
                </View>
              )}

              <Text style={[styles.label, dark && styles.textDark]}>
                Tình trạng linh kiện
              </Text>
              {summaries.map((item) => {
                const recentlyServicedTimeOnly =
                  item.part.kind === 'TIME_ONLY' &&
                  item.source === 'exact' &&
                  item.part.intervalMonths !== undefined &&
                  item.remainingMonths !== null &&
                  item.remainingMonths >= item.part.intervalMonths - 1;
                const overdueDetails: string[] = [];
                if (item.overKm > 0) {
                  overdueDetails.push(
                    t.maintenanceOverdueKm.replace(
                      '{value}',
                      item.overKm.toLocaleString('vi-VN'),
                    ),
                  );
                }
                if (item.overMonths > 0) {
                  overdueDetails.push(
                    t.maintenanceOverdueMonths.replace(
                      '{value}',
                      item.overMonths.toLocaleString('vi-VN'),
                    ),
                  );
                }
                const status =
                  item.status === 'overdue'
                    ? t.maintenanceOverdue
                    : item.status === 'warning'
                      ? t.maintenanceWarning
                      : t.maintenanceOk;

                const remainingDetails: string[] = [];
                if (item.status === 'overdue') {
                  remainingDetails.push(...overdueDetails);
                } else {
                  if (item.remainingKm !== null) {
                    remainingDetails.push(
                      t.maintenanceRemainingKm.replace(
                        '{value}',
                        item.remainingKm.toLocaleString('vi-VN'),
                      ),
                    );
                  }
                  if (
                    item.estimatedDaysRemaining !== null &&
                    item.estimatedDaysRemaining > 0
                  ) {
                    remainingDetails.push(
                      formatEstimatedTimeFromDays(item.estimatedDaysRemaining, language),
                    );
                  } else if (item.remainingMonths !== null) {
                    remainingDetails.push(
                      t.maintenanceRemainingMonths.replace(
                        '{value}',
                        item.remainingMonths.toLocaleString('vi-VN'),
                      ),
                    );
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
                      item.status === 'warning' &&
                        (dark ? styles.warningDark : styles.warning),
                    ]}
                  >
                    <View style={styles.partText}>
                      <Text style={[styles.strong, dark && styles.textDark]}>
                        {item.part.name}
                        {item.source !== 'exact' ? (
                          <Text style={styles.estimate}>
                            {' '}
                            · {item.source === 'estimated' ? 'ước tính' : 'chưa rõ'}
                          </Text>
                        ) : null}
                      </Text>
                      <Text style={[styles.copy, dark && styles.subDark]}>
                        {status}
                        {remainingDetails.length > 0
                          ? ` · ${remainingDetails.join(' · ')}`
                          : ''}
                      </Text>
                      {recentlyServicedTimeOnly ? (
                        <Text style={styles.note}>{t.maintenanceTimeOnlyRecent}</Text>
                      ) : null}
                      {item.safetyNote ? (
                        <Text style={styles.note}>{item.safetyNote}</Text>
                      ) : null}
                    </View>
                    <Button
                      title={
                        item.part.kind === 'CHECK_KM'
                          ? t.maintenanceCheckDone
                          : item.part.kind === 'TIME_ONLY'
                            ? t.maintenanceTimeOnlyAction
                            : t.maintenanceReplaceDone
                      }
                      onPress={() => confirmService(item.part.id, item.part.name)}
                      dark={dark}
                    />
                  </View>
                );
              })}
              <Button title="Thiết lập lại xe" onPress={openSetup} dark={dark} />
            </>
          ) : null}
        </ScrollView>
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
  copy: { color: '#64748b', lineHeight: 20, fontSize: 13 },
  note: { color: '#d97706', lineHeight: 18, marginTop: 4, fontSize: 12 },
  label: { fontSize: 15, fontWeight: '700', color: '#1e293b', marginTop: 4 },
  labelSmall: { fontSize: 14, fontWeight: '700', color: '#1e293b' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selector: { gap: 6 },
  button: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    paddingVertical: 9,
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
    paddingVertical: 11,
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
    fontWeight: '800',
    color: '#1e293b',
    fontSize: 14,
  },
  collapseAction: {
    color: '#64748b',
    fontWeight: '700',
    fontSize: 13,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  vehicleTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  badgeText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  reminderBanner: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  reminderBannerDark: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  reminderBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400e',
    lineHeight: 19,
  },
  odoUpdateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  odoFlexInput: {
    flex: 1,
  },
  thresholdSection: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  reportCard: {
    gap: 6,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#6ee7b7',
  },
  reportCardDark: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  partText: { flex: 1, gap: 3 },
  strong: { fontWeight: '800', color: '#1e293b' },
  textDark: { color: '#f8fafc' },
  subDark: { color: '#94a3b8' },
  estimate: { color: '#d97706', fontSize: 12 },
  warning: { borderColor: '#fbbf24', backgroundColor: '#fffbeb' },
  warningDark: { borderColor: '#d97706', backgroundColor: 'rgba(245, 158, 11, 0.12)' },
  overdue: { borderColor: '#fb7185', backgroundColor: '#fff1f2' },
  overdueDark: { borderColor: '#f43f5e', backgroundColor: 'rgba(244, 63, 94, 0.14)' },
});
