import {
  buildInitialPartStates,
  effectiveIntervalKm,
  effectiveUsageLevel,
  getPartSummaries,
  monthlyKmEstimate,
  recordOdo,
  servicePart,
  type PartSetupInput,
} from './engine';
import type { VehicleMaintenanceState } from './types';

const MONTH_MS = (365.25 / 12) * 24 * 60 * 60 * 1000;
const now = new Date('2026-11-01T00:00:00.000Z');

function configured(
  level: 'light' | 'frequent' = 'frequent',
  setup: Record<string, PartSetupInput> = { ENGINE_OIL: { source: 'exact', lastServiceOdo: 9_000 } },
): VehicleMaintenanceState {
  const factors = { dustFlood: level, heavyLoad: level };
  return {
    modelId: 'honda-air-blade',
    odo: 10_000,
    ...factors,
    configuredAt: now.toISOString(),
    lastOdoAt: now.toISOString(),
    odoHistory: [{ odo: 10_000, at: now.toISOString() }],
    defaultMonthlyKm: 1000,
    partStates: buildInitialPartStates('honda-air-blade', 10_000, setup, 1000, factors, now),
  };
}

const summaryOf = (state: VehicleMaintenanceState, partId: string, at = now) =>
  getPartSummaries(state, at).find((item) => item.part.id === partId);

const withWear = (state: VehicleMaintenanceState, partId: string, wearKm: number) => ({
  ...state,
  partStates: state.partStates.map((part) => (part.partId === partId ? { ...part, wearKm } : part)),
});

describe('vehicle maintenance engine', () => {
  const oil = { id: 'OIL', name: 'Oil', kind: 'REPLACE_KM' as const, intervalKm: 6000, severeKm: 3000 };

  it('chooses the more severe of the two conditions', () =>
    expect(effectiveUsageLevel({ dustFlood: 'light', heavyLoad: 'frequent' })).toBe('frequent'));

  it('uses severe, normal, and middle intervals correctly', () => {
    expect(effectiveIntervalKm(oil, { dustFlood: 'frequent', heavyLoad: 'light' })).toBe(3000);
    expect(effectiveIntervalKm(oil, { dustFlood: 'light', heavyLoad: 'light' })).toBe(6000);
    expect(effectiveIntervalKm(oil, { dustFlood: 'occasional', heavyLoad: 'light' })).toBe(4500);
  });

  it('uses normal interval when a part has no severe interval', () =>
    expect(
      effectiveIntervalKm({ ...oil, severeKm: undefined }, { dustFlood: 'frequent', heavyLoad: 'frequent' }),
    ).toBe(6000));

  it('records actual odo distance and resets after service', () => {
    const later = new Date('2026-11-02T00:00:00.000Z');
    const state = recordOdo(configured(), 10_100, later);
    expect(state.partStates.find((part) => part.partId === 'ENGINE_OIL')?.wearKm).toBe(1100);
    expect(summaryOf(state, 'ENGINE_OIL', later)?.status).toBe('ok');
    const serviced = servicePart(state, 'ENGINE_OIL', later);
    expect(serviced.partStates.find((part) => part.partId === 'ENGINE_OIL')?.wearKm).toBe(0);
    expect(summaryOf(serviced, 'ENGINE_OIL', later)?.status).toBe('ok');
  });

  it('does not add a duplicate history entry for the same ODO and rejects a lower one', () => {
    const later = new Date('2026-11-02T00:00:00.000Z');
    const same = recordOdo(configured(), 10_000, later);
    expect(same.odoHistory).toHaveLength(1);
    expect(same.lastOdoAt).toBe(later.toISOString());
    expect(() => recordOdo(configured(), 9_999, later)).toThrow();
  });

  it('estimates the service date from the km driven since an exact service', () => {
    const oilState = configured('light').partStates.find((part) => part.partId === 'ENGINE_OIL');
    expect(oilState?.lastServiceOdo).toBe(9_000);
    expect(oilState?.wearKm).toBe(1_000);
    expect(oilState?.lastServiceAt).toBe(new Date(now.getTime() - MONTH_MS).toISOString());
  });

  it('never lets estimated wear exceed the odometer', () => {
    const states = buildInitialPartStates(
      'honda-air-blade',
      500,
      { ENGINE_OIL: { source: 'estimated', ageRange: 'over-2y' } },
      1000,
      { dustFlood: 'light', heavyLoad: 'light' },
      now,
    );
    expect(states.find((part) => part.partId === 'ENGINE_OIL')).toMatchObject({
      lastServiceOdo: 0,
      wearKm: 500,
      source: 'estimated',
      ageRange: 'over-2y',
    });
  });

  it('keeps time-only parts out of km tracking', () => {
    const states = buildInitialPartStates(
      'honda-air-blade',
      10_000,
      { COOLANT: { source: 'estimated', ageRange: '1-2y' } },
      1000,
      { dustFlood: 'light', heavyLoad: 'light' },
      now,
    );
    expect(states.find((part) => part.partId === 'COOLANT')).toMatchObject({
      lastServiceOdo: null,
      wearKm: null,
    });
  });

  it('treats unknown history as a warning at half the interval, not as freshly serviced', () => {
    const air = summaryOf(configured('light'), 'AIR_FILTER');
    expect(air?.source).toBe('unknown');
    expect(air?.status).toBe('warning');
    expect(air?.remainingKm).toBe(9_000);
  });

  it('switches status at the 450 km warning line and at the due line', () => {
    const base = configured('light');
    expect(summaryOf(withWear(base, 'ENGINE_OIL', 5_549), 'ENGINE_OIL')?.status).toBe('ok');
    expect(summaryOf(withWear(base, 'ENGINE_OIL', 5_551), 'ENGINE_OIL')?.status).toBe('warning');
    const due = summaryOf(withWear(base, 'ENGINE_OIL', 6_000), 'ENGINE_OIL');
    expect(due?.status).toBe('overdue');
    expect(due?.overKm).toBe(0);
    const over = summaryOf(withWear(base, 'ENGINE_OIL', 6_100), 'ENGINE_OIL');
    expect(over?.status).toBe('overdue');
    expect(over?.remainingKm).toBe(0);
    expect(over?.overKm).toBe(100);
  });

  it('reports a time-only part past its interval as overdue with the months exceeded', () => {
    const state = configured('light', { COOLANT: { source: 'estimated', ageRange: 'over-2y' } });
    const coolant = summaryOf(state, 'COOLANT');
    expect(coolant?.status).toBe('overdue');
    expect(coolant?.remainingKm).toBeNull();
    expect(coolant?.remainingMonths).toBe(0);
    expect(coolant?.overMonths).toBe(6);
  });

  it('only reports a learned monthly rate with enough history over enough days', () => {
    const enough = monthlyKmEstimate(
      [
        { odo: 0, at: '2026-01-01T00:00:00.000Z' },
        { odo: 500, at: '2026-01-15T00:00:00.000Z' },
        { odo: 1000, at: '2026-01-31T00:00:00.000Z' },
      ],
      800,
    );
    expect(enough).toEqual({ value: 1015, learned: true });
    const tooShort = monthlyKmEstimate(
      [
        { odo: 0, at: '2026-01-01T00:00:00.000Z' },
        { odo: 10, at: '2026-01-02T00:00:00.000Z' },
        { odo: 20, at: '2026-01-05T00:00:00.000Z' },
      ],
      800,
    );
    expect(tooShort).toEqual({ value: 800, learned: false });
  });
});
