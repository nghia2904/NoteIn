export type ExpenseCategoryId =
  | 'ai_tech'
  | 'media_app'
  | 'telecom'
  | 'housing_utility';

export type ExpensePresetId =
  // AI & Công việc
  | 'chatgpt'
  | 'gemini'
  | 'claude'
  | 'cursor'
  | 'canva'
  | 'notion'
  | 'microsoft365'
  // Giải trí & Tiện ích
  | 'youtube'
  | 'capcut'
  | 'netflix'
  | 'spotify'
  | 'icloud'
  | 'google_one'
  // Viễn thông
  | 'mobile_data'
  | 'wifi'
  // Nhà cửa & Điện nước
  | 'rent'
  | 'electricity'
  | 'water'
  | 'building_fee'
  | 'other';

export interface ExpensePresetDefinition {
  id: ExpensePresetId;
  category: ExpenseCategoryId;
  name: string;
  shortName: string;
  accentColor: string;
  suggestedAmount?: number;
}

export interface MonthlyExpenseItem {
  id: string;
  presetId: ExpensePresetId;
  name: string;
  /** Số tiền VNĐ (VD: 100000 cho 100k) */
  amount: number;
  /** Ngày gia hạn / thanh toán hằng tháng (1..31) */
  dayOfMonth: number;
  /** Danh sách tháng đã đánh dấu thanh toán theo định dạng yyyy-MM */
  paidMonths: string[];
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'expense' | 'income';

export type ManualCategoryId =
  // Chi tiêu (khớp lưới danh mục tham chiếu)
  | 'food'
  | 'clothes'
  | 'myself'
  | 'medical'
  | 'education'
  | 'transportation'
  | 'contact_fee'
  | 'workout'
  | 'gift'
  | 'entertainment'
  | 'pet'
  | 'party'
  | 'house'
  | 'recurring'
  // Thu nhập
  | 'salary'
  | 'bonus'
  | 'business'
  | 'investment'
  | 'allowance'
  | 'income_other';

export interface ManualCategoryDefinition {
  id: ManualCategoryId;
  type: TransactionType;
  name: string;
  color: string;
  glyph: string;
}

export interface ExpenseTransaction {
  id: string;
  type: TransactionType;
  categoryId: ManualCategoryId;
  amount: number;
  /** yyyy-MM-dd */
  date: string;
  note: string;
  createdAt: string;
}

export interface MonthlyExpensesState {
  items: MonthlyExpenseItem[];
  transactions: ExpenseTransaction[];
  updatedAt: string;
}

export interface UpcomingExpenseReminder {
  item: MonthlyExpenseItem;
  dueDate: Date;
  reminderDate: Date;
}

/**
 * Giao dịch tổng hợp trong tháng/năm (bao gồm cả ghi chép tay lẫn chi phí định kỳ tự động trừ).
 */
export interface LedgerEntry {
  id: string;
  type: TransactionType;
  categoryId: ManualCategoryId;
  categoryName: string;
  categoryColor: string;
  title: string;
  amount: number;
  date: string; // yyyy-MM-dd
  isRecurring: boolean;
  presetId?: ExpensePresetId;
  recurringItemId?: string;
  transactionId?: string;
}

export interface CategoryBreakdownItem {
  categoryId: ManualCategoryId;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface PeriodReportSummary {
  totalIncome: number;
  totalExpense: number;
  recurringExpense: number;
  manualExpense: number;
  netBalance: number;
  expenseCategories: CategoryBreakdownItem[];
  incomeCategories: CategoryBreakdownItem[];
  entries: LedgerEntry[];
}
