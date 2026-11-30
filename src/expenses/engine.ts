import { addDays, format, getDaysInMonth } from 'date-fns';
import type {
  ExpensePresetId,
  MonthlyExpenseItem,
  MonthlyExpensesState,
  UpcomingExpenseReminder,
} from './types';

export function emptyMonthlyExpensesState(): MonthlyExpensesState {
  return {
    items: [],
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
  // Hỗ trợ nhập nhanh kiểu "100k" hoặc "3.5tr" hoặc số nguyên VNĐ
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

function resolveDueDateInMonth(year: number, monthIndex: number, dayOfMonth: number): Date {
  const probe = new Date(year, monthIndex, 1);
  const clampedDay = Math.min(dayOfMonth, getDaysInMonth(probe));
  return new Date(year, monthIndex, clampedDay, 9, 0, 0, 0);
}

/**
 * Tìm khoản chi sắp đến hạn tiếp theo (chưa đánh dấu đã đóng trong tháng đó) để đặt thông báo nhắc trước 1 ngày.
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
    // Kiểm tra tháng hiện tại và tháng kế tiếp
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
