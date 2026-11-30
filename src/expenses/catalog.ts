import type {
  ExpenseCategoryId,
  ExpensePresetDefinition,
  ExpensePresetId,
  ManualCategoryDefinition,
  ManualCategoryId,
} from './types';

export const EXPENSE_CATEGORY_TITLES: Record<ExpenseCategoryId, string> = {
  ai_tech: 'AI & Công việc',
  media_app: 'Giải trí & Ứng dụng',
  telecom: 'Viễn thông & Data',
  housing_utility: 'Nhà cửa & Điện nước',
};

export const EXPENSE_CATEGORY_ORDER: ExpenseCategoryId[] = [
  'ai_tech',
  'media_app',
  'telecom',
  'housing_utility',
];

export const expensePresets: ExpensePresetDefinition[] = [
  // AI & Công việc
  {
    id: 'chatgpt',
    category: 'ai_tech',
    name: 'ChatGPT Plus',
    shortName: 'ChatGPT',
    accentColor: '#10A37F',
    suggestedAmount: 500_000,
  },
  {
    id: 'gemini',
    category: 'ai_tech',
    name: 'Gemini Advanced',
    shortName: 'Gemini',
    accentColor: '#4F46E5',
    suggestedAmount: 489_000,
  },
  {
    id: 'claude',
    category: 'ai_tech',
    name: 'Claude Pro',
    shortName: 'Claude',
    accentColor: '#D97757',
    suggestedAmount: 500_000,
  },
  {
    id: 'cursor',
    category: 'ai_tech',
    name: 'Cursor Pro',
    shortName: 'Cursor',
    accentColor: '#0F172A',
    suggestedAmount: 500_000,
  },
  {
    id: 'canva',
    category: 'ai_tech',
    name: 'Canva Pro',
    shortName: 'Canva',
    accentColor: '#00C4CC',
    suggestedAmount: 150_000,
  },
  {
    id: 'notion',
    category: 'ai_tech',
    name: 'Notion Plus',
    shortName: 'Notion',
    accentColor: '#111827',
    suggestedAmount: 250_000,
  },
  {
    id: 'microsoft365',
    category: 'ai_tech',
    name: 'Microsoft 365',
    shortName: 'MS 365',
    accentColor: '#00A4EF',
    suggestedAmount: 170_000,
  },

  // Giải trí & Ứng dụng
  {
    id: 'youtube',
    category: 'media_app',
    name: 'YouTube Premium',
    shortName: 'YouTube',
    accentColor: '#FF0000',
    suggestedAmount: 79_000,
  },
  {
    id: 'capcut',
    category: 'media_app',
    name: 'CapCut Pro',
    shortName: 'CapCut',
    accentColor: '#111111',
    suggestedAmount: 199_000,
  },
  {
    id: 'netflix',
    category: 'media_app',
    name: 'Netflix',
    shortName: 'Netflix',
    accentColor: '#E50914',
    suggestedAmount: 108_000,
  },
  {
    id: 'spotify',
    category: 'media_app',
    name: 'Spotify Premium',
    shortName: 'Spotify',
    accentColor: '#1DB954',
    suggestedAmount: 59_000,
  },
  {
    id: 'icloud',
    category: 'media_app',
    name: 'iCloud+',
    shortName: 'iCloud+',
    accentColor: '#0EA5E9',
    suggestedAmount: 79_000,
  },
  {
    id: 'google_one',
    category: 'media_app',
    name: 'Google One',
    shortName: 'Google One',
    accentColor: '#2563EB',
    suggestedAmount: 69_000,
  },

  // Viễn thông & Data
  {
    id: 'mobile_data',
    category: 'telecom',
    name: 'Gói Data 4G/5G',
    shortName: 'Data 4G/5G',
    accentColor: '#EA580C',
    suggestedAmount: 100_000,
  },
  {
    id: 'wifi',
    category: 'telecom',
    name: 'Internet Wi-Fi',
    shortName: 'Wi-Fi',
    accentColor: '#4F46E5',
    suggestedAmount: 250_000,
  },

  // Nhà cửa & Điện nước
  {
    id: 'rent',
    category: 'housing_utility',
    name: 'Tiền nhà',
    shortName: 'Tiền nhà',
    accentColor: '#D97706',
    suggestedAmount: 3_500_000,
  },
  {
    id: 'electricity',
    category: 'housing_utility',
    name: 'Tiền điện',
    shortName: 'Tiền điện',
    accentColor: '#EAB308',
    suggestedAmount: 500_000,
  },
  {
    id: 'water',
    category: 'housing_utility',
    name: 'Tiền nước',
    shortName: 'Tiền nước',
    accentColor: '#0284C7',
    suggestedAmount: 150_000,
  },
  {
    id: 'building_fee',
    category: 'housing_utility',
    name: 'Phí chung cư / Gửi xe',
    shortName: 'Phí QL/Xe',
    accentColor: '#475569',
    suggestedAmount: 300_000,
  },
  {
    id: 'other',
    category: 'housing_utility',
    name: 'Chi phí khác',
    shortName: 'Khác',
    accentColor: '#64748B',
  },
];

export const EXPENSE_PRESET_IDS: ExpensePresetId[] = expensePresets.map((p) => p.id);

export function getExpensePreset(id: ExpensePresetId): ExpensePresetDefinition {
  return expensePresets.find((p) => p.id === id) ?? expensePresets[expensePresets.length - 1];
}

export const manualExpenseCategories: ManualCategoryDefinition[] = [
  { id: 'food', type: 'expense', name: 'Ăn uống', color: '#F97316', glyph: 'ĂU' },
  { id: 'clothes', type: 'expense', name: 'Quần áo', color: '#3B82F6', glyph: 'QA' },
  { id: 'myself', type: 'expense', name: 'Bản thân', color: '#475569', glyph: 'BT' },
  { id: 'medical', type: 'expense', name: 'Y tế', color: '#10B981', glyph: '+' },
  { id: 'education', type: 'expense', name: 'Giáo dục', color: '#EF4444', glyph: 'GD' },
  { id: 'transportation', type: 'expense', name: 'Đi lại', color: '#A16207', glyph: 'ĐL' },
  { id: 'contact_fee', type: 'expense', name: 'Liên lạc', color: '#64748B', glyph: 'LL' },
  { id: 'workout', type: 'expense', name: 'Tập luyện', color: '#1E293B', glyph: 'TL' },
  { id: 'gift', type: 'expense', name: 'Quà tặng', color: '#EC4899', glyph: 'QT' },
  { id: 'entertainment', type: 'expense', name: 'Giải trí', color: '#EAB308', glyph: 'GT' },
  { id: 'pet', type: 'expense', name: 'Thú cưng', color: '#B45309', glyph: 'TC' },
  { id: 'party', type: 'expense', name: 'Tiệc tùng', color: '#DC2626', glyph: 'TT' },
  { id: 'house', type: 'expense', name: 'Nhà cửa', color: '#F43F5E', glyph: 'NC' },
];

export const manualIncomeCategories: ManualCategoryDefinition[] = [
  { id: 'salary', type: 'income', name: 'Tiền lương', color: '#16A34A', glyph: 'LG' },
  { id: 'bonus', type: 'income', name: 'Thưởng', color: '#059669', glyph: 'TH' },
  { id: 'business', type: 'income', name: 'Kinh doanh', color: '#0284C7', glyph: 'KD' },
  { id: 'investment', type: 'income', name: 'Đầu tư', color: '#7C3AED', glyph: 'ĐT' },
  { id: 'allowance', type: 'income', name: 'Trợ cấp', color: '#0D9488', glyph: 'TC' },
  { id: 'income_other', type: 'income', name: 'Thu khác', color: '#64748B', glyph: '+' },
];

export const recurringCategoryMeta: ManualCategoryDefinition = {
  id: 'recurring',
  type: 'expense',
  name: 'Chi phí định kỳ',
  color: '#EA580C',
  glyph: '↻',
};

export const ALL_MANUAL_CATEGORIES: ManualCategoryDefinition[] = [
  ...manualExpenseCategories,
  ...manualIncomeCategories,
  recurringCategoryMeta,
];

export const MANUAL_CATEGORY_IDS: ManualCategoryId[] = ALL_MANUAL_CATEGORIES.map(
  (c) => c.id,
);

export function getManualCategory(id: ManualCategoryId): ManualCategoryDefinition {
  return (
    ALL_MANUAL_CATEGORIES.find((c) => c.id === id) ?? manualExpenseCategories[0]
  );
}
