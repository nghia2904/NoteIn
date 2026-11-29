import { getVehicleModel } from './catalog';
import {
  buildInitialPartStates,
  effectiveIntervalKm,
  effectiveUsageLevel,
  evaluateRangeUrgency,
  formatEstimatedTimeFromDays,
  getNextOdoReminderPlan,
  getPartSummaries,
  logPartMaintenance,
  monthlyKmEstimate,
  recordOdo,
  servicePart,
} from './engine';
import type { VehicleMaintenanceState } from './types';

const now = new Date('2026-11-01T00:00:00.000Z');

function configured(): VehicleMaintenanceState {
  return {
    modelId: 'scooter',
    odo: 10_000,
    dustFlood: 'light',
    heavyLoad: 'light',
    configuredAt: now.toISOString(),
    lastOdoAt: now.toISOString(),
    odoHistory: [{ odo: 10_000, at: now.toISOString() }],
    defaultMonthlyKm: 1000,
    remindIntervalKm: 500,
    partStates: buildInitialPartStates(
      'scooter',
      10_000,
      {
        ENGINE_OIL: { source: 'exact', lastServiceOdo: 9_000 },
        GEAR_OIL: { source: 'exact', lastServiceOdo: 7_500 },
        AIR_FILTER: { source: 'exact', lastServiceOdo: 4_500 },
        BATTERY: { source: 'exact', lastServiceOdo: 10_000 },
      },
      1000,
      { dustFlood: 'light', heavyLoad: 'light' },
      now,
    ),
  };
}

describe('vehicle maintenance engine', () => {
  it('includes all 14 scooter items across 4 categories and keeps steering/suspension symptom-only', () => {
    const scooter = getVehicleModel('scooter');
    expect(scooter?.parts).toHaveLength(14);
    expect(scooter?.parts.find((p) => p.id === 'ENGINE_OIL')?.intervalKm).toBe(2000);
    expect(scooter?.parts.find((p) => p.id === 'GEAR_OIL')).toMatchObject({
      intervalKm: 5000,
      maxIntervalKm: 6000,
    });
    expect(scooter?.parts.find((p) => p.id === 'STEERING_SUSPENSION')?.kind).toBe(
      'SYMPTOM_ONLY',
    );
  });

  it('evaluates 4-level urgency bar (Green -> Orange -> Red -> Dark Red) on 5.000–6.000 km range', () => {
    // 2.500 km / 5.000–6.000 km -> Còn ổn (Xanh lá)
    expect(evaluateRangeUrgency(2500, 5000, 6000).status).toBe('ok');
    // 4.600 km (gần 5.000 km) -> Sắp tới mốc (Cam)
    expect(evaluateRangeUrgency(4600, 5000, 6000).status).toBe('warning');
    // 5.700 km (gần 6.000 km) -> Cần bảo dưỡng sớm (Đỏ)
    expect(evaluateRangeUrgency(5700, 5000, 6000).status).toBe('danger');
    // 6.300 km (vượt quá 6.000 km) -> Quá hạn nguy hại (Đỏ đậm)
    expect(evaluateRangeUrgency(6300, 5000, 6000)).toEqual({
      status: 'overdue',
      pct: 100,
    });
  });

  it('supports separate Check/Clean reset vs Full Replacement reset on dual-milestone parts (Air Filter, Spark Plug, Drive Belt)', () => {
    const state = configured();
    // AIR_FILTER was serviced at 4.500 km, current ODO = 10.000 -> wearKm = 5.500 km (past 5.000 km check!)
    const beforeCheck = getPartSummaries(state, now).find(
      (s) => s.part.id === 'AIR_FILTER',
    );
    expect(beforeCheck?.checkMilestone?.due).toBe(true);
    expect(beforeCheck?.status).toBe('warning');

    // Ghi nhận "Vừa kiểm tra/vệ sinh" -> reset checkWearKm về 0, nhưng giữ nguyên wearKm = 5.500 hướng tới mốc thay 10.000–15.000 km
    const afterCheck = servicePart(state, 'AIR_FILTER', 'check', now);
    const checkedSummary = getPartSummaries(afterCheck, now).find(
      (s) => s.part.id === 'AIR_FILTER',
    );
    expect(checkedSummary?.checkMilestone?.wearKm).toBe(0);
    expect(checkedSummary?.checkMilestone?.due).toBe(false);
    expect(checkedSummary?.wearKm).toBe(5500);
    expect(checkedSummary?.status).toBe('ok');

    // Ghi nhận "Vừa thay mới" -> reset cả wearKm và checkWearKm về 0
    const afterReplace = servicePart(afterCheck, 'AIR_FILTER', 'replace', now);
    const replacedSummary = getPartSummaries(afterReplace, now).find(
      (s) => s.part.id === 'AIR_FILTER',
    );
    expect(replacedSummary?.wearKm).toBe(0);
    expect(replacedSummary?.checkMilestone?.wearKm).toBe(0);
  });

  it('learns speed and time per 2000 km from 2 adjacent recent ODO entries and adapts when pace changes', () => {
    const initial = monthlyKmEstimate(
      [{ odo: 12_000, at: '2026-11-01T00:00:00.000Z' }],
      1000,
    );
    expect(initial.learned).toBe(false);
    expect(initial.value).toBe(1000);
    expect(initial.monthsPer2000Km).toBe(2);

    const afterOneMonth = monthlyKmEstimate([
      { odo: 12_000, at: '2026-11-01T00:00:00.000Z' },
      { odo: 13_000, at: '2026-12-01T00:00:00.000Z' },
    ]);
    expect(afterOneMonth.learned).toBe(true);
    expect(afterOneMonth.value).toBe(1000);
    expect(afterOneMonth.monthsPer2000Km).toBe(2);

    const fasterPace = monthlyKmEstimate([
      { odo: 12_000, at: '2026-11-01T00:00:00.000Z' },
      { odo: 13_000, at: '2026-12-01T00:00:00.000Z' },
      { odo: 14_000, at: '2026-12-16T00:00:00.000Z' },
    ]);
    expect(fasterPace.learned).toBe(true);
    expect(fasterPace.value).toBe(2000);
    expect(fasterPace.monthsPer2000Km).toBe(1);
  });

  it('schedules 1st follow-up after 30 days, then dynamically schedules by remindIntervalKm (e.g. 500 km -> 15 days)', () => {
    const t1 = new Date('2026-11-01T08:00:00.000Z');
    const firstPlan = getNextOdoReminderPlan(
      {
        odoHistory: [{ odo: 12_000, at: t1.toISOString() }],
        lastOdoAt: t1.toISOString(),
        defaultMonthlyKm: 1000,
        remindIntervalKm: 500,
      },
      t1,
    );
    expect(firstPlan.mode).toBe('initial-month');
    expect(firstPlan.daysFromLastOdo).toBe(30);

    const t2 = new Date('2026-12-01T08:00:00.000Z');
    const secondPlan = getNextOdoReminderPlan(
      {
        odoHistory: [
          { odo: 12_000, at: t1.toISOString() },
          { odo: 13_000, at: t2.toISOString() },
        ],
        lastOdoAt: t2.toISOString(),
        defaultMonthlyKm: 1000,
        remindIntervalKm: 500,
      },
      t2,
    );
    expect(secondPlan.mode).toBe('learned-distance');
    expect(secondPlan.daysFromLastOdo).toBe(15);
  });

  it('chooses the more severe of the two conditions and scales intervals', () => {
    const oil = {
      id: 'OIL',
      category: 'engine' as const,
      name: 'Oil',
      kind: 'REPLACE_KM' as const,
      intervalKm: 2000,
      severeKm: 1500,
    };
    expect(effectiveUsageLevel({ dustFlood: 'light', heavyLoad: 'frequent' })).toBe(
      'frequent',
    );
    expect(effectiveIntervalKm(oil, { dustFlood: 'frequent', heavyLoad: 'light' })).toBe(
      1500,
    );
    expect(effectiveIntervalKm(oil, { dustFlood: 'light', heavyLoad: 'light' })).toBe(
      2000,
    );
    expect(
      effectiveIntervalKm(oil, { dustFlood: 'occasional', heavyLoad: 'light' }),
    ).toBe(1750);
  });

  it('keeps time-only Battery (24–36 months) free of ODO wear and reports overdue after 36 months', () => {
    const state = configured();
    const battery = state.partStates.find((part) => part.partId === 'BATTERY');
    expect(battery?.wearKm).toBeNull();

    const overdue = {
      ...state,
      partStates: state.partStates.map((part) =>
        part.partId === 'BATTERY'
          ? {
              ...part,
              lastServiceAt: new Date(
                now.getTime() - 38 * 30 * 86_400_000,
              ).toISOString(),
              source: 'exact' as const,
            }
          : part,
      ),
    };
    const summary = getPartSummaries(overdue, now).find(
      (part) => part.part.id === 'BATTERY',
    );

    expect(summary?.status).toBe('overdue');
    expect(summary?.overMonths).toBe(2);
    expect(summary?.remainingKm).toBeNull();
  });

  it('keeps symptom-only Steering & Suspension free of countdowns and overdue warnings', () => {
    const state = configured();
    const driven = recordOdo(state, 50_000, new Date('2027-11-01T00:00:00.000Z'));
    const steering = getPartSummaries(driven, now).find(
      (s) => s.part.id === 'STEERING_SUSPENSION',
    );
    expect(steering?.status).toBe('ok');
    expect(steering?.wearKm).toBeNull();
    expect(steering?.remainingKm).toBeNull();
  });

  it('logs part replacements/checks, updates vehicle ODO, caps history at 3, and tracks all-time replaceCount', () => {
    let state = configured(); // initial GEAR_OIL had exact lastServiceOdo 7500 -> replaceCount = 1

    // Lần 1 kiểm tra GEAR_OIL ở 10.500 km và chọn trạng thái "danger" (Cần làm sớm)
    state = logPartMaintenance(state, {
      partId: 'GEAR_OIL',
      odo: 10_500,
      action: 'check',
      status: 'danger',
      now: new Date('2026-11-10T09:00:00.000Z'),
    });
    expect(state.odo).toBe(10_500);
    // ENGINE_OIL cũng được cộng thêm +500 km (từ 1.000 lên 1.500 km)
    expect(state.partStates.find((p) => p.partId === 'ENGINE_OIL')?.wearKm).toBe(1500);

    let gearSummary = getPartSummaries(state, new Date('2026-11-10T09:00:00.000Z')).find(
      (s) => s.part.id === 'GEAR_OIL',
    );
    expect(gearSummary?.status).toBe('danger');
    expect(gearSummary?.replaceCount).toBe(1); // Kiểm tra không tăng số lần thay mới
    expect(gearSummary?.serviceHistory[0]).toMatchObject({
      odo: 10_500,
      action: 'check',
      status: 'danger',
    });

    // Thực hiện thêm 3 lần thay mới liên tiếp -> replaceCount tăng lên 4, nhưng serviceHistory chỉ giữ tối đa 3 lần gần nhất
    state = logPartMaintenance(state, {
      partId: 'GEAR_OIL',
      odo: 11_000,
      action: 'replace',
      now: new Date('2026-12-01T09:00:00.000Z'),
    });
    state = logPartMaintenance(state, {
      partId: 'GEAR_OIL',
      odo: 16_000,
      action: 'replace',
      now: new Date('2027-04-01T09:00:00.000Z'),
    });
    state = logPartMaintenance(state, {
      partId: 'GEAR_OIL',
      odo: 21_500,
      action: 'replace',
      now: new Date('2027-09-01T09:00:00.000Z'),
    });

    gearSummary = getPartSummaries(state, new Date('2027-09-01T09:00:00.000Z')).find(
      (s) => s.part.id === 'GEAR_OIL',
    );
    expect(state.odo).toBe(21_500);
    expect(gearSummary?.replaceCount).toBe(4);
    expect(gearSummary?.serviceHistory).toHaveLength(3);
    expect(gearSummary?.serviceHistory.map((h) => h.odo)).toEqual([
      21_500,
      16_000,
      11_000,
    ]);
    expect(gearSummary?.status).toBe('ok');
  });

  it('estimates remaining days from speed and formats time strings', () => {
    const state = configured();
    // ENGINE_OIL wearKm = 1000 out of 2000 -> remaining 1000 km at 1000 km/month = 30 days (~1 tháng)
    const oilSummary = getPartSummaries(state, now).find(
      (s) => s.part.id === 'ENGINE_OIL',
    );
    expect(oilSummary?.status).toBe('ok');
    expect(oilSummary?.estimatedDaysRemaining).toBe(30);
    expect(formatEstimatedTimeFromDays(15, 'vi')).toBe('~15 ngày');
    expect(formatEstimatedTimeFromDays(60, 'vi')).toBe('~2 tháng');
  });
});
