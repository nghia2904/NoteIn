export type HomeCategoryId = 'monthly' | 'quarterly' | 'yearly';

export type HomeItemId =
  // 1. Hàng tháng (1 tháng/lần)
  | 'ac_filter'
  | 'vacuum_robot'
  | 'microwave_airfryer'
  | 'washer_gasket'
  // 2. Mỗi 3 – 6 tháng (Theo quý / Nửa năm)
  | 'washer_drum'
  | 'air_purifier_water_filter'
  | 'kettle_shower_descaling'
  | 'ac_deep_clean'
  | 'fridge_condenser'
  | 'mattress_flip'
  // 3. Hàng năm (6 – 12 tháng/lần)
  | 'water_heater_anode'
  | 'electrical_elcb'
  | 'plumbing_waterproof'
  | 'fire_safety'
  | 'high_areas_curtains';

export type HomeRecordSource = 'exact' | 'estimated' | 'unknown';

/**
 * 4 mức độ nguy cấp hiển thị thanh màu (đồng nhất với Bảo dưỡng xe):
 * - ok: Xanh lá (còn ổn)
 * - warning: Cam (sắp tới mốc)
 * - danger: Đỏ (cần làm sớm / cuối khoảng an toàn)
 * - overdue: Đỏ đậm (quá hạn tối đa)
 */
export type HomeStatus = 'ok' | 'warning' | 'danger' | 'overdue';

export interface HomeServiceRecord {
  at: string; // ISO timestamp -> hiển thị dd/MM/yy
  action: 'done' | 'check';
  status: HomeStatus;
}

export interface HomeItemDefinition {
  id: HomeItemId;
  category: HomeCategoryId;
  name: string;
  /** Mốc tối thiểu (tháng) */
  intervalMonths: number;
  /** Mốc tối đa (tháng); bằng intervalMonths nếu là mốc đơn */
  maxIntervalMonths: number;
  /** Chu kỳ tối thiểu tính bằng ngày */
  minDays: number;
  /** Chu kỳ tối đa tính bằng ngày */
  maxDays: number;
  /** Giải thích tác dụng / lý do cần thực hiện (hiện trong ngăn kéo) */
  purposeNote: string;
}

export interface HomeItemState {
  itemId: HomeItemId;
  enabled: boolean;
  source: HomeRecordSource;
  lastDoneDate: string | null; // yyyy-MM-dd
  assumedElapsedDays: number;
  /** Tổng số lần đã hoàn thành từ trước tới giờ */
  doneCount: number;
  /** Tối đa 3 lần thực hiện / kiểm tra gần nhất (mới nhất đứng đầu) */
  history: HomeServiceRecord[];
  updatedAt: string;
}

export interface HomeMaintenanceState {
  items: Record<HomeItemId, HomeItemState>;
  createdAt: string;
  updatedAt: string;
}

export interface HomeItemSummary {
  item: HomeItemDefinition;
  enabled: boolean;
  status: HomeStatus;
  urgencyPct: number;
  elapsedDays: number;
  remainingMinDays: number;
  remainingMaxDays: number;
  overDays: number;
  source: HomeRecordSource;
  doneCount: number;
  history: HomeServiceRecord[];
}
