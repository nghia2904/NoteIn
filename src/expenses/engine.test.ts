import { expensePresets } from './catalog';
import {
  addManualTransaction,
  deleteManualTransaction,
  deleteMonthlyExpense,
  emptyMonthlyExpensesState,
  formatCompactVnd,
  getAnnualLedgerReport,
  getExpensesByDay,
  getMonthlyLedgerReport,
  getNextExpenseReminder,
  getPaidSummaryForMonth,
  getTotalMonthlyAmount,
  parseExpenseAmount,
  toggleExpensePaidForMonth,
  upsertMonthlyExpense,
} from './engine';

describe('monthly expenses & ledger engine', () => {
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

  it('adds, groups by day (1..31), toggles paid status, edits, and deletes recurring expenses', () => {
    const now = new Date('2026-11-10T08:00:00.000Z');
    let state = emptyMonthlyExpensesState();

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

    const rentId = byDay[5][0].id;
    state = toggleExpensePaidForMonth(state, rentId, '2026-11', now);
    expect(getPaidSummaryForMonth(state.items, '2026-11')).toEqual({
      paidAmount: 3_500_000,
      remainingAmount: 179_000,
      paidCount: 1,
      totalCount: 3,
    });

    const reminder = getNextExpenseReminder(state, now);
    expect(reminder?.item.dayOfMonth).toBe(19);
    expect(reminder?.reminderDate.getDate()).toBe(18);

    state = deleteMonthlyExpense(state, byDay[19][1].id, now);
    expect(state.items).toHaveLength(2);
  });

  it('automatically deducts recurring monthly expenses in both Calendar/Monthly Report and Annual Report', () => {
    const now = new Date('2026-11-19T08:00:00.000Z');
    let state = emptyMonthlyExpensesState();

    // Định kỳ: Gói Data 100k (ngày 19) + Tiền nhà 3.000k (ngày 5) => 3.100.000 đ / tháng
    state = upsertMonthlyExpense(
      state,
      { presetId: 'mobile_data', name: 'Gói Data 4G', amount: 100_000, dayOfMonth: 19 },
      now,
    );
    state = upsertMonthlyExpense(
      state,
      { presetId: 'rent', name: 'Tiền nhà', amount: 3_000_000, dayOfMonth: 5 },
      now,
    );

    // Nhập tay tháng 11/2026: Lương +10.000.000, Ăn uống -200.000
    state = addManualTransaction(
      state,
      { type: 'income', categoryId: 'salary', amount: 10_000_000, date: '2026-11-01', note: 'Lương T11' },
      now,
    );
    state = addManualTransaction(
      state,
      { type: 'expense', categoryId: 'food', amount: 200_000, date: '2026-11-19', note: 'Cơm trưa' },
      now,
    );

    // Báo cáo tháng 11/2026 (monthIndex = 10)
    const novReport = getMonthlyLedgerReport(state, 2026, 10);
    expect(novReport.totalIncome).toBe(10_000_000);
    expect(novReport.manualExpense).toBe(200_000);
    expect(novReport.recurringExpense).toBe(3_100_000);
    expect(novReport.totalExpense).toBe(3_300_000);
    expect(novReport.netBalance).toBe(6_700_000);
    expect(novReport.expenseCategories[0]).toMatchObject({
      categoryId: 'recurring',
      amount: 3_100_000,
    });
    // Cả Cơm trưa lẫn Gói Data đều xuất hiện trên ngày 2026-11-19
    expect(novReport.entries.filter((e) => e.date === '2026-11-19')).toHaveLength(2);

    // Báo cáo cả năm 2026: định kỳ 3.100.000 × 12 = 37.200.000 + 200.000 ăn uống = 37.400.000
    const yearReport = getAnnualLedgerReport(state, 2026);
    expect(yearReport.recurringExpense).toBe(37_200_000);
    expect(yearReport.totalExpense).toBe(37_400_000);
    expect(yearReport.netBalance).toBe(10_000_000 - 37_400_000);

    // Xóa giao dịch tay
    const foodTx = state.transactions.find((t) => t.categoryId === 'food')!;
    state = deleteManualTransaction(state, foodTx.id, now);
    expect(getMonthlyLedgerReport(state, 2026, 10).totalExpense).toBe(3_100_000);
  });

  it('clamps day 31 safely on shorter months (e.g. Feb)', () => {
    const now = new Date(2026, 1, 10, 8, 0, 0);
    const state = upsertMonthlyExpense(
      emptyMonthlyExpensesState(),
      { presetId: 'electricity', name: 'Tiền điện', amount: 450_000, dayOfMonth: 31 },
      now,
    );
    const reminder = getNextExpenseReminder(state, now);
    expect(reminder?.dueDate.getDate()).toBe(28);
    expect(reminder?.reminderDate.getDate()).toBe(27);
  });
});
