import {
  addDays,
  differenceInCalendarDays,
  format,
  parseISO,
  subDays,
} from 'date-fns';
import { getHomeItem, homeItems } from './catalog';
import type {
  HomeItemId,
  HomeItemState,
  HomeItemSummary,
  HomeMaintenanceState,
  HomeRecordSource,
  HomeServiceRecord,
  HomeStatus,
} from './types';

export const MAX_HOME_HISTORY = 3;

export function localHomeDateKey(date = new Date()): string {
  return format(date, 'yyyy-MM-dd');
}

function getBandThresholds(minDays: number, maxDays: number): {
  warnStart: number;
  dangerStart: number;
} {
  if (minDays < maxDays) {
    return {
      warnStart: minDays * 0.85,
      dangerStart: minDays + (maxDays - minDays) * 0.5,
    };
  }
  return {
    warnStart: maxDays * 0.75,
    dangerStart: maxDays * 0.9,
  };
}

/**
 * Đánh giá thanh mức độ nguy cấp 4 cấp màu (Xanh lá -> Cam -> Đỏ -> Đỏ đậm) theo số ngày đã trôi qua.
 */
export function evaluateHomeUrgency(
  elapsedDays: number,
  minDays: number,
  maxDays: number,
): { status: HomeStatus; pct: number } {
  if (maxDays <= 0) return { status: 'ok', pct: 0 };
  const pct = Math.min(100, Math.max(0, Math.round((elapsedDays / maxDays) * 100)));

  if (elapsedDays > maxDays) {
    return { status: 'overdue', pct: 100 };
  }

  const { warnStart, dangerStart } = getBandThresholds(minDays, maxDays);
  if (elapsedDays >= dangerStart) return { status: 'danger', pct };
  if (elapsedDays >= warnStart) return { status: 'warning', pct };
  return { status: 'ok', pct };
}

function calibrateDaysForStatus(
  targetStatus: HomeStatus,
  minDays: number,
  maxDays: number,
): number {
  const { warnStart, dangerStart } = getBandThresholds(minDays, maxDays);
  switch (targetStatus) {
    case 'ok':
      return Math.round(warnStart * 0.35);
    case 'warning':
      return Math.round((warnStart + dangerStart) / 2);
    case 'danger':
      return Math.round((dangerStart + maxDays) / 2);
    case 'overdue':
      return Math.round(maxDays + Math.max(2, maxDays * 0.05));
  }
}

export function createHomeItemState(
  itemId: HomeItemId,
  source: HomeRecordSource,
  enabled = true,
  today = localHomeDateKey(),
  assumedElapsedDays?: number,
): HomeItemState {
  const def = getHomeItem(itemId);
  const elapsed =
    source === 'exact'
      ? 0
      : source === 'unknown'
        ? Math.round(def.minDays * 0.5)
        : Math.max(0, Math.round(assumedElapsedDays ?? def.minDays * 0.5));
  const lastDoneDate = format(subDays(parseISO(today), elapsed), 'yyyy-MM-dd');
  const nowIso = new Date().toISOString();

  return {
    itemId,
    enabled,
    source,
    lastDoneDate,
    assumedElapsedDays: elapsed,
    doneCount: source === 'exact' ? 1 : 0,
    history:
      source === 'exact'
        ? [{ at: nowIso, action: 'done', status: 'ok' }]
        : [],
    updatedAt: nowIso,
  };
}

export function summarizeHomeItem(
  state: HomeItemState,
  today = localHomeDateKey(),
): HomeItemSummary {
  const item = getHomeItem(state.itemId);
  const startDate =
    state.lastDoneDate ??
    format(subDays(parseISO(today), Math.round(item.minDays * 0.5)), 'yyyy-MM-dd');
  const elapsedDays = Math.max(
    0,
    differenceInCalendarDays(parseISO(today), parseISO(startDate)),
  );
  const evalResult = evaluateHomeUrgency(elapsedDays, item.minDays, item.maxDays);
  const status: HomeStatus =
    state.source === 'unknown' && evalResult.status === 'ok'
      ? 'warning'
      : evalResult.status;
  const urgencyPct =
    state.source === 'unknown' && evalResult.status === 'ok'
      ? Math.max(evalResult.pct, 55)
      : evalResult.pct;

  return {
    item,
    enabled: state.enabled,
    status,
    urgencyPct,
    elapsedDays,
    remainingMinDays: item.minDays - elapsedDays,
    remainingMaxDays: item.maxDays - elapsedDays,
    overDays: Math.max(0, elapsedDays - item.maxDays),
    source: state.source,
    doneCount: state.doneCount ?? 0,
    history: (state.history ?? []).slice(0, MAX_HOME_HISTORY),
  };
}

export function getHomeItemSummaries(
  state: HomeMaintenanceState,
  today = localHomeDateKey(),
): HomeItemSummary[] {
  return homeItems.map((def) => {
    const itemState =
      state.items[def.id] ?? createHomeItemState(def.id, 'unknown', true, today);
    return summarizeHomeItem(itemState, today);
  });
}

export interface LogHomeMaintenanceOptions {
  itemId: HomeItemId;
  action: 'done' | 'check';
  status?: HomeStatus;
  today?: string;
  now?: Date;
}

/**
 * Ghi nhận hoàn thành hoặc kiểm tra một hạng mục nhà cửa:
 * - 'done': reset về 0 ngày, tăng doneCount + 1, thêm dòng lịch sử (giữ tối đa 3 lần gần nhất).
 * - 'check': chọn 1 trong 4 trạng thái thực tế, hiệu chỉnh ngày đã qua tương ứng và lưu dòng lịch sử.
 */
export function logHomeItemMaintenance(
  state: HomeMaintenanceState,
  options: LogHomeMaintenanceOptions,
): HomeMaintenanceState {
  const { itemId, action, now = new Date() } = options;
  const today = options.today ?? localHomeDateKey(now);
  const def = getHomeItem(itemId);
  const current =
    state.items[itemId] ?? createHomeItemState(itemId, 'unknown', true, today);

  const chosenStatus: HomeStatus =
    action === 'done' ? 'ok' : (options.status ?? 'ok');
  const record: HomeServiceRecord = {
    at: now.toISOString(),
    action,
    status: chosenStatus,
  };
  const nextHistory = [record, ...(current.history ?? [])].slice(
    0,
    MAX_HOME_HISTORY,
  );

  if (action === 'done') {
    const nextItem: HomeItemState = {
      ...current,
      enabled: true,
      source: 'exact',
      lastDoneDate: today,
      assumedElapsedDays: 0,
      doneCount: (current.doneCount ?? 0) + 1,
      history: nextHistory,
      updatedAt: now.toISOString(),
    };
    return {
      ...state,
      items: { ...state.items, [itemId]: nextItem },
      updatedAt: now.toISOString(),
    };
  }

  // action === 'check' -> hiệu chỉnh số ngày đã trôi qua theo trạng thái 1 trong 4 đã chọn
  const currentSummary = summarizeHomeItem(current, today);
  let nextElapsedDays = currentSummary.elapsedDays;
  if (currentSummary.status !== chosenStatus || current.source === 'unknown') {
    nextElapsedDays = calibrateDaysForStatus(chosenStatus, def.minDays, def.maxDays);
  }
  const calibratedDate = format(
    subDays(parseISO(today), nextElapsedDays),
    'yyyy-MM-dd',
  );

  const nextItem: HomeItemState = {
    ...current,
    enabled: true,
    source: current.source === 'unknown' ? 'estimated' : current.source,
    lastDoneDate: calibratedDate,
    assumedElapsedDays: nextElapsedDays,
    history: nextHistory,
    updatedAt: now.toISOString(),
  };

  return {
    ...state,
    items: { ...state.items, [itemId]: nextItem },
    updatedAt: now.toISOString(),
  };
}

export function formatHomeDurationShort(days: number): string {
  const abs = Math.max(0, Math.round(days));
  if (abs < 30) return `${abs} ngày`;
  const months = Math.round((abs / 30) * 10) / 10;
  return `${months.toLocaleString('vi-VN')} tháng`;
}

export interface HomeReminderPlan {
  item: HomeItemSummary;
  targetDate: Date;
}

/**
 * Tìm hạng mục đang bật sắp đến hạn sớm nhất để đặt thông báo nhắc tự động lúc 09:00.
 */
export function getNextHomeReminderPlan(
  state: HomeMaintenanceState,
  now = new Date(),
): HomeReminderPlan | null {
  const today = localHomeDateKey(now);
  const enabledSummaries = getHomeItemSummaries(state, today).filter(
    (s) => s.enabled,
  );
  if (enabledSummaries.length === 0) return null;

  const sorted = [...enabledSummaries].sort(
    (a, b) => a.remainingMinDays - b.remainingMinDays,
  );
  const nearest = sorted[0];

  // Nhắc trước vài ngày (3 ngày cho chu kỳ tháng, 7 ngày cho chu kỳ 3–12 tháng)
  const leadDays = nearest.item.minDays <= 30 ? 3 : 7;
  const daysUntilReminder = Math.max(1, nearest.remainingMinDays - leadDays);
  const targetDate = addDays(parseISO(today), daysUntilReminder);
  targetDate.setHours(9, 0, 0, 0);

  if (targetDate.getTime() <= now.getTime()) {
    const tomorrow = addDays(parseISO(today), 1);
    tomorrow.setHours(9, 0, 0, 0);
    return { item: nearest, targetDate: tomorrow };
  }

  return { item: nearest, targetDate };
}
