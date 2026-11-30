import type { HomeCategoryId, HomeItemDefinition, HomeItemId } from './types';

export const HOME_CATEGORY_TITLES: Record<HomeCategoryId, string> = {
  monthly: '1. Hàng tháng (1 tháng/lần)',
  quarterly: '2. Mỗi 3 – 6 tháng (Theo quý / Nửa năm)',
  yearly: '3. Hàng năm (6 – 12 tháng/lần)',
};

export const HOME_CATEGORY_ORDER: HomeCategoryId[] = [
  'monthly',
  'quarterly',
  'yearly',
];

export const homeItems: HomeItemDefinition[] = [
  // 1. Hàng tháng (1 tháng/lần)
  {
    id: 'ac_filter',
    category: 'monthly',
    name: 'Lưới lọc bụi máy lạnh',
    intervalMonths: 1,
    maxIntervalMonths: 1,
    minDays: 30,
    maxDays: 30,
    purposeNote:
      'Xịt rửa và phơi khô lưới lọc trong bóng râm giúp máy làm lạnh nhanh hơn 15–20% và giảm tiền điện.',
  },
  {
    id: 'vacuum_robot',
    category: 'monthly',
    name: 'Máy hút bụi / Robot hút bụi',
    intervalMonths: 1,
    maxIntervalMonths: 1,
    minDays: 30,
    maxDays: 30,
    purposeNote:
      'Đổ hộp bụi, gỡ tóc rối ở chổi cuốn, lau cảm biến chống rơi và gõ sạch bụi mịn màng HEPA (thay HEPA mỗi 3–6 tháng).',
  },
  {
    id: 'microwave_airfryer',
    category: 'monthly',
    name: 'Lò vi sóng & Nồi chiên không dầu',
    intervalMonths: 1,
    maxIntervalMonths: 1,
    minDays: 30,
    maxDays: 30,
    purposeNote:
      'Quay nước chanh/giấm làm mềm dầu mỡ trong lò vi sóng; ngâm rửa khay chiên và lau nhẹ thanh nhiệt tránh khói khét.',
  },
  {
    id: 'washer_gasket',
    category: 'monthly',
    name: 'Ron cao su cửa máy giặt',
    intervalMonths: 1,
    maxIntervalMonths: 1,
    minDays: 30,
    maxDays: 30,
    purposeNote:
      'Lau sạch khe rãnh gioăng cao su bằng dung dịch tẩy mốc/giấm để tránh nước đọng sinh rêu mốc đen và làm hôi quần áo.',
  },

  // 2. Mỗi 3 – 6 tháng (Theo quý / Nửa năm)
  {
    id: 'washer_drum',
    category: 'quarterly',
    name: 'Khử khuẩn lồng máy giặt',
    intervalMonths: 3,
    maxIntervalMonths: 3,
    minDays: 90,
    maxDays: 90,
    purposeNote:
      'Chạy chế độ Tub Clean với bột/viên tẩy lồng giặt nước nóng và cọ khay nước giặt, lưới lọc xơ vải để đánh bật mảng bám.',
  },
  {
    id: 'air_purifier_water_filter',
    category: 'quarterly',
    name: 'Màng lọc không khí & Lõi lọc nước',
    intervalMonths: 3,
    maxIntervalMonths: 6,
    minDays: 90,
    maxDays: 180,
    purposeNote:
      'Hút bụi màng lọc thô / kiểm tra màng HEPA máy lọc không khí (thay 6–12 tháng); thay lõi lọc thô 1, 2, 3 để bảo vệ màng RO và chất lượng nước uống.',
  },
  {
    id: 'kettle_shower_descaling',
    category: 'quarterly',
    name: 'Tẩy cặn ấm siêu tốc & Vòi hoa sen',
    intervalMonths: 3,
    maxIntervalMonths: 6,
    minDays: 90,
    maxDays: 180,
    purposeNote:
      'Đun nước pha giấm trắng hoặc axit citric để loại bỏ cặn vôi ấm siêu tốc/máy pha cà phê; ngâm đầu vòi sen trong giấm 30 phút để thông lỗ phun.',
  },
  {
    id: 'ac_deep_clean',
    category: 'quarterly',
    name: 'Bảo dưỡng máy lạnh chuyên sâu',
    intervalMonths: 6,
    maxIntervalMonths: 6,
    minDays: 180,
    maxDays: 180,
    purposeNote:
      'Xịt rửa áp lực cao dàn nóng và dàn lạnh, thông ống thoát nước ngưng tránh chảy nước ướt tường/sàn và kiểm tra áp suất gas.',
  },
  {
    id: 'fridge_condenser',
    category: 'quarterly',
    name: 'Dàn tản nhiệt sau tủ lạnh',
    intervalMonths: 6,
    maxIntervalMonths: 6,
    minDays: 180,
    maxDays: 180,
    purposeNote:
      'Rút điện và hút bụi khe tản nhiệt sau/dưới gầm tủ để tránh máy nén (block) phải chạy liên tục gây nóng máy và nhanh hỏng.',
  },
  {
    id: 'mattress_flip',
    category: 'quarterly',
    name: 'Xoay chiều nệm',
    intervalMonths: 3,
    maxIntervalMonths: 6,
    minDays: 90,
    maxDays: 180,
    purposeNote:
      'Lật mặt hoặc xoay đầu–cuối tấm nệm giúp lực ép phân bổ đều, chống lún xẹp cục bộ và tăng tuổi thọ nệm thêm vài năm.',
  },

  // 3. Hàng năm (6 – 12 tháng/lần)
  {
    id: 'water_heater_anode',
    category: 'yearly',
    name: 'Xả cặn & Thanh magie bình nước nóng',
    intervalMonths: 12,
    maxIntervalMonths: 12,
    minDays: 365,
    maxDays: 365,
    purposeNote:
      'Súc rửa cặn canxi bọc thanh đốt và kiểm tra thanh magie chống ăn mòn giúp nước nhanh nóng, tiết kiệm điện và ngăn rò điện/thủng bình.',
  },
  {
    id: 'electrical_elcb',
    category: 'yearly',
    name: 'Hệ thống điện & Aptomat chống giật',
    intervalMonths: 12,
    maxIntervalMonths: 12,
    minDays: 365,
    maxDays: 365,
    purposeNote:
      'Bấm nút Test trên ELCB/RCBO tổng và bình nước nóng để đảm bảo tự ngắt khi rò điện; kiểm tra ổ cắm công suất lớn tránh lỏng hoặc phát nhiệt.',
  },
  {
    id: 'plumbing_waterproof',
    category: 'yearly',
    name: 'Cấp thoát nước & Chống thấm',
    intervalMonths: 12,
    maxIntervalMonths: 12,
    minDays: 365,
    maxDays: 365,
    purposeNote:
      'Kiểm tra van khóa tổng, dây cấp nước mềm (dễ mục nứt gây vỡ ống ngập nhà) và kiểm tra trần nhà, chân tường sau mùa mưa.',
  },
  {
    id: 'fire_safety',
    category: 'yearly',
    name: 'Thiết bị an toàn phòng cháy',
    intervalMonths: 6,
    maxIntervalMonths: 12,
    minDays: 180,
    maxDays: 365,
    purposeNote:
      'Xem kim áp suất bình chữa cháy mini (vạch xanh), lắc nhẹ bình bột tránh vón cục và bấm test pin đầu báo khói/báo rò gas.',
  },
  {
    id: 'high_areas_curtains',
    category: 'yearly',
    name: 'Khu vực trên cao, Rèm cửa & Góc khuất',
    intervalMonths: 12,
    maxIntervalMonths: 12,
    minDays: 365,
    maxDays: 365,
    purposeNote:
      'Lau cánh quạt trần, chụp đèn, nóc tủ quần áo, giặt rèm cửa (6–12 tháng/lần) và vệ sinh khe cửa sổ trượt loại bỏ bụi tích tụ.',
  },
];

export const HOME_ITEM_IDS: HomeItemId[] = homeItems.map((item) => item.id);

export function getHomeItem(id: HomeItemId): HomeItemDefinition {
  const found = homeItems.find((item) => item.id === id);
  if (!found) throw new Error(`Không tìm thấy hạng mục nhà cửa: ${id}`);
  return found;
}

export function formatHomeIntervalLabel(item: HomeItemDefinition): string {
  if (item.intervalMonths === 12 && item.maxIntervalMonths === 12) {
    return '1 năm';
  }
  if (item.maxIntervalMonths > item.intervalMonths) {
    return `${item.intervalMonths}–${item.maxIntervalMonths} tháng`;
  }
  return `${item.intervalMonths} tháng`;
}
