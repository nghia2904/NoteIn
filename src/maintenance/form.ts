import { getVehicleModel } from './catalog';
import {
  buildInitialPartStates,
  DEFAULT_REMIND_INTERVAL_KM,
  FALLBACK_MONTHLY_KM,
  recordOdo,
  type PartSetupInput,
} from './engine';
import type {
  ServiceAgeRange,
  ServiceSource,
  UsageLevel,
  VehicleMaintenanceState,
} from './types';

export type SetupItem = {
  source: ServiceSource;
  odo: string;
  age: ServiceAgeRange;
};

export type MaintenanceForm = {
  modelId: string;
  odoText: string;
  monthlyKm?: string;
  remindIntervalKm?: string;
  dustFlood: UsageLevel;
  heavyLoad: UsageLevel;
  setup: Record<string, SetupItem>;
};

const blank = (): SetupItem => ({ source: 'unknown', odo: '', age: 'unknown' });
const AGE_VALUES: ServiceAgeRange[] = [
  'under-1',
  '1-3',
  '3-6',
  '6-12',
  '1-2y',
  'over-2y',
  'unknown',
];

const storedAge = (age?: ServiceAgeRange): ServiceAgeRange =>
  age && age !== 'unknown' && AGE_VALUES.includes(age) ? age : '1-3';

export function parseOdo(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}

export function maintenanceToForm(state: VehicleMaintenanceState): MaintenanceForm {
  const model = getVehicleModel(state.modelId);
  const setup = Object.fromEntries(
    (model?.parts ?? [])
      .filter((part) => part.kind !== 'SYMPTOM_ONLY')
      .map((part) => {
        const item = state.partStates.find((value) => value.partId === part.id);
        if (!item) return [part.id, blank()];
        return [
          part.id,
          {
            source: item.source,
            odo: item.lastServiceOdo === null ? '' : String(item.lastServiceOdo),
            age: item.source === 'estimated' ? storedAge(item.ageRange) : 'unknown',
          },
        ];
      }),
  );
  return {
    modelId: model?.id ?? state.modelId,
    odoText: String(state.odo),
    monthlyKm: String(state.defaultMonthlyKm ?? FALLBACK_MONTHLY_KM),
    remindIntervalKm: String(state.remindIntervalKm ?? DEFAULT_REMIND_INTERVAL_KM),
    dustFlood: state.dustFlood,
    heavyLoad: state.heavyLoad,
    setup,
  };
}

export function newMaintenanceForm(modelId = 'scooter'): MaintenanceForm {
  const model = getVehicleModel(modelId);
  return {
    modelId: model?.id ?? 'scooter',
    odoText: '',
    monthlyKm: String(FALLBACK_MONTHLY_KM),
    remindIntervalKm: String(DEFAULT_REMIND_INTERVAL_KM),
    dustFlood: 'light',
    heavyLoad: 'light',
    setup: {},
  };
}

export function removedPartNames(
  oldState: VehicleMaintenanceState,
  nextModelId: string,
): string[] {
  const nextPartIds = new Set(
    getVehicleModel(nextModelId)?.parts.map((part) => part.id) ?? [],
  );
  const oldModel = getVehicleModel(oldState.modelId);
  return (oldModel?.parts ?? [])
    .filter((part) => part.kind !== 'SYMPTOM_ONLY' && !nextPartIds.has(part.id))
    .map((part) => part.name);
}

export function validateForm(form: MaintenanceForm): string | null {
  const model = getVehicleModel(form.modelId);
  if (!model) return 'Không tìm thấy loại xe.';
  const odo = parseOdo(form.odoText);
  if (odo === null) return 'ODO hiện tại phải là số nguyên không âm.';
  const monthlyKmText = form.monthlyKm ?? String(FALLBACK_MONTHLY_KM);
  const monthlyKm = parseOdo(monthlyKmText);
  if (monthlyKm === null || monthlyKm < 100) {
    return 'Km/tháng phải là số nguyên từ 100 trở lên.';
  }
  const remindText = form.remindIntervalKm ?? String(DEFAULT_REMIND_INTERVAL_KM);
  const remindKm = parseOdo(remindText);
  if (remindKm === null || remindKm < 100) {
    return 'Mốc km nhắc hẹn phải là số nguyên từ 100 km trở lên.';
  }
  for (const part of model.parts) {
    if (part.kind === 'SYMPTOM_ONLY') continue;
    const item = form.setup[part.id] ?? blank();
    if (item.source === 'exact' && part.kind !== 'TIME_ONLY') {
      const lastServiceOdo = parseOdo(item.odo);
      if (lastServiceOdo === null || lastServiceOdo > odo) {
        return `${part.name}: ODO bảo dưỡng phải là số từ 0 đến ODO hiện tại.`;
      }
    }
    if (item.source === 'estimated' && item.age === 'unknown') {
      return `${part.name}: hãy chọn khoảng thời gian đã bảo dưỡng.`;
    }
  }
  return null;
}

export function applyForm(
  previous: VehicleMaintenanceState | null,
  form: MaintenanceForm,
  keepHistory: boolean,
  now = new Date(),
): VehicleMaintenanceState {
  const model = getVehicleModel(form.modelId);
  const odo = parseOdo(form.odoText);
  const defaultMonthlyKm = parseOdo(form.monthlyKm ?? String(FALLBACK_MONTHLY_KM));
  const remindIntervalKm = parseOdo(
    form.remindIntervalKm ?? String(DEFAULT_REMIND_INTERVAL_KM),
  );
  if (
    odo === null ||
    defaultMonthlyKm === null ||
    defaultMonthlyKm < 100 ||
    remindIntervalKm === null ||
    remindIntervalKm < 100
  ) {
    throw new Error('Dữ liệu chưa hợp lệ.');
  }
  const error = validateForm(form);
  if (error || !model) throw new Error(error ?? 'Không tìm thấy loại xe.');

  const cleanSetup = Object.fromEntries(
    model.parts
      .filter((part) => part.kind !== 'SYMPTOM_ONLY')
      .map((part) => [part.id, form.setup[part.id] ?? blank()]),
  );

  const normalizedForm: MaintenanceForm = {
    ...form,
    modelId: model.id,
    monthlyKm: String(defaultMonthlyKm),
    remindIntervalKm: String(remindIntervalKm),
    setup: cleanSetup,
  };

  if (
    previous &&
    getVehicleModel(previous.modelId)?.id === model.id &&
    JSON.stringify(maintenanceToForm(previous)) === JSON.stringify(normalizedForm)
  ) {
    return previous;
  }

  let base: VehicleMaintenanceState | null = null;
  if (previous && keepHistory) {
    if (odo > previous.odo) {
      base = recordOdo(previous, odo, now);
    } else if (odo < previous.odo) {
      const timestamp = now.toISOString();
      base = {
        ...previous,
        odo,
        lastOdoAt: timestamp,
        odoHistory: [{ odo, at: timestamp }],
        partStates: previous.partStates.map((part) => ({
          ...part,
          wearKm:
            part.lastServiceOdo === null || part.wearKm === null
              ? part.wearKm
              : Math.max(0, odo - part.lastServiceOdo),
          checkWearKm:
            part.lastCheckOdo === undefined ||
            part.lastCheckOdo === null ||
            part.checkWearKm === undefined ||
            part.checkWearKm === null
              ? part.checkWearKm
              : Math.max(0, odo - part.lastCheckOdo),
        })),
      };
    } else {
      base = previous;
    }
  }

  const prevForm = previous ? maintenanceToForm(previous) : null;
  const setup: Record<string, PartSetupInput> = Object.fromEntries(
    Object.entries(cleanSetup).map(([id, item]) => [
      id,
      {
        source: item.source,
        lastServiceOdo: item.source === 'exact' ? parseOdo(item.odo) ?? undefined : undefined,
        ageRange: item.age,
      },
    ]),
  );
  const built = buildInitialPartStates(
    model.id,
    odo,
    setup,
    defaultMonthlyKm,
    form,
    now,
  );
  const retained = new Map((base?.partStates ?? []).map((part) => [part.partId, part]));
  const partStates = built.map((part) => {
    const old = retained.get(part.partId);
    if (!old) return part;
    const changed =
      JSON.stringify(cleanSetup[part.partId]) !== JSON.stringify(prevForm?.setup[part.partId]);
    return changed ? part : old;
  });

  return {
    modelId: model.id,
    odo,
    dustFlood: form.dustFlood,
    heavyLoad: form.heavyLoad,
    configuredAt: previous?.configuredAt ?? now.toISOString(),
    lastOdoAt: base?.lastOdoAt ?? now.toISOString(),
    odoHistory: base?.odoHistory ?? [{ odo, at: now.toISOString() }],
    defaultMonthlyKm,
    remindIntervalKm,
    partStates,
  };
}
