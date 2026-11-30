import { expensePresets } from './catalog';
import {
  deleteMonthlyExpense,
  emptyMonthlyExpensesState,
  formatCompactVnd,
  getExpensesByDay,
  getNextExpenseReminder,
  getPaidSummaryForMonth,
  getTotalMonthlyAmount,
  parseExpenseAmount,
  toggleExpensePaidForMonth,
  upsertMonthlyExpense,
} from './engine';

describe('monthly expenses engine', () => {
  it('provides popular paid utility app logos (YouTube, CapCut, Gemini, ChatGPT, Claude) and housing/utilities', () => {
    const ids = expensePresets.map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'youtube',
        'capcut',
        'gemini',
        'chatgpt',
        'claude',
        'mobile_data',
        'rent',
        'electricity',
        'water',
      ]),
    );
  });

  it('parses and formats VND amounts cleanly', () => {
    expect(parseExpenseAmount('100000')).toBe(100_000);
    expect(parseExpenseAmount('100.000')).toBe(100_000);
    expect(parseExpenseAmount('100k')).toBe(100_000);
    expect(parseExpenseAmount('0')).toBeNull();
    expect(formatCompactVnd(100_000)).toBe('100k');
    expect(formatCompactVnd(3_500_000)).toBe('3,5tr');
  });

  it('adds, groups by day (1..31), toggles paid status, edits, and deletes expenses', () => {
    const now = new Date('2026-11-10T08:00:00.000Z');
    let state = emptyMonthlyExpensesState();

    // Ví dụ người dùng: thêm gói Data 100k vào ngày 19 hằng tháng
    state = upsertMonthlyExpense(
      state,
      {
        presetId: 'mobile_data',
        name: 'Gói Data 4G',
        amount: 100_000,
        dayOfMonth: 19,
      },
      now,
    );
    state = upsertMonthlyExpense(
      state,
      {
        presetId: 'youtube',
        name: 'YouTube Premium',
        amount: 79_000,
        dayOfMonth: 19,
      },
      now,
    );
    state = upsertMonthlyExpense(
      state,
      {
        presetId: 'rent',
        name: 'Tiền nhà',
        amount: 3_500_000,
        dayOfMonth: 5,
      },
      now,
    );

    expect(getTotalMonthlyAmount(state.items)).toBe(3_679_000);
    const byDay = getExpensesByDay(state.items);
    expect(byDay[19]).toHaveLength(2);
    expect(byDay[5]).toHaveLength(1);

    // Đánh dấu đã đóng Tiền nhà tháng 2026-11
    const rentId = byDay[5][0].id;
    state = toggleExpensePaidForMonth(state, rentId, '2026-11', now);
    expect(getPaidSummaryForMonth(state.items, '2026-11')).toEqual({
      paidAmount: 3_500_000,
      remainingAmount: 179_000,
      paidCount: 1,
      totalCount: 3,
    });

    // Nhắc khoản sắp đến hạn gần nhất (ngày 19 -> nhắc ngày 18/11)
    const reminder = getNextExpenseReminder(state, now);
    expect(reminder?.item.dayOfMonth).toBe(19);
    expect(reminder?.reminderDate.getDate()).toBe(18);

    // Xóa khoản YouTube
    state = deleteMonthlyExpense(state, byDay[19][1].id, now);
    expect(state.items).toHaveLength(2);
  });

  it('clamps day 31 safely on shorter months (e.g. Feb / Nov)', () => {
    const now = new Date(2026, 1, 10, 8, 0, 0); // 10 Feb 2026 (28 days)
    const state = upsertMonthlyExpense(
      emptyMonthlyExpensesState(),
      {
        presetId: 'electricity',
        name: 'Tiền điện',
        amount: 450_000,
        dayOfMonth: 31,
      },
      now,
    );
    const reminder = getNextExpenseReminder(state, now);
    expect(reminder?.dueDate.getDate()).toBe(28);
    expect(reminder?.reminderDate.getDate()).toBe(27);
  });
});
