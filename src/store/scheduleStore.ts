import { format, isValid, parseISO } from 'date-fns';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { initialDailies, initialEvents } from '../data/mock';
import { type Language, localizeDailies, localizeEvents } from '../i18n/translations';
import type { DailyTemplate, EventItem } from '../types/schedule';
import type { VehicleMaintenanceState } from '../maintenance/types';
import { getVehicleModel } from '../maintenance/catalog';
import { HEALTH_PART_IDS } from '../health/catalog';
import { createHealthItemRecord, localDateKey } from '../health/engine';
import type { HealthMaintenanceState, HealthPartId, HealthRecordSource } from '../health/types';
import { HOME_ITEM_IDS } from '../home/catalog';
import { createHomeItemState, localHomeDateKey } from '../home/engine';
import type { HomeItemId, HomeMaintenanceState, HomeRecordSource, HomeStatus } from '../home/types';
import { EXPENSE_PRESET_IDS, MANUAL_CATEGORY_IDS } from '../expenses/catalog';
import { emptyMonthlyExpensesState } from '../expenses/engine';
import type {
  ExpensePresetId,
  ExpenseTransaction,
  ManualCategoryId,
  MonthlyExpenseItem,
  MonthlyExpensesState,
} from '../expenses/types';

export type ThemeMode = 'light' | 'dark';
export type LockScreenLayout = 'single' | 'compact';
export type LockScreenTransparency = 'ultra' | 'glass' | 'frosted';

const memoryFallback = new Map<string, string>();

const browserLocalStorage: StateStorage = {
  getItem: (name: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(name);
      }
    } catch {
      // Ignore storage access errors
    }
    return memoryFallback.get(name) ?? null;
  },
  setItem: (name: string, value: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(name, value);
        return;
      }
    } catch {
      // Ignore storage quota/access errors
    }
    memoryFallback.set(name, value);
  },
  removeItem: (name: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(name);
        return;
      }
    } catch {
      // Ignore
    }
    memoryFallback.delete(name);
  },
};

const storage: StateStorage = Platform.OS === 'web' ? browserLocalStorage : AsyncStorage;
function validDate(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function validLocalDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, 'yyyy-MM-dd') === value;
}
function hydrateHealthState(value: unknown): HealthMaintenanceState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<HealthMaintenanceState>;
  if ((raw.gender !== 'male' && raw.gender !== 'female')
    || typeof raw.heightCm !== 'number' || raw.heightCm < 100 || raw.heightCm > 250
    || typeof raw.weightKg !== 'number' || raw.weightKg < 25 || raw.weightKg > 300) return null;
  const today = localDateKey();
  const items = Object.fromEntries(HEALTH_PART_IDS.map((id) => {
    const item = raw.items?.[id] as Partial<HealthMaintenanceState['items'][HealthPartId]> | undefined;
    const source: HealthRecordSource = item?.source === 'exact' || item?.source === 'estimated' || item?.source === 'unknown' ? item.source : 'unknown';
    const fallback = createHealthItemRecord(id, source, today);
    return [id, {
      ...fallback,
      source,
      lastDoneDate: validLocalDate(item?.lastDoneDate) ? item.lastDoneDate : fallback.lastDoneDate,
      assumedElapsedMonths: typeof item?.assumedElapsedMonths === 'number' && item.assumedElapsedMonths >= 0 ? item.assumedElapsedMonths : fallback.assumedElapsedMonths,
      updatedAt: validDate(item?.updatedAt) ? item.updatedAt : fallback.updatedAt,
    }];
  })) as HealthMaintenanceState['items'];
  const rawCycle = raw.periodCycle;
  const periodCycle = raw.gender === 'female' && rawCycle
    && validLocalDate(rawCycle.lastPeriodStartDate)
    && Number.isInteger(rawCycle.averageCycleDays)
    && rawCycle.averageCycleDays >= 21 && rawCycle.averageCycleDays <= 45
    ? {
      lastPeriodStartDate: rawCycle.lastPeriodStartDate,
      averageCycleDays: rawCycle.averageCycleDays,
      historyStartDates: Array.isArray(rawCycle.historyStartDates)
        ? [...new Set(rawCycle.historyStartDates.filter(validLocalDate))].sort().slice(-12)
        : [rawCycle.lastPeriodStartDate],
    }
    : raw.gender === 'female' ? { lastPeriodStartDate: today, averageCycleDays: 28, historyStartDates: [today] } : null;
  const weightHistory = Array.isArray(raw.weightHistory)
    ? raw.weightHistory.filter((entry): entry is { date: string; weightKg: number } => !!entry && validLocalDate(entry.date) && typeof entry.weightKg === 'number' && entry.weightKg >= 25 && entry.weightKg <= 300)
    : [];
  const normalizedWeights = Object.values(Object.fromEntries(weightHistory.map((entry) => [entry.date, entry]))).sort((a, b) => a.date.localeCompare(b.date)).slice(-36);
  return { gender: raw.gender, heightCm: Math.round(raw.heightCm * 10) / 10, weightKg: Math.round(raw.weightKg * 10) / 10, weightHistory: normalizedWeights.length ? normalizedWeights : [{ date: today, weightKg: Math.round(raw.weightKg * 10) / 10 }], items, periodCycle, createdAt: validDate(raw.createdAt) ? raw.createdAt : new Date().toISOString(), updatedAt: validDate(raw.updatedAt) ? raw.updatedAt : new Date().toISOString() };
}
function sanitizeMaintenance(value: unknown): VehicleMaintenanceState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<VehicleMaintenanceState>;
  const model = typeof raw.modelId === 'string' ? getVehicleModel(raw.modelId) : undefined;
  const odo = typeof raw.odo === 'number' ? raw.odo : -1;
  const defaultMonthlyKm = typeof raw.defaultMonthlyKm === 'number' ? raw.defaultMonthlyKm : 1000;
  const remindIntervalKm = typeof raw.remindIntervalKm === 'number' ? raw.remindIntervalKm : 500;
  if (!model || !Number.isInteger(odo) || odo < 0) return null;
  const levels = new Set(['light', 'occasional', 'frequent']);
  const level = (value: unknown) => levels.has(value as string) ? value as VehicleMaintenanceState['dustFlood'] : 'light';
  const validIds = new Set(model.parts.map((part) => part.id));
  const validStatuses = new Set(['ok', 'warning', 'danger', 'overdue']);
  const partStates = Array.isArray(raw.partStates) ? raw.partStates.filter((part): part is VehicleMaintenanceState['partStates'][number] => !!part && typeof part === 'object' && typeof (part as { partId?: unknown }).partId === 'string' && validIds.has((part as { partId: string }).partId) && ['exact', 'estimated', 'unknown'].includes((part as { source?: string }).source ?? '') && ((part as { wearKm?: unknown }).wearKm === null || (typeof (part as { wearKm?: unknown }).wearKm === 'number' && Number.isFinite((part as { wearKm: number }).wearKm)))).map((part) => ({
    ...part,
    lastServiceAt: validDate(part.lastServiceAt) ? part.lastServiceAt : null,
    lastServiceOdo: Number.isInteger(part.lastServiceOdo) ? part.lastServiceOdo : null,
    lastCheckOdo: Number.isInteger(part.lastCheckOdo) ? part.lastCheckOdo : null,
    checkWearKm: typeof part.checkWearKm === 'number' && Number.isFinite(part.checkWearKm) ? part.checkWearKm : null,
    inspectedStatus: validStatuses.has(part.inspectedStatus as string) ? part.inspectedStatus : null,
    replaceCount: typeof part.replaceCount === 'number' && Number.isInteger(part.replaceCount) && part.replaceCount >= 0 ? part.replaceCount : 0,
    serviceHistory: Array.isArray(part.serviceHistory)
      ? part.serviceHistory
          .filter(
            (rec): rec is NonNullable<VehicleMaintenanceState['partStates'][number]['serviceHistory']>[number] =>
              !!rec &&
              typeof rec === 'object' &&
              validDate(rec.at) &&
              typeof rec.odo === 'number' &&
              Number.isInteger(rec.odo) &&
              rec.odo >= 0 &&
              (rec.action === 'replace' || rec.action === 'check') &&
              validStatuses.has(rec.status),
          )
          .slice(0, 3)
      : [],
  })) : [];
  return { modelId: model.id, odo, dustFlood: level(raw.dustFlood), heavyLoad: level(raw.heavyLoad), configuredAt: validDate(raw.configuredAt) ? raw.configuredAt : new Date(0).toISOString(), lastOdoAt: validDate(raw.lastOdoAt) ? raw.lastOdoAt : new Date(0).toISOString(), odoHistory: Array.isArray(raw.odoHistory) ? raw.odoHistory.filter((entry): entry is { odo: number; at: string } => !!entry && typeof entry.odo === 'number' && Number.isInteger(entry.odo) && entry.odo >= 0 && validDate(entry.at)) : [], defaultMonthlyKm: Number.isInteger(defaultMonthlyKm) && defaultMonthlyKm >= 100 ? defaultMonthlyKm : 1000, remindIntervalKm: Number.isInteger(remindIntervalKm) && remindIntervalKm >= 100 ? remindIntervalKm : 500, partStates };
}

function sanitizeHomeMaintenance(value: unknown): HomeMaintenanceState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<HomeMaintenanceState>;
  if (!raw.items || typeof raw.items !== 'object') return null;
  const today = localHomeDateKey();
  const validSources = new Set<HomeRecordSource>(['exact', 'estimated', 'unknown']);
  const validStatuses = new Set<HomeStatus>(['ok', 'warning', 'danger', 'overdue']);
  const rawItems = raw.items as Partial<Record<HomeItemId, HomeMaintenanceState['items'][HomeItemId]>>;
  const items = Object.fromEntries(
    HOME_ITEM_IDS.map((id) => {
      const entry = rawItems[id];
      if (!entry || typeof entry !== 'object') {
        return [id, createHomeItemState(id, 'unknown', true, today)];
      }
      const source: HomeRecordSource = validSources.has(entry.source) ? entry.source : 'unknown';
      const fallback = createHomeItemState(id, source, entry.enabled !== false, today);
      const history = Array.isArray(entry.history)
        ? entry.history
            .filter(
              (rec) =>
                !!rec &&
                typeof rec === 'object' &&
                validDate(rec.at) &&
                (rec.action === 'done' || rec.action === 'check') &&
                validStatuses.has(rec.status),
            )
            .slice(0, 3)
        : [];
      return [
        id,
        {
          itemId: id,
          enabled: entry.enabled !== false,
          source,
          lastDoneDate: validLocalDate(entry.lastDoneDate)
            ? entry.lastDoneDate
            : fallback.lastDoneDate,
          assumedElapsedDays:
            typeof entry.assumedElapsedDays === 'number' &&
            Number.isFinite(entry.assumedElapsedDays) &&
            entry.assumedElapsedDays >= 0
              ? Math.round(entry.assumedElapsedDays)
              : fallback.assumedElapsedDays,
          doneCount:
            typeof entry.doneCount === 'number' &&
            Number.isInteger(entry.doneCount) &&
            entry.doneCount >= 0
              ? entry.doneCount
              : 0,
          history,
          updatedAt: validDate(entry.updatedAt) ? entry.updatedAt : fallback.updatedAt,
        },
      ];
    }),
  ) as HomeMaintenanceState['items'];
  return {
    items,
    createdAt: validDate(raw.createdAt) ? raw.createdAt : new Date().toISOString(),
    updatedAt: validDate(raw.updatedAt) ? raw.updatedAt : new Date().toISOString(),
  };
}

function sanitizeMonthlyExpenses(value: unknown): MonthlyExpensesState {
  if (!value || typeof value !== 'object') return emptyMonthlyExpensesState();
  const raw = value as Partial<MonthlyExpensesState>;
  const validPresets = new Set<string>(EXPENSE_PRESET_IDS);
  const validCategories = new Set<string>(MANUAL_CATEGORY_IDS);
  const items: MonthlyExpenseItem[] = Array.isArray(raw.items)
    ? raw.items
        .filter(
          (entry): entry is MonthlyExpenseItem =>
            !!entry &&
            typeof entry === 'object' &&
            typeof entry.id === 'string' &&
            typeof entry.name === 'string' &&
            entry.name.trim().length > 0 &&
            typeof entry.amount === 'number' &&
            Number.isInteger(entry.amount) &&
            entry.amount > 0 &&
            typeof entry.dayOfMonth === 'number' &&
            Number.isInteger(entry.dayOfMonth) &&
            entry.dayOfMonth >= 1 &&
            entry.dayOfMonth <= 31,
        )
        .map((entry) => ({
          id: entry.id,
          presetId: (validPresets.has(entry.presetId)
            ? entry.presetId
            : 'other') as ExpensePresetId,
          name: entry.name.trim(),
          amount: entry.amount,
          dayOfMonth: entry.dayOfMonth,
          paidMonths: Array.isArray(entry.paidMonths)
            ? entry.paidMonths
                .filter((m): m is string => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m))
                .slice(-24)
            : [],
          note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : undefined,
          createdAt: validDate(entry.createdAt) ? entry.createdAt : new Date().toISOString(),
          updatedAt: validDate(entry.updatedAt) ? entry.updatedAt : new Date().toISOString(),
        }))
    : [];
  const transactions: ExpenseTransaction[] = Array.isArray(raw.transactions)
    ? raw.transactions
        .filter(
          (tx): tx is ExpenseTransaction =>
            !!tx &&
            typeof tx === 'object' &&
            typeof tx.id === 'string' &&
            (tx.type === 'expense' || tx.type === 'income') &&
            typeof tx.amount === 'number' &&
            Number.isInteger(tx.amount) &&
            tx.amount > 0 &&
            validLocalDate(tx.date),
        )
        .map((tx) => ({
          id: tx.id,
          type: tx.type,
          categoryId: (validCategories.has(tx.categoryId)
            ? tx.categoryId
            : tx.type === 'income'
              ? 'income_other'
              : 'food') as ManualCategoryId,
          amount: tx.amount,
          date: tx.date,
          note: typeof tx.note === 'string' ? tx.note.trim() : '',
          createdAt: validDate(tx.createdAt) ? tx.createdAt : new Date().toISOString(),
        }))
    : [];
  return {
    items,
    transactions,
    updatedAt: validDate(raw.updatedAt) ? raw.updatedAt : new Date().toISOString(),
  };
}

interface ScheduleState {
  dailies: DailyTemplate[];
  events: EventItem[];
  completions: Record<string, true>;
  selectedDate: string;
  language: Language;
  theme: ThemeMode;
  lockScreenLayout: LockScreenLayout;
  lockScreenTransparency: LockScreenTransparency;
  wallpaperIndex: number;
  vehicleMaintenance: VehicleMaintenanceState | null;
  healthMaintenance: HealthMaintenanceState | null;
  homeMaintenance: HomeMaintenanceState | null;
  monthlyExpenses: MonthlyExpensesState;
  androidWidgetEnabled: boolean;
  hasHydrated: boolean;
  setDailies: (dailies: DailyTemplate[]) => void;
  setEvents: (events: EventItem[]) => void;
  setSelectedDate: (date: string) => void;
  setCompletions: (completions: Record<string, true>) => void;
  setLanguage: (language: Language) => void;
  setTheme: (theme: ThemeMode) => void;
  setLockScreenLayout: (layout: LockScreenLayout) => void;
  setLockScreenTransparency: (transparency: LockScreenTransparency) => void;
  setWallpaperIndex: (index: number) => void;
  setVehicleMaintenance: (maintenance: VehicleMaintenanceState | null) => void;
  setHealthMaintenance: (maintenance: HealthMaintenanceState | null) => void;
  setHomeMaintenance: (maintenance: HomeMaintenanceState | null) => void;
  setMonthlyExpenses: (expenses: MonthlyExpensesState) => void;
  setAndroidWidgetEnabled: (enabled: boolean) => void;
  setHasHydrated: (hasHydrated: boolean) => void;
  resetDemoData: () => void;
}

export const useScheduleStore = create<ScheduleState>()(
  persist(
    (set, get) => ({
      dailies: initialDailies,
      events: initialEvents,
      completions: {},
      selectedDate: format(new Date(), 'yyyy-MM-dd'),
      language: 'vi',
      theme: 'light',
      lockScreenLayout: 'single',
      lockScreenTransparency: 'ultra',
      wallpaperIndex: 0,
      vehicleMaintenance: null,
      healthMaintenance: null,
      homeMaintenance: null,
      monthlyExpenses: emptyMonthlyExpensesState(),
      androidWidgetEnabled: true,
      hasHydrated: false,
      setDailies: (dailies) => set({ dailies }),
      setEvents: (events) => set({ events }),
      setSelectedDate: (date) => set({ selectedDate: date }),
      setCompletions: (completions) => set({ completions }),
      setLanguage: (language) => {
        const current = get();
        set({
          language,
          dailies: localizeDailies(current.dailies, language),
          events: localizeEvents(current.events, language),
        });
      },
      setTheme: (theme) => set({ theme }),
      setLockScreenLayout: (lockScreenLayout) => set({ lockScreenLayout }),
      setLockScreenTransparency: (lockScreenTransparency) => set({ lockScreenTransparency }),
      setWallpaperIndex: (wallpaperIndex) => set({ wallpaperIndex }),
      setVehicleMaintenance: (vehicleMaintenance) => set({ vehicleMaintenance }),
      setHealthMaintenance: (healthMaintenance) => set({ healthMaintenance }),
      setHomeMaintenance: (homeMaintenance) => set({ homeMaintenance }),
      setMonthlyExpenses: (monthlyExpenses) => set({ monthlyExpenses }),
      setAndroidWidgetEnabled: (androidWidgetEnabled) => set({ androidWidgetEnabled }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      resetDemoData: () => {
        const { language } = get();
        set({
          dailies: localizeDailies(initialDailies, language),
          events: localizeEvents(initialEvents, language),
          completions: {},
        });
      },
    }),
    {
      name: 'notein-personal-schedule-v1',
      version: 7,
      storage: createJSONStorage(() => storage),
      migrate: (persisted) => ({
        ...(persisted as Partial<ScheduleState>),
        vehicleMaintenance: sanitizeMaintenance(
          (persisted as { vehicleMaintenance?: unknown })?.vehicleMaintenance,
        ),
        healthMaintenance: hydrateHealthState(
          (persisted as { healthMaintenance?: unknown })?.healthMaintenance,
        ),
        homeMaintenance: sanitizeHomeMaintenance(
          (persisted as { homeMaintenance?: unknown })?.homeMaintenance,
        ),
        monthlyExpenses: sanitizeMonthlyExpenses(
          (persisted as { monthlyExpenses?: unknown })?.monthlyExpenses,
        ),
      }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
      partialize: (state) => ({
        dailies: state.dailies,
        events: state.events,
        completions: state.completions,
        selectedDate: state.selectedDate,
        language: state.language,
        theme: state.theme,
        lockScreenLayout: state.lockScreenLayout,
        lockScreenTransparency: state.lockScreenTransparency,
        wallpaperIndex: state.wallpaperIndex,
        vehicleMaintenance: state.vehicleMaintenance,
        healthMaintenance: state.healthMaintenance,
        homeMaintenance: state.homeMaintenance,
        monthlyExpenses: state.monthlyExpenses,
        androidWidgetEnabled: state.androidWidgetEnabled,
      }),
    },
  ),
);
