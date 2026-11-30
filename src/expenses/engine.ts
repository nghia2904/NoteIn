import { addDays, format, getDaysInMonth } from 'date-fns';
import { getManualCategory, recurringCategoryMeta } from './catalog';
import type {
  CategoryBreakdownItem,
  ExpensePresetId,
  ExpenseTransaction,
  LedgerEntry,
  ManualCategoryId,
  MonthlyExpenseItem,
  MonthlyExpensesState,
  PeriodReportSummary,
  TransactionType,
  UpcomingExpenseReminder,
} from './types';

export function emptyMonthlyExpensesState(): MonthlyExpensesState {
  return {
    items: [],
    transactions: [],
    updatedAt: new Date(0).toISOString(),
  };
}

export function currentMonthKey(date = new Date()): string {
  return format(date, 'yyyy-MM');
}

export function formatCompactVnd(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  if (abs >= 1_000_000) {
    const tr = Math.round((abs / 1_000_000) * 10) / 10;
    return `${tr.toLocaleString('vi-VN')}tr`;
  }
  if (abs >= 1_000) {
    const k = Math.round(abs / 1_000);
    return `${k}k`;
  }
  return `${abs}đ`;
}

export function formatFullVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export function parseExpenseAmount(text: string): number | null {
  const cleaned = text.replace(/[\s.,_đ₫]/gi, '').trim();
  if (!cleaned) return null;
  const kMatch = /^(\d+)k$/i.exec(cleaned);
  if (kMatch) {
    const val = Number(kMatch[1]) * 1_000;
    return Number.isSafeInteger(val) && val > 0 ? val : null;
  }
  if (!/^\d+$/.test(cleaned)) return null;
  const val = Number(cleaned);
  return Number.isSafeInteger(val) && val > 0 ? val : null;
}

export function getTotalMonthlyAmount(items: readonly MonthlyExpenseItem[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

export function getPaidSummaryForMonth(
  items: readonly MonthlyExpenseItem[],
  monthKey = currentMonthKey(),
): { paidAmount: number; remainingAmount: number; paidCount: number; totalCount: number } {
  let paidAmount = 0;
  let paidCount = 0;
  for (const item of items) {
    if (item.paidMonths.includes(monthKey)) {
      paidAmount += item.amount;
      paidCount += 1;
    }
  }
  const total = getTotalMonthlyAmount(items);
  return {
    paidAmount,
    remainingAmount: Math.max(0, total - paidAmount),
    paidCount,
    totalCount: items.length,
  };
}

export function getExpensesByDay(
  items: readonly MonthlyExpenseItem[],
): Record<number, MonthlyExpenseItem[]> {
  const map: Record<number, MonthlyExpenseItem[]> = {};
  for (const item of items) {
    const day = Math.min(31, Math.max(1, item.dayOfMonth));
    if (!map[day]) map[day] = [];
    map[day].push(item);
  }
  return map;
}

export interface UpsertExpenseInput {
  id?: string;
  presetId: ExpensePresetId;
  name: string;
  amount: number;
  dayOfMonth: number;
  note?: string;
}

export function upsertMonthlyExpense(
  state: MonthlyExpensesState,
  input: UpsertExpenseInput,
  now = new Date(),
): MonthlyExpensesState {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Vui lòng nhập tên khoản chi.');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('Số tiền phải lớn hơn 0.');
  }
  if (
    !Number.isInteger(input.dayOfMonth) ||
    input.dayOfMonth < 1 ||
    input.dayOfMonth > 31
  ) {
    throw new Error('Ngày gia hạn phải nằm từ ngày 1 đến ngày 31.');
  }

  const nowIso = now.toISOString();
  const existing = input.id ? state.items.find((i) => i.id === input.id) : undefined;

  if (existing) {
    const updated: MonthlyExpenseItem = {
      ...existing,
      presetId: input.presetId,
      name: trimmedName,
      amount: input.amount,
      dayOfMonth: input.dayOfMonth,
      note: input.note?.trim() || undefined,
      updatedAt: nowIso,
    };
    return {
      ...state,
      items: state.items.map((item) => (item.id === existing.id ? updated : item)),
      updatedAt: nowIso,
    };
  }

  const created: MonthlyExpenseItem = {
    id: `exp-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    presetId: input.presetId,
    name: trimmedName,
    amount: input.amount,
    dayOfMonth: input.dayOfMonth,
    paidMonths: [],
    note: input.note?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ...state,
    items: [...state.items, created].sort(
      (a, b) => a.dayOfMonth - b.dayOfMonth || a.createdAt.localeCompare(b.createdAt),
    ),
    updatedAt: nowIso,
  };
}

export function deleteMonthlyExpense(
  state: MonthlyExpensesState,
  expenseId: string,
  now = new Date(),
): MonthlyExpensesState {
  return {
    ...state,
    items: state.items.filter((item) => item.id !== expenseId),
    updatedAt: now.toISOString(),
  };
}

export function toggleExpensePaidForMonth(
  state: MonthlyExpensesState,
  expenseId: string,
  monthKey = currentMonthKey(),
  now = new Date(),
): MonthlyExpensesState {
  const nowIso = now.toISOString();
  return {
    ...state,
    items: state.items.map((item) => {
      if (item.id !== expenseId) return item;
      const alreadyPaid = item.paidMonths.includes(monthKey);
      const nextPaidMonths = alreadyPaid
        ? item.paidMonths.filter((m) => m !== monthKey)
        : [...item.paidMonths, monthKey].slice(-24);
      return {
        ...item,
        paidMonths: nextPaidMonths,
        updatedAt: nowIso,
      };
    }),
    updatedAt: nowIso,
  };
}

export interface AddTransactionInput {
  type: TransactionType;
  categoryId: ManualCategoryId;
  amount: number;
  date: string; // yyyy-MM-dd
  note?: string;
}

export function addManualTransaction(
  state: MonthlyExpensesState,
  input: AddTransactionInput,
  now = new Date(),
): MonthlyExpensesState {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('Số tiền phải lớn hơn 0.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw new Error('Ngày giao dịch không hợp lệ.');
  }
  const nowIso = now.toISOString();
  const tx: ExpenseTransaction = {
    id: `tx-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    type: input.type,
    categoryId: input.categoryId,
    amount: input.amount,
    date: input.date,
    note: input.note?.trim() ?? '',
    createdAt: nowIso,
  };
  return {
    ...state,
    transactions: [tx, ...(state.transactions ?? [])],
    updatedAt: nowIso,
  };
}

export function deleteManualTransaction(
  state: MonthlyExpensesState,
  transactionId: string,
  now = new Date(),
): MonthlyExpensesState {
  return {
    ...state,
    transactions: (state.transactions ?? []).filter((tx) => tx.id !== transactionId),
    updatedAt: now.toISOString(),
  };
}

function buildRecurringEntriesForMonth(
  items: readonly MonthlyExpenseItem[],
  year: number,
  monthIndex: number, // 0..11
): LedgerEntry[] {
  const daysInMonth = getDaysInMonth(new Date(year, monthIndex, 1));
  const mm = String(monthIndex + 1).padStart(2, '0');
  return items.map((item) => {
    const clampedDay = Math.min(item.dayOfMonth, daysInMonth);
    const dd = String(clampedDay).padStart(2, '0');
    return {
      id: `rec-${year}-${mm}-${item.id}`,
      type: 'expense',
      categoryId: 'recurring',
      categoryName: recurringCategoryMeta.name,
      categoryColor: recurringCategoryMeta.color,
      title: item.name,
      amount: item.amount,
      date: `${year}-${mm}-${dd}`,
      isRecurring: true,
      presetId: item.presetId,
      recurringItemId: item.id,
    };
  });
}

function buildManualEntries(transactions: readonly ExpenseTransaction[]): LedgerEntry[] {
  return transactions.map((tx) => {
    const cat = getManualCategory(tx.categoryId);
    return {
      id: tx.id,
      type: tx.type,
      categoryId: tx.categoryId,
      categoryName: cat.name,
      categoryColor: cat.color,
      title: tx.note || cat.name,
      amount: tx.amount,
      date: tx.date,
      isRecurring: false,
      transactionId: tx.id,
    };
  });
}

function summarizeLedgerEntries(entries: readonly LedgerEntry[]): PeriodReportSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  let recurringExpense = 0;
  let manualExpense = 0;

  const expMap = new Map<ManualCategoryId, { amount: number; count: number }>();
  const incMap = new Map<ManualCategoryId, { amount: number; count: number }>();

  for (const entry of entries) {
    if (entry.type === 'income') {
      totalIncome += entry.amount;
      const cur = incMap.get(entry.categoryId) ?? { amount: 0, count: 0 };
      incMap.set(entry.categoryId, {
        amount: cur.amount + entry.amount,
        count: cur.count + 1,
      });
    } else {
      totalExpense += entry.amount;
      if (entry.isRecurring) {
        recurringExpense += entry.amount;
      } else {
        manualExpense += entry.amount;
      }
      const cur = expMap.get(entry.categoryId) ?? { amount: 0, count: 0 };
      expMap.set(entry.categoryId, {
        amount: cur.amount + entry.amount,
        count: cur.count + 1,
      });
    }
  }

  const toList = (
    map: Map<ManualCategoryId, { amount: number; count: number }>,
    total: number,
  ): CategoryBreakdownItem[] =>
    [...map.entries()]
      .map(([categoryId, data]) => {
        const cat = getManualCategory(categoryId);
        return {
          categoryId,
          name: cat.name,
          color: cat.color,
          amount: data.amount,
          percentage: total > 0 ? Math.round((data.amount / total) * 1000) / 10 : 0,
          count: data.count,
        };
      })
      .sort((a, b) => b.amount - a.amount);

  const sortedEntries = [...entries].sort((a, b) => b.date.localeCompare(a.date));

  return {
    totalIncome,
    totalExpense,
    recurringExpense,
    manualExpense,
    netBalance: totalIncome - totalExpense,
    expenseCategories: toList(expMap, totalExpense),
    incomeCategories: toList(incMap, totalIncome),
    entries: sortedEntries,
  };
}

/**
 * Báo cáo & lịch tháng: TỰ ĐỘNG gộp và trừ luôn toàn bộ Chi phí định kỳ rơi vào tháng đó.
 */
export function getMonthlyLedgerReport(
  state: MonthlyExpensesState,
  year: number,
  monthIndex: number, // 0..11
): PeriodReportSummary {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const manual = buildManualEntries(
    (state.transactions ?? []).filter((tx) => tx.date.startsWith(prefix)),
  );
  const recurring = buildRecurringEntriesForMonth(state.items, year, monthIndex);
  return summarizeLedgerEntries([...manual, ...recurring]);
}

/**
 * Báo cáo cả năm: TỰ ĐỘNG gộp và trừ luôn toàn bộ Chi phí định kỳ của cả 12 tháng trong năm đó.
 */
export function getAnnualLedgerReport(
  state: MonthlyExpensesState,
  year: number,
): PeriodReportSummary {
  const prefix = `${year}-`;
  const manual = buildManualEntries(
    (state.transactions ?? []).filter((tx) => tx.date.startsWith(prefix)),
  );
  const recurringAllYear: LedgerEntry[] = [];
  for (let m = 0; m < 12; m += 1) {
    recurringAllYear.push(...buildRecurringEntriesForMonth(state.items, year, m));
  }
  return summarizeLedgerEntries([...manual, ...recurringAllYear]);
}

function resolveDueDateInMonth(year: number, monthIndex: number, dayOfMonth: number): Date {
  const probe = new Date(year, monthIndex, 1);
  const clampedDay = Math.min(dayOfMonth, getDaysInMonth(probe));
  return new Date(year, monthIndex, clampedDay, 9, 0, 0, 0);
}

/**
 * Tìm khoản chi định kỳ sắp đến hạn tiếp theo (chưa đánh dấu đã đóng trong tháng đó) để đặt thông báo nhắc trước 1 ngày.
 */
export function getNextExpenseReminder(
  state: MonthlyExpensesState,
  now = new Date(),
): UpcomingExpenseReminder | null {
  if (state.items.length === 0) return null;

  const year = now.getFullYear();
  const month = now.getMonth();
  let best: UpcomingExpenseReminder | null = null;

  for (const item of state.items) {
    for (let offset = 0; offset <= 1; offset += 1) {
      const targetYear = month + offset >= 12 ? year + 1 : year;
      const targetMonth = (month + offset) % 12;
      const dueDate = resolveDueDateInMonth(targetYear, targetMonth, item.dayOfMonth);
      const mKey = format(dueDate, 'yyyy-MM');
      if (item.paidMonths.includes(mKey)) continue;

      const reminderDate = addDays(dueDate, -1);
      reminderDate.setHours(9, 0, 0, 0);
      const effectiveTrigger =
        reminderDate.getTime() > now.getTime()
          ? reminderDate
          : dueDate.getTime() > now.getTime()
            ? dueDate
            : null;

      if (!effectiveTrigger) continue;

      if (!best || effectiveTrigger.getTime() < best.reminderDate.getTime()) {
        best = { item, dueDate, reminderDate: effectiveTrigger };
      }
      break;
    }
  }

  return best;
}
