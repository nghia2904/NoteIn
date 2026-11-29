export type PartKind = 'REPLACE_KM' | 'CHECK_KM' | 'TIME_ONLY' | 'SYMPTOM_ONLY';
export type ServiceSource = 'exact' | 'estimated' | 'unknown';
export type ServiceAgeRange =
  | 'under-1'
  | '1-3'
  | '3-6'
  | '6-12'
  | '1-2y'
  | 'over-2y'
  | 'unknown';
export type UsageLevel = 'light' | 'occasional' | 'frequent';
export type VehicleTypeId = 'scooter' | 'underbone';
export type PartCategoryId =
  | 'engine'
  | 'intake_cooling'
  | 'brake_tire_chassis'
  | 'fuel_electric';

/**
 * 4 mức độ nguy cấp hiển thị thanh màu:
 * - ok: Xanh lá (còn ổn)
 * - warning: Cam (sắp chạm mốc đầu khoảng bảo dưỡng)
 * - danger: Đỏ (đã vào vùng cuối khoảng / sát mốc tối đa, cần bảo dưỡng sớm)
 * - overdue: Đỏ đậm (đã vượt quá mốc tối đa, nguy hại cần xử lý ngay)
 */
export type PartHealth = 'ok' | 'warning' | 'danger' | 'overdue';

export interface PartServiceRecord {
  at: string;
  odo: number;
  action: 'replace' | 'check';
  status: PartHealth;
}

export interface MaintenancePart {
  id: string;
  category: PartCategoryId;
  name: string;
  kind: PartKind;
  /** Mốc bắt đầu khoảng bảo dưỡng/thay mới chính (VD: 5000 cho 5.000–6.000 km) */
  intervalKm?: number;
  /** Mốc tối đa của khoảng bảo dưỡng/thay mới chính (VD: 6000 cho 5.000–6.000 km; nếu cố định thì bằng intervalKm) */
  maxIntervalKm?: number;
  /** Mốc rút ngắn khi chạy điều kiện khắc nghiệt thường xuyên */
  severeKm?: number;
  /** Mốc kiểm tra/vệ sinh giữa chu kỳ (VD: Lọc gió kiểm tra 5.000 km, thay 10.000–15.000 km) */
  checkIntervalKm?: number;
  checkMaxIntervalKm?: number;
  /** Chu kỳ theo tháng (bắt đầu khoảng, VD: 24 tháng cho 2–3 năm) */
  intervalMonths?: number;
  /** Chu kỳ tối đa theo tháng (VD: 36 tháng cho 2–3 năm) */
  maxIntervalMonths?: number;
  /** Hướng dẫn / lưu ý kỹ thuật chi tiết hiển thị trong ngăn kéo mở rộng */
  guideNote?: string;
}

export interface VehicleModel {
  id: VehicleTypeId;
  name: string;
  parts: MaintenancePart[];
}

export interface OdoEntry {
  odo: number;
  at: string;
}

export interface PartState {
  partId: string;
  lastServiceOdo: number | null;
  lastServiceAt: string | null;
  wearKm: number | null;
  lastCheckOdo?: number | null;
  checkWearKm?: number | null;
  inspectedStatus?: PartHealth | null;
  /** Tổng số lần đã từng thay mới từ trước tới giờ */
  replaceCount?: number;
  /** Lịch sử tối đa 3 lần bảo dưỡng / kiểm tra gần nhất (mới nhất đứng đầu) */
  serviceHistory?: PartServiceRecord[];
  source: ServiceSource;
  ageRange?: ServiceAgeRange;
}

export interface VehicleMaintenanceState {
  modelId: string;
  odo: number;
  dustFlood: UsageLevel;
  heavyLoad: UsageLevel;
  configuredAt: string;
  lastOdoAt: string;
  odoHistory: OdoEntry[];
  defaultMonthlyKm: number;
  remindIntervalKm: number;
  partStates: PartState[];
}

export interface CheckMilestoneSummary {
  minKm: number;
  maxKm: number;
  wearKm: number;
  remainingKm: number;
  overKm: number;
  estimatedDaysRemaining: number | null;
  due: boolean;
}

export interface PartSummary {
  part: MaintenancePart;
  status: PartHealth;
  /** Phần trăm thanh mức độ nguy cấp (0..100) */
  urgencyPct: number;
  wearKm: number | null;
  effectiveMinKm: number | null;
  effectiveMaxKm: number | null;
  /** Km còn lại tới mốc đầu khoảng (intervalKm) */
  remainingKm: number | null;
  /** Km còn lại tới mốc tối đa (maxIntervalKm) */
  remainingMaxKm: number | null;
  remainingMonths: number | null;
  remainingMaxMonths: number | null;
  estimatedDaysRemaining: number | null;
  /** Số km vượt quá mốc tối đa (maxIntervalKm) */
  overKm: number;
  /** Số tháng vượt quá mốc tối đa (maxIntervalMonths) */
  overMonths: number;
  /** Thông tin mốc kiểm tra/vệ sinh phụ (cho Dây curoa, Bugi, Lọc gió, Nhông sên dĩa) */
  checkMilestone: CheckMilestoneSummary | null;
  /** Tổng số lần đã từng thay mới từ trước tới giờ */
  replaceCount: number;
  /** Tối đa 3 lần bảo dưỡng/kiểm tra gần nhất */
  serviceHistory: PartServiceRecord[];
  source: ServiceSource;
  safetyNote: string | null;
}
