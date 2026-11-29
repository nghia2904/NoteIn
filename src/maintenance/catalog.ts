import type {
  MaintenancePart,
  PartCategoryId,
  VehicleModel,
  VehicleTypeId,
} from './types';

export const PART_CATEGORY_TITLES: Record<PartCategoryId, string> = {
  engine: '1. Hệ thống truyền động & Động cơ',
  intake_cooling: '2. Hệ thống nạp khí & Làm mát',
  brake_tire_chassis: '3. Hệ thống phanh, Lốp & Khung gầm',
  fuel_electric: '4. Hệ thống phun xăng & Điện tử',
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
      'Vệ sinh/kiểm tra mỗi 5.000 km, thay mới sau 10.000 – 15.000 km (tuyệt đối không rửa lọc gió giấy dầu bằng nước).',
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
      'Kiểm tra mức nước phụ định kỳ; thay mới toàn bộ sau 15.000 – 20.000 km hoặc 1 – 2 năm để tránh quá nhiệt lột dên, xước lòng xy-lanh.',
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
    guideNote: 'Kiểm tra độ mòn má phanh đĩa hoặc bố thắng đùm mỗi 5.000 km.',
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
      'Thay mới dầu phanh sau 15.000 – 20.000 km hoặc 2 năm để tránh mất lực phanh do dầu ngậm nước.',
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
      'Kiểm tra áp suất lốp 1–2 tuần/lần. Thay lốp khi gai mòn tới chỉ báo TWI, cao su chai cứng hoặc đạt khoảng 15.000 – 20.000 km.',
  },
  {
    id: 'STEERING_SUSPENSION',
    category: 'brake_tire_chassis',
    name: 'Chén cổ & Giảm xóc (Phuộc)',
    kind: 'SYMPTOM_ONLY',
    guideNote:
      'Lưu ý theo dõi khi lái: Kiểm tra độ rơ chén cổ & phuộc nếu ghi đông có cảm giác nặng, sượng hoặc phát tiếng lục cục khi qua gờ giảm tốc.',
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
      'Thực hiện mỗi 15.000 – 20.000 km để làm sạch cặn bẩn, giữ garanti ổn định và tay ga mượt mà.',
  },
  {
    id: 'BATTERY',
    category: 'fuel_electric',
    name: 'Bình ắc quy',
    kind: 'TIME_ONLY',
    intervalMonths: 24,
    maxIntervalMonths: 36,
    guideNote:
      'Tuổi thọ trung bình 2 – 3 năm. Xe có khóa Smartkey cần để ý đèn báo bình; nếu đề máy thấy lịm dần nên thay sớm trước khi cạn kiệt.',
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
      'Thay định kỳ mỗi 2.000 km để bảo vệ và làm mát động cơ (2 – 3 lần thay nhớt máy thì thay 1 lần nhớt lap).',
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
      'Thay sau mỗi 5.000 – 6.000 km (2 – 3 lần nhớt máy). Nếu xe bị ngập nước qua trục bánh sau, cần thay ngay lập tức để tránh mẻ bánh răng hú lap.',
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
      'Thực hiện mỗi 5.000 – 7.000 km. Bộ nồi bám bụi mịn của bố ba càng sẽ gây rung đầu khi lên ga, ì máy và tốn xăng.',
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
      'Kiểm tra mỗi 8.000 – 10.000 km; thay mới định kỳ ở mốc 15.000 – 20.000 km hoặc khi bề mặt dây có dấu hiệu rạn nứt/nứt chân chim.',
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
      'Kiểm tra độ mòn méo của bi và độ dày bố nồi sau mỗi 15.000 – 20.000 km.',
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
      'Vệ sinh/kiểm tra mỗi 8.000 km, thay mới ở mốc 10.000 – 15.000 km để đánh lửa ổn định, xe dễ nổ và không ăn xăng.',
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
    guideNote: 'Thay định kỳ mỗi 2.000 km để bôi trơn động cơ và hộp số êm ái.',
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
      'Kiểm tra, vệ sinh và tăng sên mỗi 5.000 km; thay mới cả bộ ở mốc 15.000 – 20.000 km khi răng nhông/dĩa nhọn hoặc sên rơ dão.',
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
      'Vệ sinh/kiểm tra mỗi 8.000 km, thay mới ở mốc 10.000 – 15.000 km để đánh lửa ổn định, xe dễ nổ và không ăn xăng.',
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
