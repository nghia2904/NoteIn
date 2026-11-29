import { getVehicleModel } from './catalog';
import type {
  CheckMilestoneSummary,
  MaintenancePart,
  OdoEntry,
  PartHealth,
  PartServiceRecord,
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
export const MAX_PART_HISTORY = 3;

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

const HEALTH_RANK: Record<PartHealth, number> = {
  ok: 0,
  warning: 1,
  danger: 2,
  overdue: 3,
};

const SYMPTOM_URGENCY_PCT: Record<PartHealth, number> = {
  ok: 20,
  warning: 78,
  danger: 92,
  overdue: 100,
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
  if (part.intervalKm === undefined) return undefined;
  if (part.severeKm === undefined) return part.intervalKm;
  switch (effectiveUsageLevel(state)) {
    case 'frequent':
      return part.severeKm;
    case 'occasional':
      return Math.round((part.intervalKm + part.severeKm) / 2);
    default:
      return part.intervalKm;
  }
}

export function effectiveIntervalRangeKm(
  part: MaintenancePart,
  state: Pick<VehicleMaintenanceState, 'dustFlood' | 'heavyLoad'>,
): { minKm: number; maxKm: number } | null {
  const minKm = effectiveIntervalKm(part, state);
  if (minKm === undefined || part.intervalKm === undefined) return null;
  const baseMax = part.maxIntervalKm ?? part.intervalKm;
  const ratio = part.intervalKm > 0 ? baseMax / part.intervalKm : 1;
  const maxKm = Math.max(minKm, Math.round(minKm * ratio));
  return { minKm, maxKm };
}

function elapsedMonths(at: string | null, now: Date): number {
  const timestamp = at ? Date.parse(at) : NaN;
  return Number.isFinite(timestamp) ? Math.max(0, (now.getTime() - timestamp) / MONTH_MS) : 0;
}

function getRangeBandThresholds(minTarget: number, maxTarget: number): {
  warnStart: number;
  dangerStart: number;
} {
  if (minTarget < maxTarget) {
    return {
      warnStart: minTarget * 0.85,
      dangerStart: minTarget + (maxTarget - minTarget) * 0.5,
    };
  }
  return {
    warnStart: maxTarget * 0.75,
    dangerStart: maxTarget * 0.9,
  };
}

/**
 * Đánh giá mức độ nguy cấp 4 cấp (Xanh lá -> Cam -> Đỏ -> Đỏ đậm) và % thanh tiến độ.
 */
export function evaluateRangeUrgency(
  used: number,
  minTarget: number,
  maxTarget: number,
): { status: PartHealth; pct: number } {
  if (maxTarget <= 0) return { status: 'ok', pct: 0 };
  const pct = Math.min(100, Math.max(0, Math.round((used / maxTarget) * 100)));

  if (used > maxTarget) {
    return { status: 'overdue', pct: 100 };
  }

  const { warnStart, dangerStart } = getRangeBandThresholds(minTarget, maxTarget);
  if (used >= dangerStart) return { status: 'danger', pct };
  if (used >= warnStart) return { status: 'warning', pct };
  return { status: 'ok', pct };
}

function calibrateUsedForStatus(
  targetStatus: PartHealth,
  minTarget: number,
  maxTarget: number,
): number {
  const { warnStart, dangerStart } = getRangeBandThresholds(minTarget, maxTarget);
  switch (targetStatus) {
    case 'ok':
      return Math.round(warnStart * 0.4);
    case 'warning':
      return Math.round((warnStart + dangerStart) / 2);
    case 'danger':
      return Math.round((dangerStart + maxTarget) / 2);
    case 'overdue':
      return Math.round(maxTarget + Math.max(1, maxTarget * 0.05));
  }
}

export function learnedMonthlyKm(
  history: readonly OdoEntry[],
  fallback = FALLBACK_MONTHLY_KM,
): number {
  return monthlyKmEstimate(history, fallback).value;
}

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
    ? Math.min(
        180,
        Math.max(1, Math.round((remindIntervalKm * DAYS_PER_MONTH) / speed.value)),
      )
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
    if (part.kind === 'SYMPTOM_ONLY') {
      return {
        partId: part.id,
        lastServiceOdo: null,
        lastServiceAt: null,
        wearKm: null,
        lastCheckOdo: null,
        checkWearKm: null,
        inspectedStatus: null,
        replaceCount: 0,
        serviceHistory: [],
        source: 'exact',
      };
    }

    const hasCheck = part.checkIntervalKm !== undefined;
    const input = setup[part.id] ?? { source: 'unknown' as const };
    if (
      input.source === 'exact' &&
      (input.lastServiceOdo !== undefined || part.kind === 'TIME_ONLY')
    ) {
      const lastServiceOdo =
        part.kind === 'TIME_ONLY'
          ? null
          : Math.min(Math.max(0, input.lastServiceOdo ?? odo), odo);
      const wear = lastServiceOdo === null ? null : odo - lastServiceOdo;
      const monthsAgo = wear === null ? 0 : Math.max(0, wear / monthlyKm);
      const servicedAtIso = estimatedDate(now, monthsAgo);
      const initialRecord: PartServiceRecord | null =
        lastServiceOdo !== null
          ? {
              at: servicedAtIso,
              odo: lastServiceOdo,
              action: 'replace',
              status: 'ok',
            }
          : null;
      return {
        partId: part.id,
        lastServiceOdo,
        lastServiceAt: servicedAtIso,
        wearKm: wear,
        lastCheckOdo: hasCheck ? lastServiceOdo : null,
        checkWearKm: hasCheck && wear !== null ? wear : null,
        inspectedStatus: null,
        replaceCount: initialRecord && lastServiceOdo !== null && lastServiceOdo > 0 ? 1 : 0,
        serviceHistory: initialRecord && lastServiceOdo !== null && lastServiceOdo > 0 ? [initialRecord] : [],
        source: 'exact',
      };
    }
    if (input.source === 'estimated' && input.ageRange && input.ageRange !== 'unknown') {
      const ageMonths = AGE_MONTHS[input.ageRange];
      const estimatedWearKm = Math.min(odo, Math.round(ageMonths * monthlyKm));
      const serviceOdo =
        part.kind === 'TIME_ONLY' ? null : Math.max(0, Math.round(odo - estimatedWearKm));
      return {
        partId: part.id,
        lastServiceOdo: serviceOdo,
        lastServiceAt: estimatedDate(now, ageMonths),
        wearKm: part.kind === 'TIME_ONLY' ? null : estimatedWearKm,
        lastCheckOdo: hasCheck ? serviceOdo : null,
        checkWearKm: hasCheck && part.kind !== 'TIME_ONLY' ? estimatedWearKm : null,
        inspectedStatus: null,
        replaceCount: 0,
        serviceHistory: [],
        source: 'estimated',
        ageRange: input.ageRange,
      };
    }

    const defaultWear =
      part.kind === 'TIME_ONLY'
        ? null
        : Math.round((effectiveIntervalKm(part, factors) ?? 0) * 0.5);
    return {
      partId: part.id,
      lastServiceOdo: null,
      lastServiceAt: part.intervalMonths
        ? estimatedDate(now, part.intervalMonths * 0.5)
        : null,
      wearKm: defaultWear,
      lastCheckOdo: null,
      checkWearKm:
        hasCheck && part.checkIntervalKm !== undefined
          ? Math.round(part.checkIntervalKm * 0.5)
          : null,
      inspectedStatus: null,
      replaceCount: 0,
      serviceHistory: [],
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
      checkWearKm:
        part.checkWearKm === undefined || part.checkWearKm === null
          ? part.checkWearKm
          : part.checkWearKm + distance,
    })),
  };
}

export interface LogPartMaintenanceOptions {
  partId: string;
  odo: number;
  action: 'replace' | 'check';
  /** Trạng thái thực tế 1 trong 4 khi chọn "Kiểm tra" */
  status?: PartHealth;
  now?: Date;
}

/**
 * Ghi nhận hoàn tất bảo dưỡng (Thay mới hoặc Kiểm tra kèm chọn 1 trong 4 trạng thái):
 * 1. Cập nhật ODO vào ODO hiện tại của xe (và cộng quãng đường đã chạy cho các linh kiện khác).
 * 2. Lưu dòng lịch sử { at, odo, action, status } (giữ tối đa 3 lần gần nhất).
 * 3. Nếu là "Thay mới", tăng bộ đếm tổng số lần đã từng thay (replaceCount + 1) và reset độ mòn về 0.
 * 4. Nếu là "Kiểm tra", đồng bộ mức hao mòn/trạng thái của linh kiện theo đúng trạng thái 1 trong 4 đã chọn.
 */
export function logPartMaintenance(
  state: VehicleMaintenanceState,
  options: LogPartMaintenanceOptions,
): VehicleMaintenanceState {
  const { partId, odo, action, now = new Date() } = options;
  if (!Number.isInteger(odo) || odo < state.odo) {
    throw new Error(
      `ODO lúc bảo dưỡng phải từ ${state.odo.toLocaleString('vi-VN')} km trở lên.`,
    );
  }

  const afterOdo = recordOdo(state, odo, now);
  const model = getVehicleModel(afterOdo.modelId);
  const partMeta = model?.parts.find((p) => p.id === partId);
  const hasCheck = partMeta?.checkIntervalKm !== undefined;
  const chosenStatus: PartHealth =
    action === 'replace' ? 'ok' : (options.status ?? 'ok');

  const newRecord: PartServiceRecord = {
    at: now.toISOString(),
    odo,
    action,
    status: chosenStatus,
  };

  return {
    ...afterOdo,
    partStates: afterOdo.partStates.map((part) => {
      if (part.partId !== partId) return part;

      const nextHistory = [newRecord, ...(part.serviceHistory ?? [])].slice(
        0,
        MAX_PART_HISTORY,
      );
      const prevReplaceCount = part.replaceCount ?? 0;

      if (action === 'replace') {
        const tracksKm = partMeta
          ? partMeta.kind !== 'TIME_ONLY' && partMeta.kind !== 'SYMPTOM_ONLY'
          : part.wearKm !== null;
        return {
          ...part,
          lastServiceOdo: tracksKm ? odo : null,
          lastServiceAt: now.toISOString(),
          wearKm: tracksKm ? 0 : null,
          lastCheckOdo: hasCheck ? odo : null,
          checkWearKm: hasCheck ? 0 : null,
          inspectedStatus: partMeta?.kind === 'SYMPTOM_ONLY' ? 'ok' : null,
          replaceCount: prevReplaceCount + 1,
          serviceHistory: nextHistory,
          source: 'exact',
        };
      }

      // action === 'check' -> áp dụng trạng thái 1 trong 4 người dùng chọn
      if (!partMeta || partMeta.kind === 'SYMPTOM_ONLY') {
        return {
          ...part,
          inspectedStatus: chosenStatus,
          replaceCount: prevReplaceCount,
          serviceHistory: nextHistory,
          source: 'exact',
        };
      }

      const rangeKm = effectiveIntervalRangeKm(partMeta, afterOdo);
      let nextWearKm = part.wearKm;
      if (rangeKm !== null) {
        const currentEval =
          part.wearKm !== null
            ? evaluateRangeUrgency(part.wearKm, rangeKm.minKm, rangeKm.maxKm).status
            : null;
        if (currentEval !== chosenStatus || part.source === 'unknown') {
          nextWearKm = calibrateUsedForStatus(
            chosenStatus,
            rangeKm.minKm,
            rangeKm.maxKm,
          );
        }
      }

      let nextLastServiceAt = part.lastServiceAt;
      if (partMeta.intervalMonths !== undefined) {
        const minM = partMeta.intervalMonths;
        const maxM = partMeta.maxIntervalMonths ?? minM;
        const usedM = elapsedMonths(part.lastServiceAt, now);
        const currentMonthEval = evaluateRangeUrgency(usedM, minM, maxM).status;
        if (
          rangeKm === null
            ? currentMonthEval !== chosenStatus || part.source === 'unknown'
            : HEALTH_RANK[currentMonthEval] > HEALTH_RANK[chosenStatus]
        ) {
          const calibratedMonths = calibrateUsedForStatus(chosenStatus, minM, maxM);
          nextLastServiceAt = estimatedDate(now, calibratedMonths);
        }
      }

      return {
        ...part,
        wearKm: nextWearKm,
        lastServiceOdo:
          nextWearKm !== null ? Math.max(0, odo - nextWearKm) : part.lastServiceOdo,
        lastServiceAt: nextLastServiceAt,
        lastCheckOdo: hasCheck ? odo : (part.lastCheckOdo ?? null),
        checkWearKm: hasCheck ? 0 : (part.checkWearKm ?? null),
        inspectedStatus: chosenStatus,
        replaceCount: prevReplaceCount,
        serviceHistory: nextHistory,
        source: part.source === 'unknown' ? 'estimated' : part.source,
      };
    }),
  };
}

export function servicePart(
  state: VehicleMaintenanceState,
  partId: string,
  nowOrAction: Date | 'replace' | 'check' = new Date(),
  maybeNow?: Date,
): VehicleMaintenanceState {
  const action: 'replace' | 'check' =
    typeof nowOrAction === 'string' ? nowOrAction : 'replace';
  const now =
    nowOrAction instanceof Date ? nowOrAction : (maybeNow ?? new Date());
  return logPartMaintenance(state, {
    partId,
    odo: state.odo,
    action,
    status: 'ok',
    now,
  });
}

function pickHigherHealth(a: PartHealth, b: PartHealth): PartHealth {
  return HEALTH_RANK[a] >= HEALTH_RANK[b] ? a : b;
}

function summary(
  part: MaintenancePart,
  state: PartState,
  factors: Pick<VehicleMaintenanceState, 'dustFlood' | 'heavyLoad'>,
  monthlyKm: number,
  now: Date,
): PartSummary {
  const replaceCount = state.replaceCount ?? 0;
  const serviceHistory = (state.serviceHistory ?? []).slice(0, MAX_PART_HISTORY);

  if (part.kind === 'SYMPTOM_ONLY') {
    const symStatus: PartHealth = state.inspectedStatus ?? 'ok';
    return {
      part,
      status: symStatus,
      urgencyPct: state.inspectedStatus ? SYMPTOM_URGENCY_PCT[symStatus] : 0,
      wearKm: null,
      effectiveMinKm: null,
      effectiveMaxKm: null,
      remainingKm: null,
      remainingMaxKm: null,
      remainingMonths: null,
      remainingMaxMonths: null,
      estimatedDaysRemaining: null,
      overKm: 0,
      overMonths: 0,
      checkMilestone: null,
      replaceCount,
      serviceHistory,
      source: 'exact',
      safetyNote: null,
    };
  }

  const rangeKm = effectiveIntervalRangeKm(part, factors);
  const wearKm = rangeKm === null ? null : state.wearKm;

  const minMonths = part.intervalMonths ?? null;
  const maxMonths =
    minMonths === null ? null : (part.maxIntervalMonths ?? minMonths);
  const usedMonths = minMonths === null ? null : elapsedMonths(state.lastServiceAt, now);

  let status: PartHealth = 'ok';
  let urgencyPct = 0;

  if (rangeKm !== null && wearKm !== null) {
    const kmEval = evaluateRangeUrgency(wearKm, rangeKm.minKm, rangeKm.maxKm);
    status = pickHigherHealth(status, kmEval.status);
    urgencyPct = Math.max(urgencyPct, kmEval.pct);
  }

  if (minMonths !== null && maxMonths !== null && usedMonths !== null) {
    const monthEval = evaluateRangeUrgency(usedMonths, minMonths, maxMonths);
    status = pickHigherHealth(status, monthEval.status);
    urgencyPct = Math.max(urgencyPct, monthEval.pct);
  }

  let checkMilestone: CheckMilestoneSummary | null = null;
  if (part.checkIntervalKm !== undefined) {
    const checkMin = part.checkIntervalKm;
    const checkMax = part.checkMaxIntervalKm ?? checkMin;
    const cWear =
      state.checkWearKm !== undefined && state.checkWearKm !== null
        ? state.checkWearKm
        : (wearKm ?? 0);
    const cRem = checkMax - cWear;
    const cOver = cRem < 0 ? Math.round(-cRem) : 0;
    const cEstDays =
      cRem > 0 && monthlyKm > 0
        ? Math.max(1, Math.round((cRem * DAYS_PER_MONTH) / monthlyKm))
        : cRem <= 0
          ? 0
          : null;
    const due = cWear >= checkMin;
    checkMilestone = {
      minKm: checkMin,
      maxKm: checkMax,
      wearKm: Math.round(cWear),
      remainingKm: cRem < 0 ? Math.floor(cRem) : Math.ceil(cRem),
      overKm: cOver,
      estimatedDaysRemaining: cEstDays,
      due,
    };
    if (due && status === 'ok') {
      status = 'warning';
      urgencyPct = Math.max(urgencyPct, 75);
    }
  }

  if (state.source === 'unknown' && status === 'ok') {
    status = 'warning';
    urgencyPct = Math.max(urgencyPct, 55);
  }

  const remainingMinKm =
    rangeKm === null || wearKm === null ? null : rangeKm.minKm - wearKm;
  const remainingMaxKm =
    rangeKm === null || wearKm === null ? null : rangeKm.maxKm - wearKm;

  const remainingMinMonths =
    minMonths === null || usedMonths === null ? null : minMonths - usedMonths;
  const remainingMaxMonths =
    maxMonths === null || usedMonths === null ? null : maxMonths - usedMonths;

  let estimatedDaysRemaining: number | null = null;
  if (status === 'overdue') {
    estimatedDaysRemaining = 0;
  } else {
    const candidates: number[] = [];
    const targetKmLeft =
      remainingMinKm !== null && remainingMinKm > 0
        ? remainingMinKm
        : remainingMaxKm !== null && remainingMaxKm > 0
          ? remainingMaxKm
          : null;
    if (targetKmLeft !== null && monthlyKm > 0) {
      candidates.push(Math.max(1, Math.round((targetKmLeft * DAYS_PER_MONTH) / monthlyKm)));
    }
    const targetMonthsLeft =
      remainingMinMonths !== null && remainingMinMonths > 0
        ? remainingMinMonths
        : remainingMaxMonths !== null && remainingMaxMonths > 0
          ? remainingMaxMonths
          : null;
    if (targetMonthsLeft !== null) {
      candidates.push(Math.max(1, Math.round(targetMonthsLeft * DAYS_PER_MONTH)));
    }
    if (candidates.length > 0) {
      estimatedDaysRemaining = Math.min(...candidates);
    }
  }

  return {
    part,
    status,
    urgencyPct,
    wearKm: wearKm === null ? null : Math.round(wearKm),
    effectiveMinKm: rangeKm?.minKm ?? null,
    effectiveMaxKm: rangeKm?.maxKm ?? null,
    remainingKm:
      remainingMinKm === null
        ? null
        : remainingMinKm < 0
          ? Math.floor(remainingMinKm)
          : Math.ceil(remainingMinKm),
    remainingMaxKm:
      remainingMaxKm === null
        ? null
        : remainingMaxKm < 0
          ? Math.floor(remainingMaxKm)
          : Math.ceil(remainingMaxKm),
    remainingMonths:
      remainingMinMonths === null
        ? null
        : remainingMinMonths < 0
          ? Math.floor(remainingMinMonths)
          : Math.ceil(remainingMinMonths),
    remainingMaxMonths:
      remainingMaxMonths === null
        ? null
        : remainingMaxMonths < 0
          ? Math.floor(remainingMaxMonths)
          : Math.ceil(remainingMaxMonths),
    estimatedDaysRemaining,
    overKm:
      remainingMaxKm !== null && remainingMaxKm < 0
        ? Math.round(-remainingMaxKm)
        : 0,
    overMonths:
      remainingMaxMonths !== null && remainingMaxMonths < 0
        ? Math.floor(-remainingMaxMonths)
        : 0,
    checkMilestone,
    replaceCount,
    serviceHistory,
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
        wearKm:
          part.kind === 'TIME_ONLY' || part.kind === 'SYMPTOM_ONLY'
            ? null
            : Math.round((effectiveIntervalKm(part, state) ?? 0) * 0.5),
        replaceCount: 0,
        serviceHistory: [],
        source: part.kind === 'SYMPTOM_ONLY' ? 'exact' : 'unknown',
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
