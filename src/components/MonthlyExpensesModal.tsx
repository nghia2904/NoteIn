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
  EXPENSE_CATEGORY_ORDER,
  EXPENSE_CATEGORY_TITLES,
  expensePresets,
  getExpensePreset,
} from '../expenses/catalog';
import {
  currentMonthKey,
  deleteMonthlyExpense,
  formatCompactVnd,
  formatFullVnd,
  getExpensesByDay,
  getPaidSummaryForMonth,
  getTotalMonthlyAmount,
  parseExpenseAmount,
  toggleExpensePaidForMonth,
  upsertMonthlyExpense,
} from '../expenses/engine';
import type {
  ExpensePresetId,
  MonthlyExpenseItem,
  MonthlyExpensesState,
} from '../expenses/types';
import { scheduleMonthlyExpenseNotifications } from '../services/expenseNotifications';
import { useScheduleStore } from '../store/scheduleStore';
import { ExpenseBrandLogo } from './ExpenseBrandLogo';

interface Props {
  visible: boolean;
  expenses: MonthlyExpensesState;
  onClose: () => void;
  onChange: (next: MonthlyExpensesState) => void;
}

interface EditorState {
  id?: string;
  presetId: ExpensePresetId;
  name: string;
  amountText: string;
  dayOfMonth: number;
}

const DAYS_31 = Array.from({ length: 31 }, (_, idx) => idx + 1);
const AMOUNT_CHIPS = [
  { label: '50k', value: 50_000 },
  { label: '100k', value: 100_000 },
  { label: '200k', value: 200_000 },
  { label: '500k', value: 500_000 },
  { label: '1tr', value: 1_000_000 },
  { label: '3tr', value: 3_000_000 },
] as const;

export function MonthlyExpensesModal({
  visible,
  expenses,
  onClose,
  onChange,
}: Props) {
  const insets = useSafeAreaInsets();
  const { theme } = useScheduleStore();
  const dark = theme === 'dark';

  const now = new Date();
  const todayDay = now.getDate();
  const monthKey = currentMonthKey(now);
  const currentMonthLabel = `Tháng ${now.getMonth() + 1}`;

  const [selectedDay, setSelectedDay] = useState<number>(todayDay);
  const [editor, setEditor] = useState<EditorState | null>(null);

  const byDay = useMemo(() => getExpensesByDay(expenses.items), [expenses.items]);
  const totalMonthly = useMemo(
    () => getTotalMonthlyAmount(expenses.items),
    [expenses.items],
  );
  const paidSummary = useMemo(
    () => getPaidSummaryForMonth(expenses.items, monthKey),
    [expenses.items, monthKey],
  );
  const selectedDayItems = byDay[selectedDay] ?? [];
  const sortedAllItems = useMemo(
    () =>
      [...expenses.items].sort(
        (a, b) => a.dayOfMonth - b.dayOfMonth || b.amount - a.amount,
      ),
    [expenses.items],
  );

  const topSafePadding = Math.max(insets.top, Platform.OS === 'ios' ? 54 : 18);
  const bottomSafePadding = Math.max(insets.bottom, 24);

  const openAddForDay = (day: number) => {
    const defaultPreset = getExpensePreset('mobile_data');
    setEditor({
      presetId: defaultPreset.id,
      name: defaultPreset.name,
      amountText: defaultPreset.suggestedAmount
        ? String(defaultPreset.suggestedAmount)
        : '',
      dayOfMonth: day,
    });
  };

  const openEditItem = (item: MonthlyExpenseItem) => {
    setEditor({
      id: item.id,
      presetId: item.presetId,
      name: item.name,
      amountText: String(item.amount),
      dayOfMonth: item.dayOfMonth,
    });
  };

  const handleSelectPreset = (presetId: ExpensePresetId) => {
    const preset = getExpensePreset(presetId);
    setEditor((prev) => {
      if (!prev) return null;
      const isEditingExisting = Boolean(prev.id);
      return {
        ...prev,
        presetId,
        name: isEditingExisting ? prev.name : preset.name,
        amountText:
          !isEditingExisting && preset.suggestedAmount
            ? String(preset.suggestedAmount)
            : prev.amountText,
      };
    });
  };

  const handleSaveEditor = async () => {
    if (!editor) return;
    const amount = parseExpenseAmount(editor.amountText);
    if (amount === null) {
      Alert.alert('Số tiền chưa hợp lệ', 'Vui lòng nhập số tiền lớn hơn 0 (VD: 100000 hoặc 100k).');
      return;
    }
    try {
      const next = upsertMonthlyExpense(expenses, {
        id: editor.id,
        presetId: editor.presetId,
        name: editor.name,
        amount,
        dayOfMonth: editor.dayOfMonth,
      });
      onChange(next);
      setSelectedDay(editor.dayOfMonth);
      setEditor(null);
      await scheduleMonthlyExpenseNotifications(next).catch(() => {});
    } catch (error) {
      Alert.alert(
        'Không thể lưu',
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại thông tin.',
      );
    }
  };

  const handleDelete = (item: MonthlyExpenseItem) => {
    Alert.alert('Xóa khoản chi', `Xóa "${item.name}" khỏi ngày ${item.dayOfMonth} hằng tháng?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => {
          const next = deleteMonthlyExpense(expenses, item.id);
          onChange(next);
          void scheduleMonthlyExpenseNotifications(next).catch(() => {});
        },
      },
    ]);
  };

  const handleTogglePaid = (item: MonthlyExpenseItem) => {
    const next = toggleExpensePaidForMonth(expenses, item.id, monthKey);
    onChange(next);
    void scheduleMonthlyExpenseNotifications(next).catch(() => {});
  };

  const handleDayPress = (day: number) => {
    if (selectedDay === day && (byDay[day]?.length ?? 0) === 0) {
      openAddForDay(day);
      return;
    }
    setSelectedDay(day);
  };

  const closeModal = () => {
    setEditor(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={closeModal}>
      <StatusBar style={dark ? 'light' : 'dark'} hidden={false} />
      <View style={[styles.root, dark && styles.rootDark]}>
        {/* Header dưới tai thỏ iOS */}
        <View
          style={[
            styles.header,
            dark && styles.headerDark,
            { paddingTop: topSafePadding },
          ]}
        >
          <Text style={[styles.title, dark && styles.textDark]}>
            Chi phí hằng tháng
          </Text>
          <Pressable
            onPress={closeModal}
            style={[styles.btn, dark && styles.btnDark]}
          >
            <Text style={[styles.btnText, dark && styles.textDark]}>Đóng</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: bottomSafePadding },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Tổng quan chi phí tháng */}
          <View style={[styles.card, dark && styles.cardDark]}>
            <View style={styles.summaryTopRow}>
              <Text style={[styles.summaryLabel, dark && styles.subDark]}>
                Tổng cố định / tháng
              </Text>
              <Text style={[styles.summaryCount, dark && styles.subDark]}>
                {expenses.items.length} khoản
              </Text>
            </View>
            <Text style={[styles.totalAmount, dark && styles.textDark]}>
              {formatFullVnd(totalMonthly)}
            </Text>
            {expenses.items.length > 0 && (
              <Text style={[styles.paidSummaryText, dark && styles.subDark]}>
                {currentMonthLabel}: Đã đóng {formatFullVnd(paidSummary.paidAmount)} · Còn lại{' '}
                {formatFullVnd(paidSummary.remainingAmount)}
              </Text>
            )}
          </View>

          {/* Lưới 31 ngày trong tháng (đánh số 1..31) */}
          <View style={[styles.card, dark && styles.cardDark]}>
            <View style={styles.gridHeaderRow}>
              <Text style={[styles.sectionTitle, dark && styles.textDark]}>
                Chọn ngày gia hạn (1 – 31)
              </Text>
              <Pressable
                onPress={() => openAddForDay(selectedDay)}
                style={styles.addMiniBtn}
              >
                <Text style={styles.addMiniBtnText}>+ Ngày {selectedDay}</Text>
              </Pressable>
            </View>

            <View style={styles.grid31}>
              {DAYS_31.map((day) => {
                const dayItems = byDay[day] ?? [];
                const isSelected = selectedDay === day;
                const isToday = todayDay === day;
                const dayTotal = dayItems.reduce((sum, i) => sum + i.amount, 0);

                return (
                  <View key={day} style={styles.dayCellWrap}>
                    <Pressable
                      onPress={() => handleDayPress(day)}
                      style={[
                        styles.dayCell,
                        dark && styles.dayCellDark,
                        dayItems.length > 0 &&
                          (dark ? styles.dayCellHasItemsDark : styles.dayCellHasItems),
                        isSelected && styles.dayCellSelected,
                      ]}
                    >
                      <View style={styles.dayNumberRow}>
                        <Text
                          style={[
                            styles.dayNumber,
                            dark && styles.textDark,
                            isSelected && styles.dayNumberSelected,
                          ]}
                        >
                          {day}
                        </Text>
                        {isToday && <View style={styles.todayDot} />}
                      </View>

                      {dayItems.length > 0 ? (
                        <View style={styles.cellContent}>
                          <View style={styles.cellLogoRow}>
                            {dayItems.slice(0, 2).map((item) => (
                              <ExpenseBrandLogo
                                key={item.id}
                                presetId={item.presetId}
                                size={15}
                              />
                            ))}
                            {dayItems.length > 2 && (
                              <Text style={styles.moreCount}>
                                +{dayItems.length - 2}
                              </Text>
                            )}
                          </View>
                          <Text
                            style={[
                              styles.cellAmount,
                              dark && styles.subDark,
                              isSelected && styles.cellAmountSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {formatCompactVnd(dayTotal)}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.cellEmptySpace} />
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Chi tiết ngày đang chọn */}
          <View style={[styles.card, dark && styles.cardDark]}>
            <View style={styles.gridHeaderRow}>
              <Text style={[styles.sectionTitle, dark && styles.textDark]}>
                Ngày {selectedDay} hằng tháng
              </Text>
              <Pressable
                onPress={() => openAddForDay(selectedDay)}
                style={[styles.btn, styles.btnPrimary]}
              >
                <Text style={styles.btnPrimaryText}>+ Thêm khoản chi</Text>
              </Pressable>
            </View>

            {selectedDayItems.length === 0 ? (
              <Text style={[styles.emptyCopy, dark && styles.subDark]}>
                Chưa có khoản chi nào vào ngày {selectedDay}. Chạm “+ Thêm khoản chi” để tạo mới.
              </Text>
            ) : (
              selectedDayItems.map((item) => {
                const isPaid = item.paidMonths.includes(monthKey);
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.expenseRowCard,
                      dark && styles.expenseRowCardDark,
                      isPaid && (dark ? styles.paidCardDark : styles.paidCard),
                    ]}
                  >
                    <ExpenseBrandLogo presetId={item.presetId} size={38} />
                    <View style={styles.expenseMain}>
                      <Text style={[styles.expenseName, dark && styles.textDark]}>
                        {item.name}
                      </Text>
                      <Text style={[styles.expenseAmount, dark && styles.textDark]}>
                        {formatFullVnd(item.amount)}
                      </Text>
                      <View style={styles.expenseActionsRow}>
                        <Pressable
                          onPress={() => handleTogglePaid(item)}
                          style={[
                            styles.smallChip,
                            dark && styles.btnDark,
                            isPaid && styles.paidChip,
                          ]}
                        >
                          <Text
                            style={[
                              styles.smallChipText,
                              dark && styles.textDark,
                              isPaid && styles.paidChipText,
                            ]}
                          >
                            {isPaid ? 'Đã đóng' : 'Chưa đóng'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => openEditItem(item)}
                          style={[styles.smallChip, dark && styles.btnDark]}
                        >
                          <Text style={[styles.smallChipText, dark && styles.textDark]}>
                            Sửa
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDelete(item)}
                          style={[styles.smallChip, dark && styles.btnDark]}
                        >
                          <Text style={styles.deleteText}>Xóa</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* Danh sách toàn bộ các khoản trong tháng (xếp từ ngày 1 -> 31) */}
          {sortedAllItems.length > 0 && (
            <View style={[styles.card, dark && styles.cardDark]}>
              <Text style={[styles.sectionTitle, dark && styles.textDark]}>
                Tất cả khoản chi trong tháng
              </Text>
              {sortedAllItems.map((item) => {
                const isPaid = item.paidMonths.includes(monthKey);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedDay(item.dayOfMonth)}
                    style={[styles.allListRow, dark && styles.allListRowDark]}
                  >
                    <ExpenseBrandLogo presetId={item.presetId} size={30} />
                    <View style={styles.allListText}>
                      <Text style={[styles.expenseName, dark && styles.textDark]}>
                        {item.name}
                      </Text>
                      <Text style={[styles.allListSub, dark && styles.subDark]}>
                        Ngày {item.dayOfMonth} hằng tháng
                        {isPaid ? ' · Đã đóng' : ''}
                      </Text>
                    </View>
                    <Text style={[styles.expenseAmount, dark && styles.textDark]}>
                      {formatFullVnd(item.amount)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Overlay Thêm / Sửa khoản chi (không dùng Modal lồng nhau trên iOS) */}
        {editor && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.dialogOverlay}
          >
            <View style={[styles.dialogCard, dark && styles.cardDark]}>
              <View style={styles.gridHeaderRow}>
                <Text style={[styles.dialogTitle, dark && styles.textDark]}>
                  {editor.id ? 'Sửa khoản chi' : `Thêm chi phí · Ngày ${editor.dayOfMonth}`}
                </Text>
                <Pressable onPress={() => setEditor(null)}>
                  <Text style={[styles.btnText, dark && styles.subDark]}>✕</Text>
                </Pressable>
              </View>

              <ScrollView
                style={styles.dialogScroll}
                contentContainerStyle={styles.dialogScrollContent}
                keyboardShouldPersistTaps="handled"
              >
                {/* Chọn nhanh Logo ứng dụng / Nhà cửa điện nước */}
                {EXPENSE_CATEGORY_ORDER.map((catId) => {
                  const presetsInCat = expensePresets.filter(
                    (p) => p.category === catId,
                  );
                  return (
                    <View key={catId} style={styles.presetGroup}>
                      <Text style={[styles.presetGroupLabel, dark && styles.subDark]}>
                        {EXPENSE_CATEGORY_TITLES[catId]}
                      </Text>
                      <View style={styles.presetGrid}>
                        {presetsInCat.map((preset) => {
                          const active = editor.presetId === preset.id;
                          return (
                            <Pressable
                              key={preset.id}
                              onPress={() => handleSelectPreset(preset.id)}
                              style={[
                                styles.presetChip,
                                dark && styles.btnDark,
                                active && styles.presetChipActive,
                              ]}
                            >
                              <ExpenseBrandLogo presetId={preset.id} size={22} />
                              <Text
                                style={[
                                  styles.presetChipText,
                                  dark && styles.textDark,
                                  active && styles.presetChipTextActive,
                                ]}
                              >
                                {preset.shortName}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}

                <Text style={[styles.fieldLabel, dark && styles.textDark]}>
                  Tên khoản chi
                </Text>
                <TextInput
                  style={[styles.input, dark && styles.inputDark]}
                  value={editor.name}
                  onChangeText={(name) =>
                    setEditor((prev) => (prev ? { ...prev, name } : null))
                  }
                  placeholder="Ví dụ: Gói Data 4G"
                  placeholderTextColor="#94a3b8"
                />

                <Text style={[styles.fieldLabel, dark && styles.textDark]}>
                  Số tiền (VNĐ)
                </Text>
                <TextInput
                  style={[styles.input, dark && styles.inputDark]}
                  keyboardType="number-pad"
                  value={editor.amountText}
                  onChangeText={(amountText) =>
                    setEditor((prev) => (prev ? { ...prev, amountText } : null))
                  }
                  placeholder="Ví dụ: 100000"
                  placeholderTextColor="#94a3b8"
                />

                <View style={styles.presetGrid}>
                  {AMOUNT_CHIPS.map((chip) => (
                    <Pressable
                      key={chip.label}
                      onPress={() =>
                        setEditor((prev) =>
                          prev ? { ...prev, amountText: String(chip.value) } : null,
                        )
                      }
                      style={[
                        styles.smallChip,
                        dark && styles.btnDark,
                        Number(editor.amountText) === chip.value && styles.btnPrimary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallChipText,
                          dark && styles.textDark,
                          Number(editor.amountText) === chip.value &&
                            styles.btnPrimaryText,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={[styles.fieldLabel, dark && styles.textDark]}>
                  Ngày gia hạn hằng tháng (1 – 31)
                </Text>
                <View style={styles.dayStepperRow}>
                  <Pressable
                    onPress={() =>
                      setEditor((prev) =>
                        prev
                          ? { ...prev, dayOfMonth: Math.max(1, prev.dayOfMonth - 1) }
                          : null,
                      )
                    }
                    style={[styles.btn, dark && styles.btnDark]}
                  >
                    <Text style={[styles.btnText, dark && styles.textDark]}>−</Text>
                  </Pressable>
                  <Text style={[styles.dayStepperValue, dark && styles.textDark]}>
                    Ngày {editor.dayOfMonth}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setEditor((prev) =>
                        prev
                          ? { ...prev, dayOfMonth: Math.min(31, prev.dayOfMonth + 1) }
                          : null,
                      )
                    }
                    style={[styles.btn, dark && styles.btnDark]}
                  >
                    <Text style={[styles.btnText, dark && styles.textDark]}>+</Text>
                  </Pressable>
                </View>
              </ScrollView>

              <View style={styles.dialogActionsRow}>
                <Pressable
                  onPress={() => setEditor(null)}
                  style={[styles.btn, dark && styles.btnDark]}
                >
                  <Text style={[styles.btnText, dark && styles.textDark]}>Hủy</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveEditor()}
                  style={[styles.btn, styles.btnPrimary]}
                >
                  <Text style={styles.btnPrimaryText}>Lưu khoản chi</Text>
                </Pressable>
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
  title: { fontSize: 20, fontWeight: '800', color: '#111827' },
  content: { padding: 16, gap: 12 },
  card: {
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardDark: {
    backgroundColor: '#111827',
    borderColor: '#334155',
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  summaryCount: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  totalAmount: { fontSize: 26, fontWeight: '900', color: '#0f172a' },
  paidSummaryText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  gridHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  addMiniBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addMiniBtnText: { color: '#111827', fontSize: 12, fontWeight: '800' },
  grid31: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -2.5,
  },
  dayCellWrap: {
    width: '14.285%',
    padding: 2.5,
  },
  dayCell: {
    minHeight: 58,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    padding: 4,
    justifyContent: 'space-between',
  },
  dayCellDark: {
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
  },
  dayCellHasItems: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
  },
  dayCellHasItemsDark: {
    backgroundColor: '#1e293b',
    borderColor: '#475569',
  },
  dayCellSelected: {
    borderColor: '#f59e0b',
    borderWidth: 2,
    backgroundColor: '#fffbeb',
  },
  dayNumberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayNumber: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  dayNumberSelected: {
    color: '#b45309',
  },
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#ef4444',
  },
  cellContent: {
    alignItems: 'center',
    gap: 2,
  },
  cellLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  moreCount: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
  },
  cellAmount: {
    fontSize: 9,
    fontWeight: '700',
    color: '#475569',
  },
  cellAmountSelected: {
    color: '#92400e',
  },
  cellEmptySpace: {
    height: 22,
  },
  emptyCopy: { fontSize: 13, color: '#64748b', lineHeight: 19 },
  expenseRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  expenseRowCardDark: {
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
  },
  paidCard: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
  },
  paidCardDark: {
    backgroundColor: 'rgba(22, 163, 74, 0.12)',
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  expenseMain: { flex: 1, gap: 3 },
  expenseName: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  expenseAmount: { fontSize: 14, fontWeight: '800', color: '#dc2626' },
  expenseActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  smallChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  smallChipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  paidChip: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  paidChipText: {
    color: '#ffffff',
  },
  deleteText: { fontSize: 12, fontWeight: '700', color: '#dc2626' },
  allListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  allListRowDark: {
    borderTopColor: '#1e293b',
  },
  allListText: { flex: 1, gap: 2 },
  allListSub: { fontSize: 12, color: '#64748b' },
  btn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#ffffff',
  },
  btnDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  btnPrimary: {
    backgroundColor: '#f59e0b',
    borderColor: '#f59e0b',
  },
  btnText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  btnPrimaryText: { fontSize: 13, fontWeight: '800', color: '#111827' },
  dialogOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 60,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    borderRadius: 18,
    padding: 16,
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dialogTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  dialogScroll: { maxHeight: 420 },
  dialogScrollContent: { gap: 10, paddingBottom: 8 },
  presetGroup: { gap: 6 },
  presetGroupLabel: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  presetChipActive: {
    borderColor: '#f59e0b',
    backgroundColor: '#fffbeb',
  },
  presetChipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  presetChipTextActive: { color: '#92400e', fontWeight: '800' },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: '#1e293b', marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: 15,
  },
  inputDark: {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    color: '#f8fafc',
  },
  dayStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dayStepperValue: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  dialogActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  textDark: { color: '#f8fafc' },
  subDark: { color: '#94a3b8' },
});
