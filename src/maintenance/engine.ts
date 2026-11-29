import { getVehicleModel } from './catalog';
import type {
  MaintenancePart,
  OdoEntry,
  PartState,
  PartSummary,
  ServiceAgeRange,
  ServiceSource,
  UsageLevel,
  VehicleMaintenanceState,
} from './types';

const DAY_MS = 86_400_000;
const DAYS_PER_MONTH = 30;
const MONTH_MS = DAYS_PER_MONTH * DAY_MS;
export const FALLBACK_MONTHLY_KM = 1000;
export const DEFAULT_REMIND_INTERVAL_KM = 500;
export const FIRST_FOLLOW_UP_DAYS = 30;
const WARNING_KM = 450;
const WARNING_MONTHS = 1;

const AGE_MONTHS: Record<Exclude<ServiceAgeRange, 'unknown'>, number> = {
  'under-1': 0.5,
  '1-3': 2,
  '3-6': 4.5,
  '6-12': 9,
  '1-2y': 18,
  'over-2y': 30,
};

const USAGE_RANK: Record<UsageLevel, number> = {
  light: 0,
  occasional: 1,
  frequent: 2,
};

export interface SpeedEstimate {
  value: number;
  kmPerDay: number;
  monthsPer2000Km: number;
  learned: boolean;
}

export interface OdoReminderPlan {
  mode: 'initial-month' | 'learned-distance';
  daysFromLastOdo: number;
  targetDate: Date;
  remindIntervalKm: number;
  speed: SpeedEstimate;
}

export function effectiveUsageLevel(
  state: Pick<VehicleMaintenanceState, 'dustFlood' | 'heavyLoad'>,
): UsageLevel {
  return USAGE_RANK[state.dustFlood] >= USAGE_RANK[state.heavyLoad]
    ? state.dustFlood
    : state.heavyLoad;
}

export function effectiveIntervalKm(
  part: MaintenancePart,
  state: Pick<VehicleMaintenanceState, 'dustFlood' | 'heavyLoad'>,
): number | undefined {
  if (part.intervalKm === undefined || part.severeKm === undefined) {
    return part.intervalKm;
  }
  switch (effectiveUsageLevel(state)) {
    case 'frequent':
      return part.severeKm;
    case 'occasional':
      return (part.intervalKm + part.severeKm) / 2;
    default:
      return part.intervalKm;
  }
}

function elapsedMonths(at: string | null, now: Date): number {
  const timestamp = at ? Date.parse(at) : NaN;
  return Number.isFinite(timestamp) ? Math.max(0, (now.getTime() - timestamp) / MONTH_MS) : 0;
}

export function learnedMonthlyKm(
  history: readonly OdoEntry[],
  fallback = FALLBACK_MONTHLY_KM,
): number {
  return monthlyKmEstimate(history, fallback).value;
}

/**
 * Tính tốc độ di chuyển thực tế dựa trên 2 lần nhập ODO liền kề gần nhất (cách nhau ít nhất 1 ngày).
 * Ví dụ: lần 1 nhập 12.000 km, 30 ngày sau nhập 13.000 km -> 1.000 km/tháng (~2 tháng / 2.000 km).
 * Khi thói quen đi lại thay đổi ở các lần nhập sau, tốc độ tự động cập nhật theo cặp liền kề mới nhất.
 */
export function monthlyKmEstimate(
  history: readonly OdoEntry[],
  fallback = FALLBACK_MONTHLY_KM,
): SpeedEstimate {
  const safeFallback =
    Number.isFinite(fallback) && fallback >= 100 ? fallback : FALLBACK_MONTHLY_KM;
  const fallbackKmPerDay = safeFallback / DAYS_PER_MONTH;

  if (history.length >= 2) {
    const latest = history[history.length - 1];
    const latestTs = Date.parse(latest.at);
    if (Number.isFinite(latestTs)) {
      for (let i = history.length - 2; i >= 0; i -= 1) {
        const prev = history[i];
        const prevTs = Date.parse(prev.at);
        if (!Number.isFinite(prevTs)) continue;
        const days = (latestTs - prevTs) / DAY_MS;
        const deltaKm = latest.odo - prev.odo;
        if (days >= 1 && deltaKm > 0) {
          const rawMonthly = (deltaKm / days) * DAYS_PER_MONTH;
          const value = Math.max(50, Math.round(rawMonthly));
          const kmPerDay = value / DAYS_PER_MONTH;
          return {
            value,
            kmPerDay,
            monthsPer2000Km: Number((2000 / value).toFixed(1)),
            learned: true,
          };
        }
      }
    }
  }

  return {
    value: safeFallback,
    kmPerDay: fallbackKmPerDay,
    monthsPer2000Km: Number((2000 / safeFallback).toFixed(1)),
    learned: false,
  };
}

/**
 * Tính lịch hẹn thông báo hỏi ODO tiếp theo:
 * - Lần đầu tiên (chưa đủ 2 mốc ODO): hẹn sau đúng 1 tháng (30 ngày) để hỏi lại lần 2.
 * - Từ lần thứ 2 trở đi: dựa vào tốc độ của 2 lần nhập liền kề gần nhất và ngưỡng km tùy chỉnh
 *   (mặc định 500 km). Ví dụ 1.000 km/tháng + ngưỡng 500 km -> hẹn sau 15 ngày.
 */
export function getNextOdoReminderPlan(
  state: Pick<
    VehicleMaintenanceState,
    'odoHistory' | 'lastOdoAt' | 'defaultMonthlyKm' | 'remindIntervalKm'
  >,
  now = new Date(),
): OdoReminderPlan {
  const speed = monthlyKmEstimate(state.odoHistory, state.defaultMonthlyKm);
  const remindIntervalKm =
    Number.isInteger(state.remindIntervalKm) && state.remindIntervalKm >= 100
      ? state.remindIntervalKm
      : DEFAULT_REMIND_INTERVAL_KM;

  const daysFromLastOdo = speed.learned
    ? Math.min(180, Math.max(1, Math.round((remindIntervalKm * DAYS_PER_MONTH) / speed.value)))
    : FIRST_FOLLOW_UP_DAYS;

  const baseTs = Date.parse(state.lastOdoAt);
  const anchor = Number.isFinite(baseTs) ? baseTs : now.getTime();
  const targetDate = new Date(anchor + daysFromLastOdo * DAY_MS);
  targetDate.setHours(9, 0, 0, 0);

  if (targetDate.getTime() <= now.getTime()) {
    const fallbackNext = new Date(now.getTime() + DAY_MS);
    fallbackNext.setHours(9, 0, 0, 0);
    return {
      mode: speed.learned ? 'learned-distance' : 'initial-month',
      daysFromLastOdo,
      targetDate: fallbackNext,
      remindIntervalKm,
      speed,
    };
  }

  return {
    mode: speed.learned ? 'learned-distance' : 'initial-month',
    daysFromLastOdo,
    targetDate,
    remindIntervalKm,
    speed,
  };
}

export function formatEstimatedTimeFromDays(
  days: number,
  language: 'vi' | 'en' = 'vi',
): string {
  if (days < 30) {
    return language === 'vi' ? `~${days} ngày` : `~${days} days`;
  }
  const months = Math.round((days / DAYS_PER_MONTH) * 10) / 10;
  const formatted =
    language === 'vi' ? months.toLocaleString('vi-VN') : String(months);
  return language === 'vi' ? `~${formatted} tháng` : `~${formatted} months`;
}

export type PartSetupInput = {
  source: ServiceSource;
  lastServiceOdo?: number;
  ageRange?: ServiceAgeRange;
};

function estimatedDate(now: Date, ageMonths: number): string {
  return new Date(now.getTime() - ageMonths * MONTH_MS).toISOString();
}

export function buildInitialPartStates(
  modelId: string,
  odo: number,
  setup: Record<string, PartSetupInput>,
  defaultMonthlyKm = FALLBACK_MONTHLY_KM,
  factors: Pick<VehicleMaintenanceState, 'dustFlood' | 'heavyLoad'> = {
    dustFlood: 'light',
    heavyLoad: 'light',
  },
  now = new Date(),
): PartState[] {
  const model = getVehicleModel(modelId);
  if (!model) throw new Error('Không tìm thấy loại xe.');
  const monthlyKm =
    Number.isFinite(defaultMonthlyKm) && defaultMonthlyKm > 0
      ? defaultMonthlyKm
      : FALLBACK_MONTHLY_KM;
  return model.parts.map((part) => {
    const input = setup[part.id] ?? { source: 'unknown' as const };
    if (input.source === 'exact' && input.lastServiceOdo !== undefined) {
      const lastServiceOdo = Math.min(Math.max(0, input.lastServiceOdo), odo);
      const monthsAgo = Math.max(0, (odo - lastServiceOdo) / monthlyKm);
      return {
        partId: part.id,
        lastServiceOdo: part.kind === 'TIME_ONLY' ? null : lastServiceOdo,
        lastServiceAt: estimatedDate(now, monthsAgo),
        wearKm: part.kind === 'TIME_ONLY' ? null : odo - lastServiceOdo,
        source: 'exact',
      };
    }
    if (input.source === 'estimated' && input.ageRange && input.ageRange !== 'unknown') {
      const ageMonths = AGE_MONTHS[input.ageRange];
      const estimatedWearKm = Math.min(odo, ageMonths * monthlyKm);
      return {
        partId: part.id,
        lastServiceOdo:
          part.kind === 'TIME_ONLY' ? null : Math.max(0, Math.round(odo - estimatedWearKm)),
        lastServiceAt: estimatedDate(now, ageMonths),
        wearKm: part.kind === 'TIME_ONLY' ? null : estimatedWearKm,
        source: 'estimated',
        ageRange: input.ageRange,
      };
    }
    return {
      partId: part.id,
      lastServiceOdo: null,
      lastServiceAt: part.intervalMonths
        ? estimatedDate(now, part.intervalMonths * 0.5)
        : null,
      wearKm:
        part.kind === 'TIME_ONLY'
          ? null
          : (effectiveIntervalKm(part, factors) ?? 0) * 0.5,
      source: 'unknown',
    };
  });
}

export function recordOdo(
  state: VehicleMaintenanceState,
  odo: number,
  now = new Date(),
): VehicleMaintenanceState {
  if (!Number.isInteger(odo) || odo < state.odo) {
    throw new Error('ODO mới phải là số nguyên và không nhỏ hơn ODO hiện tại.');
  }
  const updatedAt = now.toISOString();
  if (odo === state.odo) {
    return { ...state, lastOdoAt: updatedAt };
  }
  const distance = odo - state.odo;
  return {
    ...state,
    odo,
    lastOdoAt: updatedAt,
    odoHistory: [...state.odoHistory, { odo, at: updatedAt }],
    partStates: state.partStates.map((part) => ({
      ...part,
      wearKm: part.wearKm === null ? null : part.wearKm + distance,
    })),
  };
}

export function servicePart(
  state: VehicleMaintenanceState,
  partId: string,
  now = new Date(),
): VehicleMaintenanceState {
  return {
    ...state,
    partStates: state.partStates.map((part) =>
      part.partId === partId
        ? {
            partId,
            lastServiceOdo: part.wearKm === null ? null : state.odo,
            lastServiceAt: now.toISOString(),
            wearKm: part.wearKm === null ? null : 0,
            source: 'exact',
          }
        : part,
    ),
  };
}

function summary(
  part: MaintenancePart,
  state: PartState,
  factors: Pick<VehicleMaintenanceState, 'dustFlood' | 'heavyLoad'>,
  monthlyKm: number,
  now: Date,
): PartSummary {
  const monthsRemaining =
    part.intervalMonths === undefined
      ? null
      : part.intervalMonths - elapsedMonths(state.lastServiceAt, now);
  const intervalKm = effectiveIntervalKm(part, factors);
  const remainingKm =
    intervalKm === undefined || state.wearKm === null
      ? null
      : intervalKm - state.wearKm;
  const overdue =
    (remainingKm !== null && remainingKm <= 0) ||
    (monthsRemaining !== null && monthsRemaining <= 0);
  const warning =
    state.source === 'unknown' ||
    (remainingKm !== null && remainingKm <= WARNING_KM) ||
    (monthsRemaining !== null && monthsRemaining <= WARNING_MONTHS);

  let estimatedDaysRemaining: number | null = null;
  if (overdue) {
    estimatedDaysRemaining = 0;
  } else {
    const candidates: number[] = [];
    if (remainingKm !== null && remainingKm > 0 && monthlyKm > 0) {
      candidates.push(Math.max(1, Math.round((remainingKm * DAYS_PER_MONTH) / monthlyKm)));
    }
    if (monthsRemaining !== null && monthsRemaining > 0) {
      candidates.push(Math.max(1, Math.round(monthsRemaining * DAYS_PER_MONTH)));
    }
    if (candidates.length > 0) {
      estimatedDaysRemaining = Math.min(...candidates);
    }
  }

  return {
    part,
    status: overdue ? 'overdue' : warning ? 'warning' : 'ok',
    remainingKm:
      remainingKm === null
        ? null
        : remainingKm < 0
          ? Math.floor(remainingKm)
          : Math.ceil(remainingKm),
    remainingMonths:
      monthsRemaining === null
        ? null
        : monthsRemaining < 0
          ? Math.floor(monthsRemaining)
          : Math.ceil(monthsRemaining),
    estimatedDaysRemaining,
    overKm: remainingKm !== null && remainingKm < 0 ? Math.round(-remainingKm) : 0,
    overMonths:
      monthsRemaining !== null && monthsRemaining < 0
        ? Math.floor(-monthsRemaining)
        : 0,
    source: state.source,
    safetyNote:
      state.source === 'unknown'
        ? 'Chưa rõ lịch sử — nên kiểm tra ở lần ghé tiệm tới.'
        : state.source === 'estimated'
          ? 'Mốc ước tính từ khoảng thời gian bạn nhớ.'
          : null,
  };
}

export function getPartSummaries(
  state: VehicleMaintenanceState,
  now = new Date(),
): PartSummary[] {
  const model = getVehicleModel(state.modelId);
  if (!model) return [];
  const speed = monthlyKmEstimate(state.odoHistory, state.defaultMonthlyKm);
  return model.parts.map((part) =>
    summary(
      part,
      state.partStates.find((item) => item.partId === part.id) ?? {
        partId: part.id,
        lastServiceOdo: null,
        lastServiceAt: null,
        wearKm: null,
        source: 'unknown',
      },
      state,
      speed.value,
      now,
    ),
  );
}

export function odoUpdatedDaysAgo(
  state: VehicleMaintenanceState,
  now = new Date(),
): number {
  const timestamp = Date.parse(state.lastOdoAt);
  return Number.isFinite(timestamp)
    ? Math.max(0, Math.floor((now.getTime() - timestamp) / DAY_MS))
    : 0;
}
