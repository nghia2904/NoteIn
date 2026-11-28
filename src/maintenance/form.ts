import { getVehicleModel } from './catalog';
import { buildInitialPartStates, recordOdo } from './engine';
import type { ServiceAgeRange, ServiceSource, UsageLevel, VehicleMaintenanceState } from './types';

export type SetupItem = { source: ServiceSource; odo: string; age: ServiceAgeRange };
export type MaintenanceForm = {
  modelId: string;
  odoText: string;
  monthlyKm: string;
  dustFlood: UsageLevel;
  heavyLoad: UsageLevel;
  setup: Record<string, SetupItem>;
};

const AGE_VALUES: ServiceAgeRange[] = ['under-1', '1-3', '3-6', '6-12', '1-2y', 'over-2y', 'unknown'];

const blank = (): SetupItem => ({ source: 'unknown', odo: '', age: 'unknown' });

/** Dữ liệu cũ chưa lưu ageRange thì giữ mặc định '1-3' như trước. */
const storedAge = (age?: ServiceAgeRange): ServiceAgeRange =>
  age && age !== 'unknown' && AGE_VALUES.includes(age) ? age : '1-3';

/** Chỉ nhận số nguyên không âm, không dấu phẩy/chấm; chuỗi rỗng là không hợp lệ (không phải 0). */
export function parseOdo(text: string): number | null {
  const trimmed = text.trim();
  return /^\d{1,7}$/.test(trimmed) ? Number(trimmed) : null;
}

export function maintenanceToForm(state: VehicleMaintenanceState): MaintenanceForm {
  const model = getVehicleModel(state.modelId);
  const setup: Record<string, SetupItem> = {};
  for (const part of model?.parts ?? []) {
    const item = state.partStates.find((value) => value.partId === part.id);
    setup[part.id] = item
      ? {
          source: item.source,
          odo: item.lastServiceOdo === null ? '' : String(item.lastServiceOdo),
          age: item.source === 'estimated' ? storedAge(item.ageRange) : 'unknown',
        }
      : blank();
  }
  return {
    modelId: state.modelId,
    odoText: String(state.odo),
    monthlyKm: String(state.defaultMonthlyKm),
    dustFlood: state.dustFlood,
    heavyLoad: state.heavyLoad,
    setup,
  };
}

export function newMaintenanceForm(modelId: string): MaintenanceForm {
  return { modelId, odoText: '', monthlyKm: '1000', dustFlood: 'light', heavyLoad: 'light', setup: {} };
}

export function removedPartNames(oldState: VehicleMaintenanceState, nextModelId: string): string[] {
  const next = new Set(getVehicleModel(nextModelId)?.parts.map((part) => part.id) ?? []);
  const old = getVehicleModel(oldState.modelId);
  return (old?.parts ?? []).filter((part) => !next.has(part.id)).map((part) => part.name);
}

/** Trả về thông báo lỗi tiếng Việt, hoặc null nếu form hợp lệ. */
export function validateForm(form: MaintenanceForm): string | null {
  const model = getVehicleModel(form.modelId);
  if (!model) return 'Không tìm thấy mẫu xe.';
  const odo = parseOdo(form.odoText);
  if (odo === null) return 'ODO hiện tại phải là số nguyên không âm.';
  const monthlyKm = parseOdo(form.monthlyKm);
  if (monthlyKm === null || monthlyKm < 100) return 'Km/tháng phải là số nguyên từ 100 trở lên.';
  for (const part of model.parts) {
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
  const error = validateForm(form);
  if (error) throw new Error(error);
  const odo = parseOdo(form.odoText) as number;
  const defaultMonthlyKm = parseOdo(form.monthlyKm) as number;

  if (
    previous &&
    previous.modelId === form.modelId &&
    JSON.stringify(maintenanceToForm(previous)) === JSON.stringify(form)
  ) {
    return previous;
  }

  let base: VehicleMaintenanceState | null = null;
  if (previous && keepHistory) {
    if (odo > previous.odo) {
      base = recordOdo(previous, odo, now);
    } else if (odo === previous.odo) {
      base = previous;
    } else {
      // Hạ ODO là sửa nhập sai: lịch sử ODO cũ không còn đúng nên bắt đầu lại.
      base = {
        ...previous,
        odo,
        lastOdoAt: now.toISOString(),
        odoHistory: [{ odo, at: now.toISOString() }],
      };
    }
  }

  const prevForm = previous ? maintenanceToForm(previous) : null;
  const setup = Object.fromEntries(
    Object.entries(form.setup).map(([id, item]) => [
      id,
      { source: item.source, lastServiceOdo: parseOdo(item.odo) ?? undefined, ageRange: item.age },
    ]),
  );
  const built = buildInitialPartStates(form.modelId, odo, setup, defaultMonthlyKm, form, now);
  const retained = new Map((base?.partStates ?? []).map((part) => [part.partId, part]));
  const partStates = built.map((part) => {
    const old = retained.get(part.partId);
    if (!old) return part;
    const changed =
      JSON.stringify(form.setup[part.partId]) !== JSON.stringify(prevForm?.setup[part.partId]);
    return changed ? part : old;
  });

  return {
    modelId: form.modelId,
    odo,
    dustFlood: form.dustFlood,
    heavyLoad: form.heavyLoad,
    configuredAt: previous?.configuredAt ?? now.toISOString(),
    lastOdoAt: base?.lastOdoAt ?? now.toISOString(),
    odoHistory: base ? base.odoHistory : [{ odo, at: now.toISOString() }],
    defaultMonthlyKm,
    partStates,
  };
}
