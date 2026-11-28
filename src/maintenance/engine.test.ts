import {
  buildInitialPartStates,
  effectiveIntervalKm,
  effectiveUsageLevel,
  getPartSummaries,
  monthlyKmEstimate,
  recordOdo,
  servicePart,
} from './engine';
import type { VehicleMaintenanceState } from './types';

const now = new Date('2026-11-01T00:00:00.000Z');

function configured(): VehicleMaintenanceState {
  return {
    modelId: 'honda-air-blade',
    odo: 10_000,
    dustFlood: 'frequent',
    heavyLoad: 'frequent',
    configuredAt: now.toISOString(),
    lastOdoAt: now.toISOString(),
    odoHistory: [{ odo: 10_000, at: now.toISOString() }],
    defaultMonthlyKm: 1000,
    partStates: buildInitialPartStates(
      'honda-air-blade',
      10_000,
      { ENGINE_OIL: { source: 'exact', lastServiceOdo: 9_000 } },
      1000,
      { dustFlood: 'frequent', heavyLoad: 'frequent' },
      now,
    ),
  };
}

describe('vehicle maintenance engine', () => {
  const oil = {
    id: 'OIL',
    name: 'Oil',
    kind: 'REPLACE_KM' as const,
    intervalKm: 6000,
    severeKm: 3000,
  };

  it('distinguishes learned monthly distance from the configured fallback', () => {
    const learned = monthlyKmEstimate([
      { odo: 1000, at: '2026-01-01T00:00:00.000Z' },
      { odo: 1500, at: '2026-01-08T00:00:00.000Z' },
      { odo: 2000, at: '2026-01-22T00:00:00.000Z' },
    ], 800);
    const fallback = monthlyKmEstimate([
      { odo: 1000, at: '2026-01-01T00:00:00.000Z' },
      { odo: 1500, at: '2026-01-08T00:00:00.000Z' },
      { odo: 2000, at: '2026-01-10T00:00:00.000Z' },
    ], 800);

    expect(learned).toEqual({ value: 1449, learned: true });
    expect(fallback).toEqual({ value: 800, learned: false });
  });

  it('chooses the more severe of the two conditions', () => {
    expect(effectiveUsageLevel({ dustFlood: 'light', heavyLoad: 'frequent' }))
      .toBe('frequent');
  });

  it('uses severe, normal, and middle intervals correctly', () => {
    expect(effectiveIntervalKm(oil, { dustFlood: 'frequent', heavyLoad: 'light' }))
      .toBe(3000);
    expect(effectiveIntervalKm(oil, { dustFlood: 'light', heavyLoad: 'light' }))
      .toBe(6000);
    expect(effectiveIntervalKm(oil, { dustFlood: 'occasional', heavyLoad: 'light' }))
      .toBe(4500);
  });

  it('uses the normal interval when a part has no severe interval', () => {
    expect(effectiveIntervalKm(
      { ...oil, severeKm: undefined },
      { dustFlood: 'frequent', heavyLoad: 'frequent' },
    )).toBe(6000);
  });

  it('clamps estimated wear to the vehicle ODO and retains the selected age range', () => {
    const parts = buildInitialPartStates(
      'honda-air-blade',
      500,
      { ENGINE_OIL: { source: 'estimated', ageRange: 'over-2y' } },
      1000,
      undefined,
      now,
    );
    const oilState = parts.find((part) => part.partId === 'ENGINE_OIL');

    expect(oilState?.wearKm).toBe(500);
    expect(oilState?.lastServiceOdo).toBe(0);
    expect(oilState?.ageRange).toBe('over-2y');
  });

  it.each([
    ['6-12', 9],
    ['1-2y', 18],
    ['over-2y', 30],
  ] as const)('uses the %s age range midpoint', (ageRange, months) => {
    const parts = buildInitialPartStates(
      'honda-air-blade',
      50_000,
      { ENGINE_OIL: { source: 'estimated', ageRange } },
      1000,
      undefined,
      now,
    );
    const oilState = parts.find((part) => part.partId === 'ENGINE_OIL');
    const expectedDate = new Date(now.getTime() - months * (365.25 / 12) * 86_400_000);

    expect(oilState?.lastServiceAt).toBe(expectedDate.toISOString());
    expect(oilState?.ageRange).toBe(ageRange);
  });

  it('estimates an exact-ODO service date from the driven distance', () => {
    const parts = buildInitialPartStates(
      'honda-air-blade',
      10_000,
      { ENGINE_OIL: { source: 'exact', lastServiceOdo: 8_000 } },
      1000,
      undefined,
      now,
    );
    const oilState = parts.find((part) => part.partId === 'ENGINE_OIL');
    const expectedDate = new Date(now.getTime() - 2 * (365.25 / 12) * 86_400_000);

    expect(oilState?.lastServiceAt).toBe(expectedDate.toISOString());
    expect(oilState?.wearKm).toBe(2000);
  });

  it('keeps time-only parts free of ODO wear and records service time', () => {
    const state = configured();
    const coolant = state.partStates.find((part) => part.partId === 'COOLANT');
    const serviced = servicePart(state, 'COOLANT', now);
    const servicedCoolant = serviced.partStates.find((part) => part.partId === 'COOLANT');

    expect(coolant?.wearKm).toBeNull();
    expect(servicedCoolant?.source).toBe('exact');
    expect(servicedCoolant?.wearKm).toBeNull();
    expect(servicedCoolant?.lastServiceAt).toBe(now.toISOString());
  });

  it('reports overdue time-only items in months', () => {
    const state = configured();
    const coolant = {
      ...state,
      partStates: state.partStates.map((part) => part.partId === 'COOLANT'
        ? {
          ...part,
          lastServiceAt: new Date(
            now.getTime() - 24 * (365.25 / 12) * 86_400_000 - 1,
          ).toISOString(),
          source: 'exact' as const,
        }
        : part),
    };
    const summary = getPartSummaries(coolant, now)
      .find((part) => part.part.id === 'COOLANT');

    expect(summary?.status).toBe('overdue');
    expect(summary?.remainingMonths).toBe(-1);
    expect(summary?.remainingKm).toBeNull();
  });

  it('reports full months overdue for time-only items', () => {
    const state = configured();
    const overdue = {
      ...state,
      partStates: state.partStates.map((part) => part.partId === 'COOLANT'
        ? {
          ...part,
          lastServiceAt: new Date(
            now.getTime() - 26 * (365.25 / 12) * 86_400_000,
          ).toISOString(),
          source: 'exact' as const,
        }
        : part),
    };
    const summary = getPartSummaries(overdue, now)
      .find((part) => part.part.id === 'COOLANT');

    expect(summary?.status).toBe('overdue');
    expect(summary?.overMonths).toBe(2);
  });

  it('warns at exactly 450 km remaining and not at 451 km', () => {
    const state = configured();
    const atWarningLimit = {
      ...state,
      partStates: state.partStates.map((part) => part.partId === 'ENGINE_OIL'
        ? { ...part, wearKm: 2550 }
        : part),
    };
    const aboveWarningLimit = {
      ...state,
      partStates: state.partStates.map((part) => part.partId === 'ENGINE_OIL'
        ? { ...part, wearKm: 2549 }
        : part),
    };

    expect(getPartSummaries(atWarningLimit, now)
      .find((part) => part.part.id === 'ENGINE_OIL')?.status).toBe('warning');
    expect(getPartSummaries(aboveWarningLimit, now)
      .find((part) => part.part.id === 'ENGINE_OIL')?.status).toBe('ok');
  });

  it('reports the amount overdue and keeps unknown history marked for attention', () => {
    const state = configured();
    const overdue = {
      ...state,
      partStates: state.partStates.map((part) => part.partId === 'ENGINE_OIL'
        ? { ...part, wearKm: 3001 }
        : part),
    };
    const summaries = getPartSummaries(overdue, now);
    const oilSummary = summaries.find((part) => part.part.id === 'ENGINE_OIL');
    const unknownSummary = summaries.find((part) => part.source === 'unknown');

    expect(oilSummary?.status).toBe('overdue');
    expect(oilSummary?.remainingKm).toBe(-1);
    expect(oilSummary?.overKm).toBe(1);
    expect(unknownSummary?.status).toBe('warning');
    expect(unknownSummary?.safetyNote).toContain('Chưa rõ lịch sử');
  });

  it('records driven distance and does not add a duplicate entry for the same ODO', () => {
    const state = configured();
    const driven = recordOdo(state, 10_100, new Date('2026-11-02T00:00:00.000Z'));
    const afterService = servicePart(driven, 'ENGINE_OIL');
    const sameOdo = recordOdo(
      afterService,
      afterService.odo,
      new Date('2026-11-03T00:00:00.000Z'),
    );

    expect(driven.partStates.find((part) => part.partId === 'ENGINE_OIL')?.wearKm).toBe(1100);
    expect(getPartSummaries(driven, now)
      .find((part) => part.part.id === 'ENGINE_OIL')?.status).toBe('ok');
    expect(getPartSummaries(afterService, now)
      .find((part) => part.part.id === 'ENGINE_OIL')?.status).toBe('ok');
    expect(sameOdo.odoHistory).toHaveLength(afterService.odoHistory.length);
    expect(sameOdo.lastOdoAt).toBe('2026-11-03T00:00:00.000Z');
  });
});
