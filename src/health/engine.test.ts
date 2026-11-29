import { createHealthItemRecord, calculateBmi, recordPeriodStart, summarizeHealthItem, summarizePeriodCycle } from './engine';
import { validateHealthForm, type HealthForm } from './form';

describe('health engine', () => {
  it('calculates BMI using Asian classification', () => {
    expect(calculateBmi(170, 62)).toEqual({ value: 21.5, category: 'normal' });
  });

  it('uses a safe half-cycle assumption for unknown history', () => {
    const record = createHealthItemRecord('dental', 'unknown', '2026-11-29');
    const summary = summarizeHealthItem(record, '2026-11-29');
    expect(summary.elapsedDays).toBe(90);
    expect(summary.remainingDays).toBe(90);
    expect(summary.status).toBe('warning');
    expect(summary.safetyNote).not.toBeNull();
  });

  it('uses the chosen remembered-time range for an estimated item', () => {
    const record = createHealthItemRecord('toothbrush', 'estimated', '2026-11-29', 2.5);
    expect(record.assumedElapsedMonths).toBe(2.5);
    expect(summarizeHealthItem(record, '2026-11-29').remainingDays).toBe(15);
  });

  it('warns before a due item and marks overdue after its maximum day', () => {
    expect(summarizeHealthItem({ partId: 'toothbrush', source: 'exact', lastDoneDate: '2026-09-10', assumedElapsedMonths: 0, updatedAt: '' }, '2026-11-29').status).toBe('warning');
    const overdue = summarizeHealthItem({ partId: 'deworming', source: 'exact', lastDoneDate: '2026-05-18', assumedElapsedMonths: 0, updatedAt: '' }, '2026-11-29');
    expect(overdue.status).toBe('overdue');
    expect(overdue.remainingDays).toBe(-15);
  });

  it('summarizes upcoming and late period dates', () => {
    expect(summarizePeriodCycle({ lastPeriodStartDate: '2026-11-01', averageCycleDays: 28, historyStartDates: [] }, '2026-11-27')).toMatchObject({ nextPredictedDate: '2026-11-29', daysUntilNext: 2, status: 'upcoming_soon' });
    expect(summarizePeriodCycle({ lastPeriodStartDate: '2026-11-01', averageCycleDays: 28, historyStartDates: [] }, '2026-12-02')).toMatchObject({ daysUntilNext: -3, lateDays: 3, status: 'late' });
  });

  it('learns the average cycle from valid historic intervals', () => {
    expect(recordPeriodStart({ lastPeriodStartDate: '2026-10-30', averageCycleDays: 28, historyStartDates: ['2026-09-01', '2026-09-30', '2026-10-30'] }, '2026-10-30').averageCycleDays).toBe(30);
  });

  it('rejects invalid setup values', () => {
    const form: HealthForm = { gender: 'female', heightCm: '50', weightKg: '500', lastPeriodStartDate: '2026-11-01', averageCycleDays: 15, itemSources: { toothbrush: 'exact', deworming: 'exact', dental: 'exact', general_checkup: 'exact' }, itemElapsedMonths: { toothbrush: 0, deworming: 0, dental: 0, general_checkup: 0 } };
    expect(validateHealthForm(form, '2026-11-29')).toBe('Chiều cao phải nằm trong khoảng 100 cm đến 250 cm.');
  });
});
