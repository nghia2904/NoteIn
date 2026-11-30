import { HOME_ITEM_IDS, getHomeItem } from './catalog';
import { createHomeItemState, localHomeDateKey } from './engine';
import type {
  HomeItemId,
  HomeMaintenanceState,
  HomeRecordSource,
} from './types';

export interface HomeFormItem {
  enabled: boolean;
  source: HomeRecordSource;
  elapsedDays: number;
}

export interface HomeForm {
  items: Record<HomeItemId, HomeFormItem>;
}

export function newHomeForm(): HomeForm {
  return {
    items: Object.fromEntries(
      HOME_ITEM_IDS.map((id) => {
        const def = getHomeItem(id);
        return [
          id,
          {
            enabled: true,
            source: 'unknown' as HomeRecordSource,
            elapsedDays: Math.round(def.minDays * 0.5),
          },
        ];
      }),
    ) as Record<HomeItemId, HomeFormItem>,
  };
}

export function homeToForm(state: HomeMaintenanceState): HomeForm {
  return {
    items: Object.fromEntries(
      HOME_ITEM_IDS.map((id) => {
        const def = getHomeItem(id);
        const existing = state.items[id];
        if (!existing) {
          return [
            id,
            {
              enabled: true,
              source: 'unknown' as HomeRecordSource,
              elapsedDays: Math.round(def.minDays * 0.5),
            },
          ];
        }
        return [
          id,
          {
            enabled: existing.enabled,
            source: existing.source,
            elapsedDays: existing.assumedElapsedDays,
          },
        ];
      }),
    ) as Record<HomeItemId, HomeFormItem>,
  };
}

export function validateHomeForm(form: HomeForm): string | null {
  const anyEnabled = HOME_ITEM_IDS.some((id) => form.items[id]?.enabled);
  if (!anyEnabled) {
    return 'Vui lòng chọn ít nhất 1 hạng mục nhà cửa hoặc đồ gia dụng để theo dõi.';
  }
  for (const id of HOME_ITEM_IDS) {
    const item = form.items[id];
    if (!item || !item.enabled) continue;
    if (!['exact', 'estimated', 'unknown'].includes(item.source)) {
      return `Vui lòng chọn trạng thái cho ${getHomeItem(id).name}.`;
    }
    if (
      item.source === 'estimated' &&
      (!Number.isFinite(item.elapsedDays) || item.elapsedDays <= 0)
    ) {
      return `Vui lòng chọn khoảng thời gian cho ${getHomeItem(id).name}.`;
    }
  }
  return null;
}

export function applyHomeForm(
  previous: HomeMaintenanceState | null,
  form: HomeForm,
  today = localHomeDateKey(),
): HomeMaintenanceState {
  const error = validateHomeForm(form);
  if (error) throw new Error(error);

  const nowIso = new Date().toISOString();
  const items = Object.fromEntries(
    HOME_ITEM_IDS.map((id) => {
      const formItem = form.items[id];
      const prev = previous?.items[id];
      const unchanged =
        prev &&
        prev.source === formItem.source &&
        prev.assumedElapsedDays === formItem.elapsedDays;
      if (unchanged) {
        return [id, { ...prev, enabled: formItem.enabled, updatedAt: nowIso }];
      }
      const created = createHomeItemState(
        id,
        formItem.source,
        formItem.enabled,
        today,
        formItem.elapsedDays,
      );
      return [
        id,
        {
          ...created,
          doneCount: prev ? Math.max(prev.doneCount, created.doneCount) : created.doneCount,
          history: prev?.history.length ? prev.history : created.history,
        },
      ];
    }),
  ) as HomeMaintenanceState['items'];

  return {
    items,
    createdAt: previous?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}
