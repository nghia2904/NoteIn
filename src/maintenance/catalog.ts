import type {
  MaintenancePart,
  PartCategoryId,
  VehicleModel,
  VehicleTypeId,
} from './types';

export const PART_CATEGORY_TITLES: Record<PartCategoryId, string> = {
  engine: '1. Truyền động & Động cơ',
  intake_cooling: '2. Nạp khí & Làm mát',
  brake_tire_chassis: '3. Phanh, Lốp & Khung gầm',
  fuel_electric: '4. Phun xăng & Điện tử',
};

export const PART_CATEGORY_ORDER: PartCategoryId[] = [
  'engine',
  'intake_cooling',
  'brake_tire_chassis',
  'fuel_electric',
];

const sharedIntakeBrakeFuelParts: MaintenancePart[] = [
  // 2. Hệ thống nạp khí & Làm mát
  {
    id: 'AIR_FILTER',
    category: 'intake_cooling',
    name: 'Lọc gió',
    kind: 'REPLACE_KM',
    checkIntervalKm: 5000,
    checkMaxIntervalKm: 5000,
    intervalKm: 10000,
    maxIntervalKm: 15000,
    severeKm: 8000,
    guideNote:
      'Ngăn bụi bẩn vào buồng đốt, tránh thiếu khí nạp làm đóng muội than và yếu máy (không rửa lọc giấy dầu bằng nước).',
  },
  {
    id: 'COOLANT',
    category: 'intake_cooling',
    name: 'Nước làm mát (Coolant)',
    kind: 'REPLACE_KM',
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    intervalMonths: 12,
    maxIntervalMonths: 24,
    guideNote:
      'Giải nhiệt động cơ, ngăn quá nhiệt gây bó máy, lột dên hoặc xước lòng xy-lanh.',
  },

  // 3. Hệ thống phanh, Lốp & Khung gầm
  {
    id: 'BRAKE_PAD',
    category: 'brake_tire_chassis',
    name: 'Má phanh (Đĩa / Bố thắng đùm)',
    kind: 'CHECK_KM',
    intervalKm: 5000,
    maxIntervalKm: 5000,
    severeKm: 3500,
    guideNote:
      'Đảm bảo lực phanh an toàn, tránh mòn trơ kim loại làm xước đĩa hoặc đùm phanh.',
  },
  {
    id: 'BRAKE_FLUID',
    category: 'brake_tire_chassis',
    name: 'Dầu phanh',
    kind: 'REPLACE_KM',
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    intervalMonths: 24,
    maxIntervalMonths: 24,
    guideNote:
      'Truyền áp suất phanh chính xác, tránh mất lực phanh do dầu cũ bị ngậm nước.',
  },
  {
    id: 'TIRE',
    category: 'brake_tire_chassis',
    name: 'Lốp xe',
    kind: 'REPLACE_KM',
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    guideNote:
      'Đảm bảo độ bám đường, chống trượt ngã khi phanh gấp hoặc đi trời mưa.',
  },
  {
    id: 'STEERING_SUSPENSION',
    category: 'brake_tire_chassis',
    name: 'Chén cổ & Giảm xóc (Phuộc)',
    kind: 'SYMPTOM_ONLY',
    guideNote:
      'Giữ tay lái nhẹ và êm; cần kiểm tra khi ghi đông nặng, sượng hoặc kêu lục cục qua gờ giảm tốc.',
  },

  // 4. Hệ thống phun xăng & Điện tử
  {
    id: 'FUEL_INJECTOR',
    category: 'fuel_electric',
    name: 'Kim phun điện tử & Vệ sinh họng ga',
    kind: 'REPLACE_KM',
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    guideNote:
      'Làm sạch cặn bẩn buồng nạp giúp giữ garanti ổn định và vặn ga mượt mà.',
  },
  {
    id: 'BATTERY',
    category: 'fuel_electric',
    name: 'Bình ắc quy',
    kind: 'TIME_ONLY',
    intervalMonths: 24,
    maxIntervalMonths: 36,
    guideNote:
      'Cấp điện đề máy, đèn và khóa Smartkey; nên thay sớm nếu thấy đề lịm dần để tránh nằm đường.',
  },
];

const scooterParts: MaintenancePart[] = [
  // 1. Hệ thống truyền động & Động cơ (Xe tay ga)
  {
    id: 'ENGINE_OIL',
    category: 'engine',
    name: 'Nhớt máy',
    kind: 'REPLACE_KM',
    intervalKm: 2000,
    maxIntervalKm: 2000,
    severeKm: 1500,
    intervalMonths: 6,
    maxIntervalMonths: 6,
    guideNote:
      'Bôi trơn, làm mát và chống mài mòn pít-tông, xy-lanh động cơ.',
  },
  {
    id: 'GEAR_OIL',
    category: 'engine',
    name: 'Nhớt hộp số (Nhớt lap)',
    kind: 'REPLACE_KM',
    intervalKm: 5000,
    maxIntervalKm: 6000,
    severeKm: 4000,
    guideNote:
      'Bảo vệ bánh răng truyền động sau không bị mẻ hoặc hú lap (cần thay ngay nếu xe ngập nước qua trục bánh sau).',
  },
  {
    id: 'CVT_CLEAN',
    category: 'engine',
    name: 'Vệ sinh nồi (CVT)',
    kind: 'CHECK_KM',
    intervalKm: 5000,
    maxIntervalKm: 7000,
    severeKm: 4000,
    guideNote:
      'Làm sạch bụi mịn bố ba càng giúp xe hết rung đầu khi lên ga, thoát máy và đỡ tốn xăng.',
  },
  {
    id: 'DRIVE_BELT',
    category: 'engine',
    name: 'Dây curoa',
    kind: 'REPLACE_KM',
    checkIntervalKm: 8000,
    checkMaxIntervalKm: 10000,
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    guideNote:
      'Truyền lực từ động cơ ra bánh sau; thay kịp thời khi rạn nứt để tránh đứt dây giữa đường.',
  },
  {
    id: 'CVT_WEIGHTS_CLUTCH',
    category: 'engine',
    name: 'Bi nồi & Bố ba càng, Chuông nồi',
    kind: 'CHECK_KM',
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    guideNote:
      'Giữ độ bắt côn êm ái, tránh trượt nồi làm xe ì máy và hao xăng.',
  },
  {
    id: 'SPARK_PLUG',
    category: 'engine',
    name: 'Bugi',
    kind: 'REPLACE_KM',
    checkIntervalKm: 8000,
    checkMaxIntervalKm: 8000,
    intervalKm: 10000,
    maxIntervalKm: 15000,
    severeKm: 8000,
    guideNote:
      'Đánh lửa ổn định giúp xe nhạy nổ, đốt sạch nhiên liệu và không ăn xăng.',
  },
  ...sharedIntakeBrakeFuelParts,
];

const underboneParts: MaintenancePart[] = [
  // 1. Hệ thống truyền động & Động cơ (Xe số)
  {
    id: 'ENGINE_OIL',
    category: 'engine',
    name: 'Nhớt máy',
    kind: 'REPLACE_KM',
    intervalKm: 2000,
    maxIntervalKm: 2000,
    severeKm: 1500,
    intervalMonths: 6,
    maxIntervalMonths: 6,
    guideNote:
      'Bôi trơn động cơ và bộ số giúp sang số nhẹ, mát máy và bền xy-lanh.',
  },
  {
    id: 'CHAIN_SPROCKET',
    category: 'engine',
    name: 'Nhông sên dĩa',
    kind: 'REPLACE_KM',
    checkIntervalKm: 5000,
    checkMaxIntervalKm: 5000,
    intervalKm: 15000,
    maxIntervalKm: 20000,
    severeKm: 12000,
    guideNote:
      'Truyền tải ra bánh sau êm ái, tránh giãn sên gây kêu lộc cộc hoặc tuột sên nguy hiểm.',
  },
  {
    id: 'SPARK_PLUG',
    category: 'engine',
    name: 'Bugi',
    kind: 'REPLACE_KM',
    checkIntervalKm: 8000,
    checkMaxIntervalKm: 8000,
    intervalKm: 10000,
    maxIntervalKm: 15000,
    severeKm: 8000,
    guideNote:
      'Đánh lửa ổn định giúp xe nhạy nổ, đốt sạch nhiên liệu và không ăn xăng.',
  },
  ...sharedIntakeBrakeFuelParts,
];

const cloneParts = (parts: MaintenancePart[]) => parts.map((part) => ({ ...part }));

const LEGACY_MODEL_MAP: Record<string, VehicleTypeId> = {
  scooter: 'scooter',
  underbone: 'underbone',
  'honda-air-blade': 'scooter',
  'honda-vision': 'scooter',
  'honda-sh': 'scooter',
  'honda-wave-alpha': 'underbone',
  'honda-blade': 'underbone',
  'yamaha-exciter-155': 'underbone',
  'yamaha-sirius': 'underbone',
};

export const vehicleModels: VehicleModel[] = [
  { id: 'scooter', name: 'Xe tay ga', parts: cloneParts(scooterParts) },
  { id: 'underbone', name: 'Xe số', parts: cloneParts(underboneParts) },
];

export function normalizeVehicleModelId(modelId: string): VehicleTypeId | undefined {
  return LEGACY_MODEL_MAP[modelId];
}

export function getVehicleModel(modelId: string): VehicleModel | undefined {
  const normalized = normalizeVehicleModelId(modelId);
  return normalized
    ? vehicleModels.find((model) => model.id === normalized)
    : undefined;
}
