import {
  applyForm,
  maintenanceToForm,
  parseOdo,
  removedPartNames,
} from './form';
import { buildInitialPartStates, recordOdo } from './engine';
import { getVehicleModel } from './catalog';
import type { VehicleMaintenanceState } from './types';

const now = new Date('2026-01-03T00:00:00.000Z');

const state: VehicleMaintenanceState = {
  modelId: 'scooter',
  odo: 5000,
  dustFlood: 'light',
  heavyLoad: 'occasional',
  configuredAt: '2026-01-01T00:00:00.000Z',
  lastOdoAt: '2026-01-01T00:00:00.000Z',
  odoHistory: [{ odo: 5000, at: '2026-01-01T00:00:00.000Z' }],
  defaultMonthlyKm: 800,
  remindIntervalKm: 500,
  partStates: buildInitialPartStates(
    'scooter',
    5000,
    {},
    800,
    { dustFlood: 'light', heavyLoad: 'occasional' },
    new Date('2026-01-01T00:00:00.000Z'),
  ),
};

test.each([
  ['', null],
  [' 12', null],
  ['12 ', null],
  ['1.2', null],
  ['-1', null],
  ['12x', null],
  ['0', 0],
  ['00500', 500],
])('parseOdo(%j) returns %s', (text, expected) => {
  expect(parseOdo(text)).toBe(expected);
});

test('maps legacy brand/model IDs seamlessly to scooter or underbone', () => {
  expect(getVehicleModel('honda-air-blade')?.id).toBe('scooter');
  expect(getVehicleModel('honda-wave-alpha')?.id).toBe('underbone');
  expect(getVehicleModel('yamaha-sirius')?.id).toBe('underbone');
});

test('reopening form excludes SYMPTOM_ONLY parts and unchanged submit preserves state', () => {
  const form = maintenanceToForm(state);

  expect(form.odoText).toBe('5000');
  expect(form.remindIntervalKm).toBe('500');
  expect(form.setup.STEERING_SUSPENSION).toBeUndefined();
  expect(applyForm(state, form, true, now)).toBe(state);
});

test('legacy estimated state without ageRange falls back to 1–3 months', () => {
  const legacyState = {
    ...state,
    partStates: state.partStates.map((part) =>
      part.partId === 'ENGINE_OIL'
        ? { ...part, source: 'estimated' as const, ageRange: undefined }
        : part,
    ),
  };

  expect(maintenanceToForm(legacyState).setup.ENGINE_OIL.age).toBe('1-3');
});

test('estimated ageRange survives building state and reopening the form', () => {
  const form = maintenanceToForm(state);
  form.setup.ENGINE_OIL = { source: 'estimated', odo: '', age: 'over-2y' };
  form.odoText = '500';

  const next = applyForm(null, form, true, now);
  const oil = next.partStates.find((part) => part.partId === 'ENGINE_OIL');

  expect(oil?.wearKm).toBe(500);
  expect(oil?.ageRange).toBe('over-2y');
  expect(maintenanceToForm(next).setup.ENGINE_OIL.age).toBe('over-2y');
});

test('rejects empty ODO, invalid remindIntervalKm, and estimated history without a selected age range', () => {
  const form = maintenanceToForm(state);
  form.odoText = '';
  expect(() => applyForm(state, form, true, now)).toThrow('Dữ liệu chưa hợp lệ');

  form.odoText = '5000';
  form.remindIntervalKm = '50';
  expect(() => applyForm(state, form, true, now)).toThrow('Dữ liệu chưa hợp lệ');

  form.remindIntervalKm = '500';
  form.setup.ENGINE_OIL = { source: 'estimated', odo: '', age: 'unknown' };
  expect(() => applyForm(state, form, true, now)).toThrow('khoảng thời gian');
});

test('reports removed parts when switching from scooter to underbone and marks new parts unknown', () => {
  const removed = removedPartNames(state, 'underbone');
  expect(removed).toContain('Nhớt hộp số (Nhớt lap)');
  expect(removed).toContain('Vệ sinh nồi (CVT)');
  expect(removed).toContain('Dây curoa');

  const next = applyForm(
    state,
    { ...maintenanceToForm(state), modelId: 'underbone' },
    true,
    now,
  );
  expect(next.partStates.find((part) => part.partId === 'CHAIN_SPROCKET')?.source).toBe(
    'unknown',
  );
});

test('editing one part in the same vehicle type rebuilds only that part', () => {
  const form = maintenanceToForm(state);
  form.setup.ENGINE_OIL = { source: 'exact', odo: '4000', age: 'unknown' };

  const next = applyForm(state, form, true, now);
  const oil = next.partStates.find((part) => part.partId === 'ENGINE_OIL');

  expect(oil?.source).toBe('exact');
  expect(oil?.wearKm).toBe(1000);
  expect(next.partStates.find((part) => part.partId === 'AIR_FILTER')).toEqual(
    state.partStates.find((part) => part.partId === 'AIR_FILTER'),
  );
});

test('increasing ODO adds driven distance to both wearKm and checkWearKm', () => {
  const form = maintenanceToForm(state);
  form.odoText = '6000';

  const next = applyForm(state, form, true, now);

  expect(next.partStates.find((part) => part.partId === 'AIR_FILTER')?.wearKm).toBe(
    (state.partStates.find((part) => part.partId === 'AIR_FILTER')?.wearKm ?? 0) + 1000,
  );
  expect(next.partStates.find((part) => part.partId === 'AIR_FILTER')?.checkWearKm).toBe(
    (state.partStates.find((part) => part.partId === 'AIR_FILTER')?.checkWearKm ?? 0) +
      1000,
  );
});

test('lowering ODO resets history and recalculates known service wear', () => {
  const withHistory = recordOdo(
    state,
    6000,
    new Date('2026-01-02T00:00:00.000Z'),
  );
  const form = maintenanceToForm(withHistory);
  form.odoText = '4500';

  const next = applyForm(withHistory, form, true, now);

  expect(next.odo).toBe(4500);
  expect(next.odoHistory).toEqual([{ odo: 4500, at: now.toISOString() }]);
  expect(next.lastOdoAt).toBe(now.toISOString());
});
