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

export interface MonthlyExpensesState {
  items: MonthlyExpenseItem[];
  updatedAt: string;
}

export interface UpcomingExpenseReminder {
  item: MonthlyExpenseItem;
  dueDate: Date;
  reminderDate: Date;
}
