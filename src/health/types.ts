export type Gender = 'male' | 'female';
export type HealthPartId = 'toothbrush' | 'deworming' | 'dental' | 'general_checkup';
export type HealthRecordSource = 'exact' | 'estimated' | 'unknown';
export type HealthAgeRange = 'under-1' | '1-3' | '3-6' | 'over-6' | 'unknown';
export type HealthStatus = 'ok' | 'warning' | 'overdue';
export interface WeightEntry { date: string; weightKg: number; }
export interface HealthItemRecord { partId: HealthPartId; source: HealthRecordSource; lastDoneDate: string | null; assumedElapsedMonths: number; updatedAt: string; }
export interface PeriodCycleState { lastPeriodStartDate: string; averageCycleDays: number; historyStartDates: string[]; }
export interface HealthMaintenanceState { gender: Gender; heightCm: number; weightKg: number; weightHistory: WeightEntry[]; items: Record<HealthPartId, HealthItemRecord>; periodCycle: PeriodCycleState | null; createdAt: string; updatedAt: string; }
export interface HealthPartSummary { partId: HealthPartId; name: string; description: string; intervalDays: number; warningDays: number; status: HealthStatus; elapsedDays: number; remainingDays: number; safetyNote: string | null; source: HealthRecordSource; }
export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';
export interface BmiResult { value: number; category: BmiCategory; }
export type CycleStatus = 'normal' | 'upcoming_soon' | 'late';
export interface PeriodCycleSummary { nextPredictedDate: string; daysUntilNext: number; status: CycleStatus; lateDays: number; }
