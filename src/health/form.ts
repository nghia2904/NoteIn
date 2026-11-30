import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { HEALTH_PART_IDS } from './catalog';
import { createHealthItemRecord, localDateKey } from './engine';
import type { Gender, HealthMaintenanceState, HealthRecordSource } from './types';

export interface HealthForm { gender: Gender | null; heightCm: string; weightKg: string; lastPeriodStartDate: string; averageCycleDays: number; itemSources: Record<string, HealthRecordSource>; itemElapsedMonths: Record<string, number>; }
function parseOneDecimal(value: string): number | null { if (!/^\d+(?:\.\d)?$/.test(value.trim())) return null; const number = Number(value); return Number.isFinite(number) ? number : null; }
export function healthToForm(state: HealthMaintenanceState): HealthForm { return { gender: state.gender, heightCm: String(state.heightCm), weightKg: String(state.weightKg), lastPeriodStartDate: state.periodCycle?.lastPeriodStartDate ?? '', averageCycleDays: state.periodCycle?.averageCycleDays ?? 28, itemSources: Object.fromEntries(HEALTH_PART_IDS.map((id) => [id, state.items[id].source])), itemElapsedMonths: Object.fromEntries(HEALTH_PART_IDS.map((id) => [id, state.items[id].assumedElapsedMonths])) }; }
export function validateHealthForm(form: HealthForm, today = localDateKey()): string | null {
  if (form.gender !== 'male' && form.gender !== 'female') return 'Vui lòng chọn giới tính.';
  const heightCm = parseOneDecimal(form.heightCm); if (heightCm === null || heightCm < 100 || heightCm > 250) return 'Chiều cao phải nằm trong khoảng 100 cm đến 250 cm.';
  const weightKg = parseOneDecimal(form.weightKg); if (weightKg === null || weightKg < 25 || weightKg > 300) return 'Cân nặng phải nằm trong khoảng 25 kg đến 300 kg.';
  if (!Number.isInteger(form.averageCycleDays) || form.averageCycleDays < 21 || form.averageCycleDays > 45) return 'Độ dài chu kỳ phải từ 21 đến 45 ngày.';
  if (form.gender === 'female') { if (!/^\d{4}-\d{2}-\d{2}$/.test(form.lastPeriodStartDate)) return 'Vui lòng nhập ngày bắt đầu kỳ gần nhất.'; const parsed = parseISO(form.lastPeriodStartDate); if (!isValid(parsed) || format(parsed, 'yyyy-MM-dd') !== form.lastPeriodStartDate || differenceInCalendarDays(parsed, parseISO(today)) > 0 || differenceInCalendarDays(parseISO(today), parsed) > 90) return 'Ngày bắt đầu kỳ gần nhất không được ở tương lai hoặc quá 90 ngày trước.'; }
  for (const id of HEALTH_PART_IDS) { const source = form.itemSources[id]; if (!['exact', 'estimated', 'unknown'].includes(source)) return 'Vui lòng chọn lịch sử cho đủ các hạng mục sức khỏe.'; if (source === 'estimated' && (!Number.isFinite(form.itemElapsedMonths[id]) || form.itemElapsedMonths[id] <= 0)) return 'Vui lòng chọn khoảng thời gian đã thực hiện.'; }
  return null;
}
export function applyHealthForm(previous: HealthMaintenanceState | null, form: HealthForm, today = localDateKey()): HealthMaintenanceState {
  const validation = validateHealthForm(form, today); if (validation) throw new Error(validation);
  const timestamp = new Date().toISOString(); const gender = form.gender as Gender; const heightCm = Number(form.heightCm); const weightKg = Number(form.weightKg);
  return { gender, heightCm, weightKg, weightHistory: previous?.weightHistory.length ? previous.weightHistory : [{ date: today, weightKg }], items: Object.fromEntries(HEALTH_PART_IDS.map((id) => { const source = form.itemSources[id]; const previousItem = previous?.items[id]; const unchanged = previousItem?.source === source && previousItem.assumedElapsedMonths === form.itemElapsedMonths[id]; return [id, unchanged ? previousItem : createHealthItemRecord(id, source, today, form.itemElapsedMonths[id])]; })) as HealthMaintenanceState['items'], periodCycle: gender === 'female' ? { lastPeriodStartDate: form.lastPeriodStartDate, averageCycleDays: form.averageCycleDays, historyStartDates: previous?.periodCycle?.historyStartDates.length ? previous.periodCycle.historyStartDates : [form.lastPeriodStartDate] } : null, createdAt: previous?.createdAt ?? timestamp, updatedAt: timestamp };
}
