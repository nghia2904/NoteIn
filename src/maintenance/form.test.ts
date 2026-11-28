import { applyForm, maintenanceToForm, newMaintenanceForm, parseOdo, removedPartNames, validateForm } from './form';
import { buildInitialPartStates, servicePart } from './engine';
import type { VehicleMaintenanceState } from './types';

const state: VehicleMaintenanceState = {
  modelId: 'honda-air-blade',
  odo: 5000,
  dustFlood: 'light',
  heavyLoad: 'occasional',
  configuredAt: '2026-01-01T00:00:00.000Z',
  lastOdoAt: '2026-01-01T00:00:00.000Z',
  odoHistory: [{ odo: 5000, at: '2026-01-01T00:00:00.000Z' }],
  defaultMonthlyKm: 800,
  partStates: buildInitialPartStates(
    'honda-air-blade',
    5000,
    {},
    800,
    { dustFlood: 'light', heavyLoad: 'occasional' },
    new Date('2026-01-01T00:00:00.000Z'),
  ),
};

test('reopening form reflects saved state and unchanged submit preserves it', () => {
  const form = maintenanceToForm(state);
  expect(form.odoText).toBe('5000');
  expect(applyForm(state, form, true)).toBe(state);
});

test('reports removed parts and marks new parts unknown', () => {
  expect(removedPartNames(state, 'honda-wave-alpha')).toContain('Dung dịch làm mát');
  const next = applyForm(state, { ...maintenanceToForm(state), modelId: 'yamaha-exciter-155' }, true);
  expect(next.partStates.find((part) => part.partId === 'CHAIN_SPROCKET')?.source).toBe('unknown');
});

test('editing one part in the same model rebuilds only that part', () => {
  const form = maintenanceToForm(state);
  form.setup.ENGINE_OIL = { source: 'exact', odo: '4000', age: 'unknown' };
  const next = applyForm(state, form, true);
  const oil = next.partStates.find((part) => part.partId === 'ENGINE_OIL');
  expect(oil?.source).toBe('exact');
  expect(oil?.wearKm).toBe(1000);
  expect(next.partStates.find((part) => part.partId === 'AIR_FILTER')).toEqual(
    state.partStates.find((part) => part.partId === 'AIR_FILTER'),
  );
});

test('increasing ODO adds the driven distance to retained part wear', () => {
  const form = maintenanceToForm(state);
  form.odoText = '6000';
  const next = applyForm(state, form, true);
  expect(next.partStates.find((part) => part.partId === 'AIR_FILTER')?.wearKm).toBe(
    (state.partStates.find((part) => part.partId === 'AIR_FILTER')?.wearKm ?? 0) + 1000,
  );
  expect(next.odoHistory[next.odoHistory.length - 1]?.odo).toBe(6000);
});

test('parseOdo accepts only plain non-negative integers', () => {
  expect(parseOdo('12000')).toBe(12000);
  expect(parseOdo(' 0 ')).toBe(0);
  expect(parseOdo('')).toBeNull();
  expect(parseOdo('12.5')).toBeNull();
  expect(parseOdo('12,000')).toBeNull();
  expect(parseOdo('-5')).toBeNull();
});

test('validateForm rejects an empty ODO, an unchosen age and a service ODO above the current ODO', () => {
  const form = maintenanceToForm(state);
  expect(validateForm(form)).toBeNull();
  expect(validateForm({ ...form, odoText: '' })).not.toBeNull();
  expect(
    validateForm({ ...form, setup: { ...form.setup, ENGINE_OIL: { source: 'estimated', odo: '', age: 'unknown' } } }),
  ).toContain('Nhớt máy');
  expect(
    validateForm({ ...form, setup: { ...form.setup, ENGINE_OIL: { source: 'exact', odo: '5001', age: 'unknown' } } }),
  ).toContain('Nhớt máy');
});

test('applyForm throws on an invalid form instead of saving ODO 0', () => {
  expect(() => applyForm(null, newMaintenanceForm('honda-air-blade'), true)).toThrow();
});

test('lowering the ODO corrects it and restarts the ODO history', () => {
  const form = maintenanceToForm(state);
  form.odoText = '4000';
  const next = applyForm(state, form, true, new Date('2026-02-01T00:00:00.000Z'));
  expect(next.odo).toBe(4000);
  expect(next.odoHistory).toEqual([{ odo: 4000, at: '2026-02-01T00:00:00.000Z' }]);
  expect(next.partStates.find((part) => part.partId === 'AIR_FILTER')).toEqual(
    state.partStates.find((part) => part.partId === 'AIR_FILTER'),
  );
});

test('keeps the chosen age range when the form is reopened', () => {
  const form = maintenanceToForm(state);
  form.setup.ENGINE_OIL = { source: 'estimated', odo: '', age: '6-12' };
  const next = applyForm(state, form, true);
  expect(maintenanceToForm(next).setup.ENGINE_OIL.age).toBe('6-12');
  expect(applyForm(next, maintenanceToForm(next), true)).toBe(next);
});

test('a serviced time-only part survives reopening the form unchanged', () => {
  const serviced = servicePart(state, 'COOLANT');
  expect(applyForm(serviced, maintenanceToForm(serviced), true)).toBe(serviced);
});
