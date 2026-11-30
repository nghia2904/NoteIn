import { format, parseISO } from 'date-fns';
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
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatHomeIntervalLabel,
  HOME_CATEGORY_ORDER,
  HOME_CATEGORY_TITLES,
  homeItems,
} from '../home/catalog';
import {
  formatHomeDurationShort,
  getHomeItemSummaries,
  localHomeDateKey,
  logHomeItemMaintenance,
} from '../home/engine';
import {
  applyHomeForm,
  homeToForm,
  newHomeForm,
  validateHomeForm,
  type HomeForm,
} from '../home/form';
import type {
  HomeCategoryId,
  HomeItemDefinition,
  HomeItemId,
  HomeItemSummary,
  HomeMaintenanceState,
  HomeRecordSource,
  HomeServiceRecord,
  HomeStatus,
} from '../home/types';
import { scheduleHomeNotifications } from '../services/homeNotifications';
import { useScheduleStore } from '../store/scheduleStore';

interface Props {
  visible: boolean;
  maintenance: HomeMaintenanceState | null;
  onClose: () => void;
  onChange: (next: HomeMaintenanceState) => void;
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  primary?: boolean;
  dark?: boolean;
}

type FilterMode = 'all' | 'attention' | HomeCategoryId;

interface CheckDialogState {
  itemId: HomeItemId;
  itemName: string;
  action: 'done' | 'check';
  status: HomeStatus;
}

const STATUS_OPTIONS: HomeStatus[] = ['ok', 'warning', 'danger', 'overdue'];

const URGENCY_META: Record<
  HomeStatus,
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

function elapsedOptionsFor(item: HomeItemDefinition): { label: string; days: number }[] {
  if (item.intervalMonths <= 1) {
    return [
      { label: '< 1 tuần', days: 4 },
      { label: '1–2 tuần', days: 11 },
      { label: '2–4 tuần', days: 22 },
      { label: '> 1 tháng', days: 35 },
    ];
  }
  if (item.maxIntervalMonths <= 6) {
    return [
      { label: '< 1 tháng', days: 15 },
      { label: '1–3 tháng', days: 60 },
      { label: '3–6 tháng', days: 135 },
      { label: '> 6 tháng', days: 200 },
    ];
  }
  return [
    { label: '< 3 tháng', days: 45 },
    { label: '3–6 tháng', days: 135 },
    { label: '6–12 tháng', days: 270 },
    { label: '> 1 năm', days: 400 },
  ];
}

function formatRecordLine(record: HomeServiceRecord): string {
  let dateStr = '';
  try {
    dateStr = format(parseISO(record.at), 'dd/MM/yy');
  } catch {
    dateStr = format(new Date(), 'dd/MM/yy');
  }
  if (record.action === 'done') {
    return `${dateStr} · Hoàn thành`;
  }
  return `${dateStr} · Kiểm tra (${URGENCY_META[record.status].label})`;
}

function formatMetricLine(summary: HomeItemSummary): string {
  const { item, elapsedDays, remainingMinDays, remainingMaxDays, overDays, status } = summary;
  const elapsedStr = formatHomeDurationShort(elapsedDays);
  const targetStr = formatHomeIntervalLabel(item);

  if (status === 'overdue') {
    return `Đã qua ${elapsedStr} / ${targetStr} · Quá hạn ${formatHomeDurationShort(overDays)}`;
  }

  const remaining =
    remainingMinDays > 0 ? remainingMinDays : Math.max(0, remainingMaxDays);
  if (remaining > 0) {
    return `Đã qua ${elapsedStr} / ${targetStr} · ~${formatHomeDurationShort(remaining)}`;
  }
  return `Đã qua ${elapsedStr} / ${targetStr}`;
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

export function HomeMaintenanceModal({
  visible,
  maintenance,
  onClose,
  onChange,
}: Props) {
  const insets = useSafeAreaInsets();
  const { theme } = useScheduleStore();
  const dark = theme === 'dark';
  const today = localHomeDateKey();

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<HomeForm>(newHomeForm);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [actionDialog, setActionDialog] = useState<CheckDialogState | null>(null);

  const summaries = useMemo(
    () => (maintenance ? getHomeItemSummaries(maintenance, today) : []),
    [maintenance, today],
  );
  const enabledSummaries = useMemo(
    () => summaries.filter((s) => s.enabled),
    [summaries],
  );
  const attentionCount = useMemo(
    () => enabledSummaries.filter((s) => s.status !== 'ok').length,
    [enabledSummaries],
  );

  const visibleSummaries = useMemo(() => {
    if (filter === 'all') return enabledSummaries;
    if (filter === 'attention') {
      return enabledSummaries.filter((s) => s.status !== 'ok');
    }
    return enabledSummaries.filter((s) => s.item.category === filter);
  }, [enabledSummaries, filter]);

  const showSetup = !maintenance || isEditing;
  const topSafePadding = Math.max(insets.top, Platform.OS === 'ios' ? 54 : 18);
  const bottomSafePadding = Math.max(insets.bottom, 24);

  const toggleDrawer = (id: HomeItemId) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openSetup = () => {
    setForm(maintenance ? homeToForm(maintenance) : newHomeForm());
    setIsEditing(true);
  };

  const toggleFormItemEnabled = (id: HomeItemId) => {
    setForm((prev) => ({
      items: {
        ...prev.items,
        [id]: { ...prev.items[id], enabled: !prev.items[id].enabled },
      },
    }));
  };

  const setFormItemSource = (item: HomeItemDefinition, source: HomeRecordSource) => {
    setForm((prev) => ({
      items: {
        ...prev.items,
        [item.id]: {
          ...prev.items[item.id],
          source,
          elapsedDays:
            source === 'exact'
              ? 0
              : prev.items[item.id].elapsedDays || Math.round(item.minDays * 0.5),
        },
      },
    }));
  };

  const setFormItemElapsed = (id: HomeItemId, days: number) => {
    setForm((prev) => ({
      items: {
        ...prev.items,
        [id]: { ...prev.items[id], elapsedDays: days },
      },
    }));
  };

  const saveSetup = async () => {
    const error = validateHomeForm(form);
    if (error) {
      Alert.alert('Dữ liệu chưa hợp lệ', error);
      return;
    }
    const next = applyHomeForm(maintenance, form, today);
    onChange(next);
    setIsEditing(false);
    await scheduleHomeNotifications(next).catch(() => {});
  };

  const openActionDialog = (summary: HomeItemSummary, action: 'done' | 'check') => {
    setActionDialog({
      itemId: summary.item.id,
      itemName: summary.item.name,
      action,
      status: action === 'done' ? 'ok' : summary.status,
    });
  };

  const submitActionDialog = async () => {
    if (!maintenance || !actionDialog) return;
    const next = logHomeItemMaintenance(maintenance, {
      itemId: actionDialog.itemId,
      action: actionDialog.action,
      status: actionDialog.status,
      today,
    });
    onChange(next);
    setExpandedIds((prev) => ({ ...prev, [actionDialog.itemId]: true }));
    setActionDialog(null);
    await scheduleHomeNotifications(next).catch(() => {});
  };

  const closeModal = () => {
    setActionDialog(null);
    setIsEditing(false);
    onClose();
  };

  const renderItemCard = (summary: HomeItemSummary) => {
    const isExpanded = !!expandedIds[summary.item.id];
    const meta = URGENCY_META[summary.status];
    const intervalText = formatHomeIntervalLabel(summary.item);

    return (
      <View
        key={summary.item.id}
        style={[
          styles.card,
          dark && styles.cardDark,
          summary.status === 'overdue' &&
            (dark ? styles.overdueDark : styles.overdue),
          summary.status === 'danger' &&
            (dark ? styles.dangerDark : styles.danger),
          summary.status === 'warning' &&
            (dark ? styles.warningDark : styles.warning),
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => toggleDrawer(summary.item.id)}
          style={styles.itemHeaderRow}
        >
          <Text style={[styles.strong, styles.flexTitle, dark && styles.textDark]}>
            {summary.item.name}
            <Text style={[styles.intervalInline, dark && styles.textDark]}>
              {' '}· {intervalText}
            </Text>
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
                width: `${Math.max(6, Math.min(100, summary.urgencyPct))}%`,
                backgroundColor: meta.barColor,
              },
            ]}
          />
        </View>

        <Text style={[styles.detailLine, dark && styles.textDark]}>
          {formatMetricLine(summary)}
        </Text>

        <View style={styles.row}>
          <Button
            title="Vừa làm xong"
            onPress={() => openActionDialog(summary, 'done')}
            dark={dark}
          />
          <Button
            title="Vừa kiểm tra"
            onPress={() => openActionDialog(summary, 'check')}
            dark={dark}
          />
        </View>

        {isExpanded && (
          <View style={[styles.drawerBody, dark && styles.drawerBodyDark]}>
            <Text style={[styles.purposeText, dark && styles.subDark]}>
              {summary.item.purposeNote}
            </Text>

            <View style={[styles.historyBox, dark && styles.historyBoxDark]}>
              <View style={styles.historyHeaderRow}>
                <Text style={[styles.historyTitle, dark && styles.textDark]}>
                  Lịch sử gần nhất
                </Text>
                <Text style={styles.doneCountText}>
                  Đã làm: {summary.doneCount} lần
                </Text>
              </View>

              {summary.history.length === 0 ? (
                <Text style={[styles.historyEmptyText, dark && styles.subDark]}>
                  Chưa có lịch sử
                </Text>
              ) : (
                summary.history.map((rec, idx) => (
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
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={closeModal}>
      <StatusBar style={dark ? 'light' : 'dark'} hidden={false} />
      <View style={[styles.root, dark && styles.rootDark]}>
        <View
          style={[
            styles.header,
            dark && styles.headerDark,
            { paddingTop: topSafePadding },
          ]}
        >
          <Text style={[styles.title, dark && styles.textDark]}>
            Nhà cửa & Đồ gia dụng
          </Text>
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
              {HOME_CATEGORY_ORDER.map((categoryId) => {
                const itemsInCat = homeItems.filter((i) => i.category === categoryId);
                return (
                  <View key={categoryId} style={styles.categoryGroup}>
                    <Text style={[styles.categoryHeader, dark && styles.textDark]}>
                      {HOME_CATEGORY_TITLES[categoryId]}
                    </Text>
                    {itemsInCat.map((item) => {
                      const entry = form.items[item.id];
                      const intervalText = formatHomeIntervalLabel(item);
                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.card,
                            dark && styles.cardDark,
                            !entry.enabled && styles.disabledCard,
                          ]}
                        >
                          <View style={styles.itemHeaderRow}>
                            <Text
                              style={[
                                styles.strong,
                                styles.flexTitle,
                                dark && styles.textDark,
                              ]}
                            >
                              {item.name}
                              <Text
                                style={[
                                  styles.intervalInline,
                                  dark && styles.textDark,
                                ]}
                              >
                                {' '}· {intervalText}
                              </Text>
                            </Text>
                            <Button
                              title={entry.enabled ? 'Đang bật' : 'Ẩn'}
                              onPress={() => toggleFormItemEnabled(item.id)}
                              primary={entry.enabled}
                              dark={dark}
                            />
                          </View>

                          {entry.enabled && (
                            <>
                              <View style={styles.row}>
                                <Button
                                  title="Mới làm"
                                  onPress={() => setFormItemSource(item, 'exact')}
                                  primary={entry.source === 'exact'}
                                  dark={dark}
                                />
                                <Button
                                  title="Nhớ thời gian"
                                  onPress={() => setFormItemSource(item, 'estimated')}
                                  primary={entry.source === 'estimated'}
                                  dark={dark}
                                />
                                <Button
                                  title="Không nhớ"
                                  onPress={() => setFormItemSource(item, 'unknown')}
                                  primary={entry.source === 'unknown'}
                                  dark={dark}
                                />
                              </View>

                              {entry.source === 'estimated' && (
                                <View style={styles.row}>
                                  {elapsedOptionsFor(item).map((opt) => (
                                    <Button
                                      key={opt.label}
                                      title={opt.label}
                                      onPress={() =>
                                        setFormItemElapsed(item.id, opt.days)
                                      }
                                      primary={entry.elapsedDays === opt.days}
                                      dark={dark}
                                    />
                                  ))}
                                </View>
                              )}
                            </>
                          )}
                        </View>
                      );
                    })}
                  </View>
                );
              })}

              <Button
                title="Lưu thiết lập"
                onPress={() => void saveSetup()}
                primary
                dark={dark}
              />
            </>
          ) : (
            <>
              {/* Thẻ tổng quan & bộ lọc nhanh */}
              <View style={[styles.card, dark && styles.cardDark]}>
                <View style={styles.summaryHeaderRow}>
                  <Text style={[styles.summaryTitle, dark && styles.textDark]}>
                    {enabledSummaries.length} hạng mục đang theo dõi
                  </Text>
                  <Text style={[styles.badgeText, dark && styles.subDark]}>
                    {attentionCount > 0 ? `${attentionCount} cần chú ý` : 'Tất cả ổn'}
                  </Text>
                </View>

                <View style={styles.row}>
                  <Button
                    title="Tất cả"
                    onPress={() => setFilter('all')}
                    primary={filter === 'all'}
                    dark={dark}
                  />
                  <Button
                    title={`Cần chú ý (${attentionCount})`}
                    onPress={() => setFilter('attention')}
                    primary={filter === 'attention'}
                    dark={dark}
                  />
                  <Button
                    title="1 tháng"
                    onPress={() => setFilter('monthly')}
                    primary={filter === 'monthly'}
                    dark={dark}
                  />
                  <Button
                    title="3–6 tháng"
                    onPress={() => setFilter('quarterly')}
                    primary={filter === 'quarterly'}
                    dark={dark}
                  />
                  <Button
                    title="1 năm"
                    onPress={() => setFilter('yearly')}
                    primary={filter === 'yearly'}
                    dark={dark}
                  />
                </View>
              </View>

              {/* Thanh chú giải 4 màu */}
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

              {visibleSummaries.length === 0 ? (
                <View style={[styles.card, dark && styles.cardDark]}>
                  <Text style={[styles.purposeText, dark && styles.subDark]}>
                    Không có hạng mục nào trong bộ lọc này.
                  </Text>
                </View>
              ) : (
                HOME_CATEGORY_ORDER.map((categoryId) => {
                  const groupItems = visibleSummaries.filter(
                    (s) => s.item.category === categoryId,
                  );
                  if (groupItems.length === 0) return null;
                  return (
                    <View key={categoryId} style={styles.categoryGroup}>
                      <Text style={[styles.categoryHeader, dark && styles.textDark]}>
                        {HOME_CATEGORY_TITLES[categoryId]}
                      </Text>
                      {groupItems.map(renderItemCard)}
                    </View>
                  );
                })
              )}

              <Button title="Thiết lập lại thiết bị" onPress={openSetup} dark={dark} />
            </>
          )}
        </ScrollView>

        {/* Overlay hộp thoại Vừa làm xong / Vừa kiểm tra (chọn 1 trong 4 trạng thái) */}
        {actionDialog && (
          <View style={styles.dialogOverlay}>
            <View style={[styles.dialogCard, dark && styles.cardDark]}>
              <Text style={[styles.dialogTitle, dark && styles.textDark]}>
                {actionDialog.action === 'done' ? 'Hoàn thành' : 'Kiểm tra'} ·{' '}
                {actionDialog.itemName}
              </Text>

              {actionDialog.action === 'done' ? (
                <Text style={[styles.purposeText, dark && styles.subDark]}>
                  Ghi nhận đã hoàn thành hôm nay ({format(new Date(), 'dd/MM/yy')})?
                </Text>
              ) : (
                <View style={styles.statusPickerSection}>
                  <Text style={[styles.labelSmall, dark && styles.textDark]}>
                    Tình trạng thực tế
                  </Text>
                  <View style={styles.statusGrid}>
                    {STATUS_OPTIONS.map((opt) => {
                      const optMeta = URGENCY_META[opt];
                      const selected = actionDialog.status === opt;
                      return (
                        <Pressable
                          key={opt}
                          onPress={() =>
                            setActionDialog((prev) =>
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
                  onPress={() => setActionDialog(null)}
                  dark={dark}
                />
                <Button
                  title="Lưu"
                  onPress={() => void submitActionDialog()}
                  primary
                  dark={dark}
                />
              </View>
            </View>
          </View>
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
  title: { fontSize: 20, fontWeight: '800', color: '#111827', flex: 1 },
  content: { padding: 18, gap: 12 },
  purposeText: { color: '#475569', lineHeight: 19, fontSize: 13 },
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
  disabledCard: {
    opacity: 0.6,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  badgeText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '700',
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
  itemHeaderRow: {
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
  intervalInline: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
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
  doneCountText: {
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
