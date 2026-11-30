import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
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
  manualExpenseCategories,
  manualIncomeCategories,
} from '../expenses/catalog';
import {
  addManualTransaction,
  currentMonthKey,
  deleteManualTransaction,
  deleteMonthlyExpense,
  formatCompactVnd,
  formatFullVnd,
  getAnnualLedgerReport,
  getExpensesByDay,
  getMonthlyLedgerReport,
  getPaidSummaryForMonth,
  getTotalMonthlyAmount,
  parseExpenseAmount,
  toggleExpensePaidForMonth,
  upsertMonthlyExpense,
} from '../expenses/engine';
import type {
  ExpensePresetId,
  LedgerEntry,
  ManualCategoryId,
  MonthlyExpenseItem,
  MonthlyExpensesState,
  TransactionType,
} from '../expenses/types';
import { scheduleMonthlyExpenseNotifications } from '../services/expenseNotifications';
import { useScheduleStore } from '../store/scheduleStore';
import { ExpenseBottomBar, type ExpenseTabKey } from './ExpenseBottomBar';
import { ExpenseBrandLogo } from './ExpenseBrandLogo';
import { ExpenseCategoryIcon } from './ExpenseCategoryIcon';

interface Props {
  visible: boolean;
  expenses: MonthlyExpensesState;
  onClose: () => void;
  onChange: (next: MonthlyExpensesState) => void;
}

interface RecurringEditorState {
  id?: string;
  presetId: ExpensePresetId;
  name: string;
  amountText: string;
  dayOfMonth: number;
}

const DAYS_31 = Array.from({ length: 31 }, (_, idx) => idx + 1);
const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const AMOUNT_CHIPS = [
  { label: '50k', value: 50_000 },
  { label: '100k', value: 100_000 },
  { label: '200k', value: 200_000 },
  { label: '500k', value: 500_000 },
  { label: '1tr', value: 1_000_000 },
  { label: '3tr', value: 3_000_000 },
] as const;

function formatInputDatePill(dateKey: string): string {
  const parsed = parseISO(dateKey);
  const wd = WEEKDAY_VI[parsed.getDay()];
  return `${format(parsed, 'dd.MM.yyyy')} (${wd})`;
}

function formatMonthRangeBar(year: number, monthIndex: number): string {
  const start = new Date(year, monthIndex, 1);
  const end = endOfMonth(start);
  return `Tháng ${monthIndex + 1} ${year} (${format(start, 'dd/MM')} – ${format(end, 'dd/MM')})`;
}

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
  const todayKey = format(now, 'yyyy-MM-dd');
  const todayDay = now.getDate();
  const monthKeyNow = currentMonthKey(now);
  const currentMonthLabel = `Tháng ${now.getMonth() + 1}`;

  // 4 tab phía dưới: Nhập | Lịch | Báo cáo | Định kỳ
  const [activeTab, setActiveTab] = useState<ExpenseTabKey>('input');

  // --- State cho Tab 1: Nhập (Input) ---
  const [inputType, setInputType] = useState<TransactionType>('expense');
  const [inputDate, setInputDate] = useState<string>(todayKey);
  const [inputNote, setInputNote] = useState<string>('');
  const [inputAmountText, setInputAmountText] = useState<string>('');
  const [inputCategoryId, setInputCategoryId] = useState<ManualCategoryId>('food');

  // --- State cho Tab 2: Lịch (Calendar) ---
  const [calYear, setCalYear] = useState<number>(now.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(now.getMonth());
  const [calSelectedDate, setCalSelectedDate] = useState<string>(todayKey);
  const [calSearchOpen, setCalSearchOpen] = useState<boolean>(false);
  const [calSearchQuery, setCalSearchQuery] = useState<string>('');
  const [calFilterBySelectedDay, setCalFilterBySelectedDay] = useState<boolean>(false);

  // --- State cho Tab 3: Báo cáo (Report) ---
  const [reportScope, setReportScope] = useState<'monthly' | 'annual'>('monthly');
  const [reportYear, setReportYear] = useState<number>(now.getFullYear());
  const [reportMonth, setReportMonth] = useState<number>(now.getMonth());
  const [reportTypeTab, setReportTypeTab] = useState<TransactionType>('expense');

  // --- State cho Tab 4: Định kỳ (31-day Recurring) ---
  const [selectedDay31, setSelectedDay31] = useState<number>(todayDay);
  const [recurringEditor, setRecurringEditor] = useState<RecurringEditorState | null>(null);

  const topSafePadding = Math.max(insets.top, Platform.OS === 'ios' ? 54 : 18);
  const scrollBottomPadding = Math.max(insets.bottom, 16) + 96;

  // --- Derived data for Tab 2: Calendar (gộp cả định kỳ!) ---
  const calendarReport = useMemo(
    () => getMonthlyLedgerReport(expenses, calYear, calMonth),
    [expenses, calYear, calMonth],
  );

  const calendarGridDays = useMemo(() => {
    const start = startOfMonth(new Date(calYear, calMonth, 1));
    const end = endOfMonth(start);
    return eachDayOfInterval({
      start: startOfWeek(start, { weekStartsOn: 1 }),
      end: endOfWeek(end, { weekStartsOn: 1 }),
    });
  }, [calYear, calMonth]);

  const calendarTotalsByDate = useMemo(() => {
    const map: Record<string, { income: number; expense: number }> = {};
    for (const entry of calendarReport.entries) {
      if (!map[entry.date]) map[entry.date] = { income: 0, expense: 0 };
      if (entry.type === 'income') map[entry.date].income += entry.amount;
      else map[entry.date].expense += entry.amount;
    }
    return map;
  }, [calendarReport.entries]);

  const calendarFilteredEntries = useMemo(() => {
    let list = calendarReport.entries;
    if (calFilterBySelectedDay) {
      list = list.filter((e) => e.date === calSelectedDate);
    }
    if (calSearchQuery.trim()) {
      const q = calSearchQuery.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.categoryName.toLowerCase().includes(q),
      );
    }
    return list;
  }, [calendarReport.entries, calFilterBySelectedDay, calSelectedDate, calSearchQuery]);

  const calendarGroupedByDate = useMemo(() => {
    const groups: { date: string; items: LedgerEntry[]; net: number }[] = [];
    const byDate = new Map<string, LedgerEntry[]>();
    for (const entry of calendarFilteredEntries) {
      const arr = byDate.get(entry.date) ?? [];
      arr.push(entry);
      byDate.set(entry.date, arr);
    }
    for (const [date, items] of byDate.entries()) {
      const net = items.reduce(
        (sum, e) => sum + (e.type === 'income' ? e.amount : -e.amount),
        0,
      );
      groups.push({ date, items, net });
    }
    return groups.sort((a, b) => b.date.localeCompare(a.date));
  }, [calendarFilteredEntries]);

  // --- Derived data for Tab 3: Report (gộp cả định kỳ!) ---
  const activeReport = useMemo(
    () =>
      reportScope === 'monthly'
        ? getMonthlyLedgerReport(expenses, reportYear, reportMonth)
        : getAnnualLedgerReport(expenses, reportYear),
    [expenses, reportScope, reportYear, reportMonth],
  );

  // --- Derived data for Tab 4: Recurring 31 days ---
  const byDay31 = useMemo(() => getExpensesByDay(expenses.items), [expenses.items]);
  const totalMonthlyRecurring = useMemo(
    () => getTotalMonthlyAmount(expenses.items),
    [expenses.items],
  );
  const paidSummary = useMemo(
    () => getPaidSummaryForMonth(expenses.items, monthKeyNow),
    [expenses.items, monthKeyNow],
  );
  const selectedDay31Items = byDay31[selectedDay31] ?? [];
  const sortedRecurringItems = useMemo(
    () =>
      [...expenses.items].sort(
        (a, b) => a.dayOfMonth - b.dayOfMonth || b.amount - a.amount,
      ),
    [expenses.items],
  );

  // --- Handlers: Tab 1 (Input) ---
  const handleSwitchInputType = (nextType: TransactionType) => {
    setInputType(nextType);
    setInputCategoryId(nextType === 'expense' ? 'food' : 'salary');
  };

  const stepInputDate = (delta: number) => {
    const next = addDays(parseISO(inputDate), delta);
    setInputDate(format(next, 'yyyy-MM-dd'));
  };

  const handleSubmitManual = () => {
    const amount = parseExpenseAmount(inputAmountText);
    if (amount === null) {
      Alert.alert('Số tiền chưa hợp lệ', 'Vui lòng nhập số tiền lớn hơn 0 (VD: 50000 hoặc 50k).');
      return;
    }
    try {
      const next = addManualTransaction(expenses, {
        type: inputType,
        categoryId: inputCategoryId,
        amount,
        date: inputDate,
        note: inputNote,
      });
      onChange(next);
      setInputAmountText('');
      setInputNote('');
      Alert.alert(
        'Đã lưu giao dịch',
        `${inputType === 'income' ? '+' : '-'}${formatFullVnd(amount)} vào ngày ${format(parseISO(inputDate), 'dd/MM/yyyy')}.`,
      );
    } catch (error) {
      Alert.alert(
        'Không thể lưu',
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại.',
      );
    }
  };

  // --- Handlers: Tab 2 (Calendar) ---
  const stepCalendarMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
    setCalFilterBySelectedDay(false);
  };

  const handleDeleteManualTx = (entry: LedgerEntry) => {
    if (!entry.transactionId) return;
    Alert.alert('Xóa giao dịch', `Xóa "${entry.title}" (${formatFullVnd(entry.amount)})?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => onChange(deleteManualTransaction(expenses, entry.transactionId!)),
      },
    ]);
  };

  // --- Handlers: Tab 3 (Report) ---
  const stepReportPeriod = (delta: number) => {
    if (reportScope === 'annual') {
      setReportYear((y) => y + delta);
    } else {
      const d = new Date(reportYear, reportMonth + delta, 1);
      setReportYear(d.getFullYear());
      setReportMonth(d.getMonth());
    }
  };

  // --- Handlers: Tab 4 (Recurring 31-day) ---
  const openAddRecurringForDay = (day: number) => {
    const preset = getExpensePreset('mobile_data');
    setRecurringEditor({
      presetId: preset.id,
      name: preset.name,
      amountText: preset.suggestedAmount ? String(preset.suggestedAmount) : '',
      dayOfMonth: day,
    });
  };

  const openEditRecurring = (item: MonthlyExpenseItem) => {
    setRecurringEditor({
      id: item.id,
      presetId: item.presetId,
      name: item.name,
      amountText: String(item.amount),
      dayOfMonth: item.dayOfMonth,
    });
  };

  const handleSelectRecurringPreset = (presetId: ExpensePresetId) => {
    const preset = getExpensePreset(presetId);
    setRecurringEditor((prev) => {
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

  const handleSaveRecurring = async () => {
    if (!recurringEditor) return;
    const amount = parseExpenseAmount(recurringEditor.amountText);
    if (amount === null) {
      Alert.alert('Số tiền chưa hợp lệ', 'Vui lòng nhập số tiền lớn hơn 0 (VD: 100000 hoặc 100k).');
      return;
    }
    try {
      const next = upsertMonthlyExpense(expenses, {
        id: recurringEditor.id,
        presetId: recurringEditor.presetId,
        name: recurringEditor.name,
        amount,
        dayOfMonth: recurringEditor.dayOfMonth,
      });
      onChange(next);
      setSelectedDay31(recurringEditor.dayOfMonth);
      setRecurringEditor(null);
      await scheduleMonthlyExpenseNotifications(next).catch(() => {});
    } catch (error) {
      Alert.alert(
        'Không thể lưu',
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại.',
      );
    }
  };

  const handleDeleteRecurring = (item: MonthlyExpenseItem) => {
    Alert.alert('Xóa khoản định kỳ', `Xóa "${item.name}" khỏi ngày ${item.dayOfMonth} hằng tháng?`, [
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
    const next = toggleExpensePaidForMonth(expenses, item.id, monthKeyNow);
    onChange(next);
    void scheduleMonthlyExpenseNotifications(next).catch(() => {});
  };

  const handleDay31Press = (day: number) => {
    if (selectedDay31 === day && (byDay31[day]?.length ?? 0) === 0) {
      openAddRecurringForDay(day);
      return;
    }
    setSelectedDay31(day);
  };

  const closeModal = () => {
    setRecurringEditor(null);
    onClose();
  };

  // =========================================================================
  // RENDER HEADER (thay đổi linh hoạt theo từng trong 4 tab giống ảnh mẫu)
  // =========================================================================
  const renderTopHeader = () => (
    <View
      style={[
        styles.header,
        dark && styles.headerDark,
        { paddingTop: topSafePadding },
      ]}
    >
      <View style={styles.headerLeft}>
        <Text style={[styles.brandMini, dark && styles.subDark]}>Chi phí</Text>
      </View>

      {activeTab === 'input' ? (
        <View style={[styles.segmentPill, dark && styles.segmentPillDark]}>
          <Pressable
            onPress={() => handleSwitchInputType('expense')}
            style={[
              styles.segmentBtn,
              inputType === 'expense' &&
                (dark ? styles.segmentBtnActiveDark : styles.segmentBtnActive),
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                dark && styles.subDark,
                inputType === 'expense' && styles.segmentTextActive,
              ]}
            >
              Chi tiêu
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSwitchInputType('income')}
            style={[
              styles.segmentBtn,
              inputType === 'income' &&
                (dark ? styles.segmentBtnActiveDark : styles.segmentBtnActive),
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                dark && styles.subDark,
                inputType === 'income' && styles.segmentTextActive,
              ]}
            >
              Thu nhập
            </Text>
          </Pressable>
        </View>
      ) : activeTab === 'report' ? (
        <View style={[styles.segmentPill, dark && styles.segmentPillDark]}>
          <Pressable
            onPress={() => setReportScope('monthly')}
            style={[
              styles.segmentBtn,
              reportScope === 'monthly' &&
                (dark ? styles.segmentBtnActiveDark : styles.segmentBtnActive),
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                dark && styles.subDark,
                reportScope === 'monthly' && styles.segmentTextActive,
              ]}
            >
              Tháng
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setReportScope('annual')}
            style={[
              styles.segmentBtn,
              reportScope === 'annual' &&
                (dark ? styles.segmentBtnActiveDark : styles.segmentBtnActive),
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                dark && styles.subDark,
                reportScope === 'annual' && styles.segmentTextActive,
              ]}
            >
              Năm
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text style={[styles.headerCenterTitle, dark && styles.textDark]}>
          {activeTab === 'calendar' ? 'Lịch' : 'Định kỳ'}
        </Text>
      )}

      <View style={styles.headerRight}>
        {activeTab === 'calendar' && (
          <Pressable
            onPress={() => setCalSearchOpen((v) => !v)}
            style={[styles.circleBtn, dark && styles.btnDark]}
          >
            <Text style={[styles.btnText, dark && styles.textDark]}>Tìm</Text>
          </Pressable>
        )}
        <Pressable
          onPress={closeModal}
          style={[styles.closeBtn, dark && styles.btnDark]}
        >
          <Text style={[styles.btnText, dark && styles.textDark]}>Đóng</Text>
        </Pressable>
      </View>
    </View>
  );

  // =========================================================================
  // TAB 1: NHẬP (Input — giống hệt hình 1)
  // =========================================================================
  const renderInputTab = () => {
    const categories =
      inputType === 'expense' ? manualExpenseCategories : manualIncomeCategories;

    return (
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: scrollBottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.formCard, dark && styles.cardDark]}>
          {/* Hàng Ngày */}
          <View style={[styles.formRow, dark && styles.formRowDark]}>
            <Text style={[styles.formRowLabel, dark && styles.textDark]}>Ngày</Text>
            <View style={styles.dateStepperWrap}>
              <Pressable onPress={() => stepInputDate(-1)} style={styles.arrowHit}>
                <Text style={[styles.arrowText, dark && styles.textDark]}>‹</Text>
              </Pressable>
              <View style={[styles.creamPill, dark && styles.creamPillDark]}>
                <Text style={[styles.creamPillText, dark && styles.textDark]}>
                  {formatInputDatePill(inputDate)}
                </Text>
              </View>
              <Pressable onPress={() => stepInputDate(1)} style={styles.arrowHit}>
                <Text style={[styles.arrowText, dark && styles.textDark]}>›</Text>
              </Pressable>
            </View>
          </View>

          {/* Hàng Ghi chú */}
          <View style={[styles.formRow, dark && styles.formRowDark]}>
            <Text style={[styles.formRowLabel, dark && styles.textDark]}>Ghi chú</Text>
            <TextInput
              style={[styles.inlineInput, dark && styles.textDark]}
              value={inputNote}
              onChangeText={setInputNote}
              placeholder="Nhập ghi chú..."
              placeholderTextColor="#94a3b8"
            />
          </View>

          {/* Hàng Số tiền */}
          <View style={styles.formRowLast}>
            <Text style={[styles.formRowLabel, dark && styles.textDark]}>
              {inputType === 'expense' ? 'Chi tiêu' : 'Thu nhập'}
            </Text>
            <View style={[styles.amountBox, dark && styles.creamPillDark]}>
              <TextInput
                style={[styles.amountInput, dark && styles.textDark]}
                keyboardType="number-pad"
                value={inputAmountText}
                onChangeText={setInputAmountText}
                placeholder="0"
                placeholderTextColor="#94a3b8"
              />
            </View>
            <Text style={[styles.currencyUnit, dark && styles.textDark]}>₫</Text>
          </View>

          <View style={styles.quickChipsRow}>
            {AMOUNT_CHIPS.slice(0, 5).map((chip) => (
              <Pressable
                key={chip.label}
                onPress={() => setInputAmountText(String(chip.value))}
                style={[styles.smallChip, dark && styles.btnDark]}
              >
                <Text style={[styles.smallChipText, dark && styles.textDark]}>
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Lưới Danh mục 3 cột */}
        <Text style={[styles.sectionTitle, dark && styles.textDark]}>Danh mục</Text>
        <View style={styles.catGrid3}>
          {categories.map((cat) => {
            const selected = inputCategoryId === cat.id;
            return (
              <View key={cat.id} style={styles.catCellWrap}>
                <Pressable
                  onPress={() => setInputCategoryId(cat.id)}
                  style={[
                    styles.catCell,
                    dark && styles.cardDark,
                    selected && styles.catCellSelected,
                  ]}
                >
                  <ExpenseCategoryIcon categoryId={cat.id} size={30} />
                  <Text
                    style={[
                      styles.catCellLabel,
                      dark && styles.textDark,
                      selected && styles.catCellLabelSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Nút Submit cam bo tròn toàn chiều ngang */}
        <Pressable onPress={handleSubmitManual} style={styles.submitPillBtn}>
          <Text style={styles.submitPillBtnText}>
            {inputType === 'expense' ? 'Lưu khoản chi' : 'Lưu khoản thu'}
          </Text>
        </Pressable>
      </ScrollView>
    );
  };

  // =========================================================================
  // TAB 2: LỊCH (Calendar — giống hình 2 & tự động trừ chi phí định kỳ!)
  // =========================================================================
  const renderCalendarTab = () => {
    const netColor = calendarReport.netBalance >= 0 ? '#16a34a' : '#dc2626';
    const netPrefix = calendarReport.netBalance >= 0 ? '+' : '-';

    return (
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: scrollBottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {calSearchOpen && (
          <TextInput
            style={[styles.input, dark && styles.inputDark]}
            value={calSearchQuery}
            onChangeText={setCalSearchQuery}
            placeholder="Tìm theo tên khoản chi hoặc danh mục..."
            placeholderTextColor="#94a3b8"
          />
        )}

        {/* Thanh chuyển tháng màu kem */}
        <View style={styles.periodBarRow}>
          <Pressable onPress={() => stepCalendarMonth(-1)} style={styles.arrowHit}>
            <Text style={[styles.arrowText, dark && styles.textDark]}>‹</Text>
          </Pressable>
          <View style={[styles.creamPeriodBar, dark && styles.creamPillDark]}>
            <Text style={[styles.creamPeriodText, dark && styles.textDark]}>
              {formatMonthRangeBar(calYear, calMonth)}
            </Text>
          </View>
          <Pressable onPress={() => stepCalendarMonth(1)} style={styles.arrowHit}>
            <Text style={[styles.arrowText, dark && styles.textDark]}>›</Text>
          </Pressable>
        </View>

        {/* Lưới lịch Mon–Sun */}
        <View style={[styles.calendarCard, dark && styles.cardDark]}>
          <View style={[styles.weekdayRow, dark && styles.weekdayRowDark]}>
            {WEEKDAY_HEADERS.map((wd, i) => (
              <View key={wd} style={styles.weekdayCell}>
                <Text
                  style={[
                    styles.weekdayText,
                    dark && styles.subDark,
                    i === 5 && styles.satText,
                    i === 6 && styles.sunText,
                  ]}
                >
                  {wd}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.calGrid}>
            {calendarGridDays.map((dayObj, idx) => {
              const dateKey = format(dayObj, 'yyyy-MM-dd');
              const inMonth = isSameMonth(dayObj, new Date(calYear, calMonth, 1));
              const isSelected = calSelectedDate === dateKey && calFilterBySelectedDay;
              const isToday = dateKey === todayKey;
              const totals = calendarTotalsByDate[dateKey];
              const colIdx = idx % 7;

              return (
                <Pressable
                  key={dateKey}
                  onPress={() => {
                    if (calSelectedDate === dateKey && calFilterBySelectedDay) {
                      setCalFilterBySelectedDay(false);
                    } else {
                      setCalSelectedDate(dateKey);
                      setCalFilterBySelectedDay(true);
                    }
                  }}
                  style={[
                    styles.calDayCell,
                    dark && styles.calDayCellDark,
                    isToday && (dark ? styles.calDayTodayDark : styles.calDayToday),
                    isSelected && styles.calDaySelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.calDayNum,
                      dark && styles.textDark,
                      !inMonth && styles.calDayMuted,
                      inMonth && colIdx === 5 && styles.satText,
                      inMonth && colIdx === 6 && styles.sunText,
                    ]}
                  >
                    {dayObj.getDate()}
                  </Text>
                  {inMonth && totals ? (
                    <View style={styles.calCellAmounts}>
                      {totals.income > 0 && (
                        <Text style={styles.calIncMini} numberOfLines={1}>
                          +{formatCompactVnd(totals.income)}
                        </Text>
                      )}
                      {totals.expense > 0 && (
                        <Text style={styles.calExpMini} numberOfLines={1}>
                          -{formatCompactVnd(totals.expense)}
                        </Text>
                      )}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {/* 3 cột tổng hợp Thu nhập | Chi tiêu (đã gồm định kỳ) | Tổng cộng */}
          <View style={[styles.calSummaryRow, dark && styles.formRowDark]}>
            <View style={styles.calSummaryCol}>
              <Text style={[styles.calSummaryLabel, dark && styles.subDark]}>
                Thu nhập
              </Text>
              <Text
                style={styles.incomeText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.68}
              >
                +{formatFullVnd(calendarReport.totalIncome)}
              </Text>
            </View>
            <View style={styles.calSummaryCol}>
              <Text style={[styles.calSummaryLabel, dark && styles.subDark]}>
                Chi tiêu
              </Text>
              <Text
                style={styles.expenseText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.68}
              >
                -{formatFullVnd(calendarReport.totalExpense)}
              </Text>
            </View>
            <View style={styles.calSummaryCol}>
              <Text style={[styles.calSummaryLabel, dark && styles.subDark]}>
                Tổng cộng
              </Text>
              <Text
                style={[styles.totalNetText, { color: netColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.68}
              >
                {netPrefix}
                {formatFullVnd(Math.abs(calendarReport.netBalance))}
              </Text>
            </View>
          </View>
        </View>

        {/* Thanh chuyển lọc ngày đang chọn / cả tháng */}
        <View style={styles.gridHeaderRow}>
          <Text style={[styles.sectionTitle, dark && styles.textDark]}>
            {calFilterBySelectedDay
              ? `Giao dịch ngày ${format(parseISO(calSelectedDate), 'dd/MM/yyyy')}`
              : `Giao dịch Tháng ${calMonth + 1} (gồm định kỳ)`}
          </Text>
          {calFilterBySelectedDay && (
            <Pressable
              onPress={() => setCalFilterBySelectedDay(false)}
              style={[styles.smallChip, dark && styles.btnDark]}
            >
              <Text style={[styles.smallChipText, dark && styles.textDark]}>
                Xem cả tháng
              </Text>
            </Pressable>
          )}
        </View>

        {calendarGroupedByDate.length === 0 ? (
          <View style={[styles.card, dark && styles.cardDark]}>
            <Text style={[styles.emptyCopy, dark && styles.subDark]}>
              Chưa có giao dịch nào trong khoảng này.
            </Text>
          </View>
        ) : (
          calendarGroupedByDate.map((group) => (
            <View key={group.date} style={[styles.card, dark && styles.cardDark]}>
              <View style={styles.gridHeaderRow}>
                <Text style={[styles.dayGroupDate, dark && styles.textDark]}>
                  {format(parseISO(group.date), 'dd/MM/yyyy')}
                </Text>
                <Text
                  style={[
                    styles.dayGroupNet,
                    { color: group.net >= 0 ? '#16a34a' : '#dc2626' },
                  ]}
                >
                  {group.net >= 0 ? '+' : '-'}
                  {formatFullVnd(Math.abs(group.net))}
                </Text>
              </View>

              {group.items.map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => {
                    if (entry.isRecurring && entry.recurringItemId) {
                      const found = expenses.items.find(
                        (i) => i.id === entry.recurringItemId,
                      );
                      if (found) setSelectedDay31(found.dayOfMonth);
                      setActiveTab('recurring');
                    } else {
                      handleDeleteManualTx(entry);
                    }
                  }}
                  style={[styles.ledgerRow, dark && styles.allListRowDark]}
                >
                  {entry.isRecurring && entry.presetId ? (
                    <ExpenseBrandLogo presetId={entry.presetId} size={32} />
                  ) : (
                    <ExpenseCategoryIcon categoryId={entry.categoryId} size={32} />
                  )}
                  <View style={styles.allListText}>
                    <View style={styles.entryTitleRow}>
                      <Text
                        style={[styles.expenseName, dark && styles.textDark]}
                        numberOfLines={1}
                      >
                        {entry.title}
                      </Text>
                      {entry.isRecurring && (
                        <View style={styles.recurringTag}>
                          <Text style={styles.recurringTagText}>Định kỳ</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.allListSub, dark && styles.subDark]}>
                      {entry.categoryName}
                      {!entry.isRecurring ? ' · chạm để xóa' : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.ledgerAmount,
                      entry.type === 'income'
                        ? styles.incomeText
                        : styles.expenseText,
                    ]}
                  >
                    {entry.type === 'income' ? '+' : '-'}
                    {formatFullVnd(entry.amount)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  // =========================================================================
  // TAB 3: BÁO CÁO (Report — giống hình 3 & tự động trừ chi phí định kỳ!)
  // =========================================================================
  const renderReportTab = () => {
    const breakdownList =
      reportTypeTab === 'expense'
        ? activeReport.expenseCategories
        : activeReport.incomeCategories;
    const netColor = activeReport.netBalance >= 0 ? '#16a34a' : '#dc2626';
    const netPrefix = activeReport.netBalance >= 0 ? '+' : '-';

    return (
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: scrollBottomPadding },
        ]}
      >
        {/* Thanh chuyển tháng / năm màu kem */}
        <View style={styles.periodBarRow}>
          <Pressable onPress={() => stepReportPeriod(-1)} style={styles.arrowHit}>
            <Text style={[styles.arrowText, dark && styles.textDark]}>‹</Text>
          </Pressable>
          <View style={[styles.creamPeriodBar, dark && styles.creamPillDark]}>
            <Text style={[styles.creamPeriodText, dark && styles.textDark]}>
              {reportScope === 'monthly'
                ? formatMonthRangeBar(reportYear, reportMonth)
                : `Năm ${reportYear} (01/01 – 31/12)`}
            </Text>
          </View>
          <Pressable onPress={() => stepReportPeriod(1)} style={styles.arrowHit}>
            <Text style={[styles.arrowText, dark && styles.textDark]}>›</Text>
          </Pressable>
        </View>

        {/* 3 thẻ tóm tắt giống hệt hình 3 (Chi tiêu đã tự cộng/trừ Định kỳ!) */}
        <View style={styles.reportCardsGrid}>
          <View style={styles.reportTopTwo}>
            <View style={[styles.reportStatBox, dark && styles.cardDark]}>
              <Text style={[styles.reportStatLabel, dark && styles.subDark]}>
                Chi tiêu
              </Text>
              <Text
                style={styles.reportStatAmountExpense}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                -{formatFullVnd(activeReport.totalExpense)}
              </Text>
            </View>
            <View style={[styles.reportStatBox, dark && styles.cardDark]}>
              <Text style={[styles.reportStatLabel, dark && styles.subDark]}>
                Thu nhập
              </Text>
              <Text
                style={styles.reportStatAmountIncome}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                +{formatFullVnd(activeReport.totalIncome)}
              </Text>
            </View>
          </View>

          <View style={[styles.reportStatBoxFull, dark && styles.cardDark]}>
            <Text style={[styles.reportStatLabel, dark && styles.subDark]}>
              Thu chi ròng
            </Text>
            <Text
              style={[styles.reportNetValue, { color: netColor }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {netPrefix}
              {formatFullVnd(Math.abs(activeReport.netBalance))}
            </Text>
          </View>
        </View>

        {/* 2 tab gạch chân cam: Chi tiêu | Thu nhập */}
        <View style={[styles.underlineTabs, dark && styles.formRowDark]}>
          <Pressable
            onPress={() => setReportTypeTab('expense')}
            style={[
              styles.underlineTabItem,
              reportTypeTab === 'expense' && styles.underlineTabActive,
            ]}
          >
            <Text
              style={[
                styles.underlineTabText,
                dark && styles.subDark,
                reportTypeTab === 'expense' && styles.underlineTabTextActive,
              ]}
            >
              Chi tiêu
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setReportTypeTab('income')}
            style={[
              styles.underlineTabItem,
              reportTypeTab === 'income' && styles.underlineTabActive,
            ]}
          >
            <Text
              style={[
                styles.underlineTabText,
                dark && styles.subDark,
                reportTypeTab === 'income' && styles.underlineTabTextActive,
              ]}
            >
              Thu nhập
            </Text>
          </Pressable>
        </View>

        {/* Thanh tỷ trọng & Danh sách phân bổ theo danh mục */}
        <View style={[styles.card, dark && styles.cardDark]}>
          {breakdownList.length === 0 ? (
            <Text style={[styles.emptyCopy, dark && styles.subDark]}>
              Chưa có dữ liệu {reportTypeTab === 'expense' ? 'chi tiêu' : 'thu nhập'} trong kỳ này.
            </Text>
          ) : (
            <>
              <View style={[styles.stackedBar, dark && styles.stackedBarDark]}>
                {breakdownList.map((cat) => (
                  <View
                    key={cat.categoryId}
                    style={{
                      flex: Math.max(0.5, cat.percentage),
                      backgroundColor: cat.color,
                      height: '100%',
                    }}
                  />
                ))}
              </View>

              {breakdownList.map((cat) => (
                <View
                  key={cat.categoryId}
                  style={[styles.breakdownRow, dark && styles.allListRowDark]}
                >
                  <ExpenseCategoryIcon categoryId={cat.categoryId} size={32} />
                  <View style={styles.allListText}>
                    <Text style={[styles.expenseName, dark && styles.textDark]}>
                      {cat.name}
                    </Text>
                    <Text style={[styles.allListSub, dark && styles.subDark]}>
                      {cat.percentage}% · {cat.count} khoản
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.ledgerAmount,
                      reportTypeTab === 'income'
                        ? styles.incomeText
                        : styles.expenseText,
                    ]}
                  >
                    {reportTypeTab === 'income' ? '+' : '-'}
                    {formatFullVnd(cat.amount)}
                  </Text>
                </View>
              ))}
            </>
          )}
        </View>
      </ScrollView>
    );
  };

  // =========================================================================
  // TAB 4: ĐỊNH KỲ (Lưới 31 ô + 20 Logo app tiện ích & Nhà cửa điện nước)
  // =========================================================================
  const renderRecurringTab = () => (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingBottom: scrollBottomPadding },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {/* Tổng quan chi phí định kỳ */}
      <View style={[styles.card, dark && styles.cardDark]}>
        <View style={styles.summaryTopRow}>
          <Text style={[styles.summaryLabel, dark && styles.subDark]}>
            Tổng định kỳ / tháng
          </Text>
          <Text style={[styles.summaryCount, dark && styles.subDark]}>
            {expenses.items.length} khoản
          </Text>
        </View>
        <Text style={[styles.totalAmount, dark && styles.textDark]}>
          {formatFullVnd(totalMonthlyRecurring)}
        </Text>
        {expenses.items.length > 0 && (
          <Text style={[styles.paidSummaryText, dark && styles.subDark]}>
            {currentMonthLabel}: Đã đóng {formatFullVnd(paidSummary.paidAmount)} · Còn lại{' '}
            {formatFullVnd(paidSummary.remainingAmount)}
          </Text>
        )}
      </View>

      {/* Lưới 31 ô đánh số 1..31 */}
      <View style={[styles.card, dark && styles.cardDark]}>
        <View style={styles.gridHeaderRow}>
          <Text style={[styles.sectionTitle, dark && styles.textDark]}>
            Ngày gia hạn (1 – 31)
          </Text>
          <Pressable
            onPress={() => openAddRecurringForDay(selectedDay31)}
            style={styles.addMiniBtn}
          >
            <Text style={styles.addMiniBtnText}>+ Ngày {selectedDay31}</Text>
          </Pressable>
        </View>

        <View style={styles.grid31}>
          {DAYS_31.map((day) => {
            const dayItems = byDay31[day] ?? [];
            const isSelected = selectedDay31 === day;
            const isToday = todayDay === day;
            const dayTotal = dayItems.reduce((sum, i) => sum + i.amount, 0);

            return (
              <View key={day} style={styles.dayCellWrap}>
                <Pressable
                  onPress={() => handleDay31Press(day)}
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
            Ngày {selectedDay31} hằng tháng
          </Text>
          <Pressable
            onPress={() => openAddRecurringForDay(selectedDay31)}
            style={[styles.btn, styles.btnPrimary]}
          >
            <Text style={styles.btnPrimaryText}>+ Thêm</Text>
          </Pressable>
        </View>

        {selectedDay31Items.length === 0 ? (
          <Text style={[styles.emptyCopy, dark && styles.subDark]}>
            Chưa có khoản định kỳ vào ngày {selectedDay31}.
          </Text>
        ) : (
          selectedDay31Items.map((item) => {
            const isPaid = item.paidMonths.includes(monthKeyNow);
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
                  <Text style={styles.expenseAmount}>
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
                      onPress={() => openEditRecurring(item)}
                      style={[styles.smallChip, dark && styles.btnDark]}
                    >
                      <Text style={[styles.smallChipText, dark && styles.textDark]}>
                        Sửa
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteRecurring(item)}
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

      {sortedRecurringItems.length > 0 && (
        <View style={[styles.card, dark && styles.cardDark]}>
          <Text style={[styles.sectionTitle, dark && styles.textDark]}>
            Tất cả khoản định kỳ
          </Text>
          {sortedRecurringItems.map((item) => {
            const isPaid = item.paidMonths.includes(monthKeyNow);
            return (
              <Pressable
                key={item.id}
                onPress={() => setSelectedDay31(item.dayOfMonth)}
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
                <Text style={styles.expenseAmount}>
                  {formatFullVnd(item.amount)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={closeModal}>
      <StatusBar style={dark ? 'light' : 'dark'} hidden={false} />
      <View style={[styles.root, dark && styles.rootDark]}>
        {renderTopHeader()}

        <View style={styles.bodyFlex}>
          {activeTab === 'input' && renderInputTab()}
          {activeTab === 'calendar' && renderCalendarTab()}
          {activeTab === 'report' && renderReportTab()}
          {activeTab === 'recurring' && renderRecurringTab()}
        </View>

        {/* Thanh 4 tab nổi bo tròn có bong bóng kéo trượt qua lại */}
        <ExpenseBottomBar
          activeTab={activeTab}
          dark={dark}
          bottomInset={insets.bottom}
          onChangeTab={setActiveTab}
        />

        {/* Overlay Thêm / Sửa khoản định kỳ (không dùng Modal lồng nhau trên iOS) */}
        {recurringEditor && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.dialogOverlay}
          >
            <View style={[styles.dialogCard, dark && styles.cardDark]}>
              <View style={styles.gridHeaderRow}>
                <Text style={[styles.dialogTitle, dark && styles.textDark]}>
                  {recurringEditor.id
                    ? 'Sửa khoản định kỳ'
                    : `Thêm định kỳ · Ngày ${recurringEditor.dayOfMonth}`}
                </Text>
                <Pressable onPress={() => setRecurringEditor(null)}>
                  <Text style={[styles.btnText, dark && styles.subDark]}>✕</Text>
                </Pressable>
              </View>

              <ScrollView
                style={styles.dialogScroll}
                contentContainerStyle={styles.dialogScrollContent}
                keyboardShouldPersistTaps="handled"
              >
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
                          const active = recurringEditor.presetId === preset.id;
                          return (
                            <Pressable
                              key={preset.id}
                              onPress={() => handleSelectRecurringPreset(preset.id)}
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
                  value={recurringEditor.name}
                  onChangeText={(name) =>
                    setRecurringEditor((prev) => (prev ? { ...prev, name } : null))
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
                  value={recurringEditor.amountText}
                  onChangeText={(amountText) =>
                    setRecurringEditor((prev) => (prev ? { ...prev, amountText } : null))
                  }
                  placeholder="Ví dụ: 100000"
                  placeholderTextColor="#94a3b8"
                />

                <View style={styles.presetGrid}>
                  {AMOUNT_CHIPS.map((chip) => (
                    <Pressable
                      key={chip.label}
                      onPress={() =>
                        setRecurringEditor((prev) =>
                          prev ? { ...prev, amountText: String(chip.value) } : null,
                        )
                      }
                      style={[
                        styles.smallChip,
                        dark && styles.btnDark,
                        Number(recurringEditor.amountText) === chip.value &&
                          styles.btnPrimary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallChipText,
                          dark && styles.textDark,
                          Number(recurringEditor.amountText) === chip.value &&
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
                      setRecurringEditor((prev) =>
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
                    Ngày {recurringEditor.dayOfMonth}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setRecurringEditor((prev) =>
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
                  onPress={() => setRecurringEditor(null)}
                  style={[styles.btn, dark && styles.btnDark]}
                >
                  <Text style={[styles.btnText, dark && styles.textDark]}>Hủy</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveRecurring()}
                  style={[styles.btn, styles.btnPrimary]}
                >
                  <Text style={styles.btnPrimaryText}>Lưu</Text>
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
  bodyFlex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 8,
  },
  headerDark: {
    backgroundColor: '#111827',
    borderBottomColor: '#1e293b',
  },
  headerLeft: { width: 58 },
  brandMini: { fontSize: 13, fontWeight: '800', color: '#64748b' },
  headerCenterTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'flex-end',
  },
  segmentPill: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 22,
    padding: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  segmentPillDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  segmentBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 18,
  },
  segmentBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  segmentBtnActiveDark: {
    backgroundColor: '#0f172a',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  segmentTextActive: {
    color: '#f97316',
    fontWeight: '800',
  },
  closeBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  circleBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  content: { padding: 14, gap: 12 },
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
  // --- Input tab ---
  formCard: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e2e8f0',
    gap: 10,
  },
  formRowDark: {
    borderBottomColor: '#1e293b',
  },
  formRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 10,
  },
  formRowLabel: {
    width: 68,
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  dateStepperWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  arrowHit: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  arrowText: {
    fontSize: 22,
    fontWeight: '600',
    color: '#475569',
  },
  creamPill: {
    flex: 1,
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  creamPillDark: {
    backgroundColor: '#1e293b',
  },
  creamPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  inlineInput: {
    flex: 1,
    fontSize: 15,
    color: '#0f172a',
    paddingVertical: 4,
  },
  amountBox: {
    flex: 1,
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  amountInput: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  currencyUnit: {
    fontSize: 16,
    fontWeight: '800',
    color: '#334155',
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 10,
  },
  catGrid3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  catCellWrap: {
    width: '33.333%',
    padding: 4,
  },
  catCell: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  catCellSelected: {
    borderColor: '#f97316',
    borderWidth: 2,
    backgroundColor: '#fff7ed',
  },
  catCellLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  catCellLabelSelected: {
    color: '#c2410c',
    fontWeight: '800',
  },
  submitPillBtn: {
    backgroundColor: '#f97316',
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    shadowColor: '#f97316',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  submitPillBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  // --- Calendar & Report shared period bar ---
  periodBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  creamPeriodBar: {
    flex: 1,
    backgroundColor: '#fef3c7',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  creamPeriodText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1e293b',
  },
  calendarCard: {
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  weekdayRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 6,
  },
  weekdayRowDark: {
    backgroundColor: '#1e293b',
  },
  weekdayCell: {
    width: '14.285%',
    alignItems: 'center',
  },
  weekdayText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  satText: { color: '#0284c7' },
  sunText: { color: '#dc2626' },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayCell: {
    width: '14.285%',
    minHeight: 50,
    padding: 4,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#e2e8f0',
    justifyContent: 'space-between',
  },
  calDayCellDark: {
    borderColor: '#1e293b',
  },
  calDayToday: {
    backgroundColor: '#fffbeb',
  },
  calDayTodayDark: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  calDaySelected: {
    backgroundColor: '#fde68a',
  },
  calDayNum: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1e293b',
  },
  calDayMuted: {
    color: '#cbd5e1',
  },
  calCellAmounts: {
    gap: 1,
  },
  calIncMini: {
    fontSize: 9,
    fontWeight: '800',
    color: '#16a34a',
  },
  calExpMini: {
    fontSize: 9,
    fontWeight: '800',
    color: '#dc2626',
  },
  calSummaryRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  calSummaryCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 3,
    gap: 3,
  },
  calSummaryLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748b',
  },
  incomeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#16a34a',
  },
  expenseText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#dc2626',
  },
  totalNetText: {
    fontSize: 13,
    fontWeight: '800',
  },
  dayGroupDate: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  dayGroupNet: {
    fontSize: 13,
    fontWeight: '800',
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  entryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recurringTag: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recurringTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#c2410c',
  },
  ledgerAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  // --- Report tab ---
  reportCardsGrid: {
    gap: 8,
  },
  reportTopTwo: {
    flexDirection: 'row',
    gap: 8,
  },
  reportStatBox: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  reportStatBoxFull: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  reportStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  reportStatAmountExpense: {
    fontSize: 15,
    fontWeight: '800',
    color: '#dc2626',
    width: '100%',
  },
  reportStatAmountIncome: {
    fontSize: 15,
    fontWeight: '800',
    color: '#16a34a',
    width: '100%',
  },
  reportNetValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '900',
  },
  underlineTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  underlineTabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  underlineTabActive: {
    borderBottomColor: '#f97316',
  },
  underlineTabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#94a3b8',
  },
  underlineTabTextActive: {
    color: '#f97316',
    fontWeight: '800',
  },
  stackedBar: {
    height: 14,
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
  },
  stackedBarDark: {
    backgroundColor: '#1e293b',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
  // --- Recurring 31-day tab ---
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  summaryCount: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  totalAmount: { fontSize: 24, fontWeight: '900', color: '#0f172a' },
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
    minHeight: 56,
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
    height: 20,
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
  paidChipText: { color: '#ffffff' },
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
