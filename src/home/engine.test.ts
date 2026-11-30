import { homeItems } from './catalog';
import {
  evaluateHomeUrgency,
  getHomeItemSummaries,
  getNextHomeReminderPlan,
  logHomeItemMaintenance,
} from './engine';
import { applyHomeForm, homeToForm, newHomeForm, validateHomeForm } from './form';

describe('home & appliance maintenance engine', () => {
  const today = '2026-11-30';

  it('defines all 15 items across monthly, quarterly (3–6 months), and yearly groups', () => {
    expect(homeItems).toHaveLength(15);
    expect(homeItems.filter((i) => i.category === 'monthly')).toHaveLength(4);
    expect(homeItems.filter((i) => i.category === 'quarterly')).toHaveLength(6);
    expect(homeItems.filter((i) => i.category === 'yearly')).toHaveLength(5);
  });

  it('evaluates 4-level urgency (Green -> Orange -> Red -> Dark Red) for both range and single-period items', () => {
    // 3–6 tháng (90–180 ngày): 45 ngày -> Xanh lá; 85 ngày -> Cam; 150 ngày -> Đỏ; 190 ngày -> Đỏ đậm
    expect(evaluateHomeUrgency(45, 90, 180).status).toBe('ok');
    expect(evaluateHomeUrgency(85, 90, 180).status).toBe('warning');
    expect(evaluateHomeUrgency(150, 90, 180).status).toBe('danger');
    expect(evaluateHomeUrgency(190, 90, 180)).toEqual({
      status: 'overdue',
      pct: 100,
    });

    // 1 tháng (30 ngày): 10 ngày -> Xanh lá; 24 ngày -> Cam; 28 ngày -> Đỏ; 33 ngày -> Đỏ đậm
    expect(evaluateHomeUrgency(10, 30, 30).status).toBe('ok');
    expect(evaluateHomeUrgency(24, 30, 30).status).toBe('warning');
    expect(evaluateHomeUrgency(28, 30, 30).status).toBe('danger');
    expect(evaluateHomeUrgency(33, 30, 30).status).toBe('overdue');
  });

  it('logs done and 1-in-4 check actions, caps history at 3, and tracks all-time doneCount', () => {
    const form = newHomeForm();
    form.items.ac_filter = { enabled: true, source: 'exact', elapsedDays: 0 };
    let state = applyHomeForm(null, form, today);

    // Kiểm tra và chọn trạng thái "danger" (Cần làm sớm) -> không tăng doneCount
    state = logHomeItemMaintenance(state, {
      itemId: 'ac_filter',
      action: 'check',
      status: 'danger',
      today: '2026-12-10',
      now: new Date('2026-12-10T09:00:00.000Z'),
    });
    let ac = getHomeItemSummaries(state, '2026-12-10').find(
      (s) => s.item.id === 'ac_filter',
    );
    expect(ac?.status).toBe('danger');
    expect(ac?.doneCount).toBe(1);
    expect(ac?.history[0]).toMatchObject({ action: 'check', status: 'danger' });

    // Làm xong thêm 3 lần -> doneCount = 4, history chỉ giữ 3 lần gần nhất
    state = logHomeItemMaintenance(state, {
      itemId: 'ac_filter',
      action: 'done',
      today: '2026-12-15',
      now: new Date('2026-12-15T09:00:00.000Z'),
    });
    state = logHomeItemMaintenance(state, {
      itemId: 'ac_filter',
      action: 'done',
      today: '2027-01-15',
      now: new Date('2027-01-15T09:00:00.000Z'),
    });
    state = logHomeItemMaintenance(state, {
      itemId: 'ac_filter',
      action: 'done',
      today: '2027-02-15',
      now: new Date('2027-02-15T09:00:00.000Z'),
    });

    ac = getHomeItemSummaries(state, '2027-02-15').find(
      (s) => s.item.id === 'ac_filter',
    );
    expect(ac?.status).toBe('ok');
    expect(ac?.doneCount).toBe(4);
    expect(ac?.history).toHaveLength(3);
    expect(ac?.history.map((h) => h.at.slice(0, 10))).toEqual([
      '2027-02-15',
      '2027-01-15',
      '2026-12-15',
    ]);
  });

  it('validates that at least one item is enabled and preserves history when toggling items', () => {
    const form = newHomeForm();
    for (const item of homeItems) {
      form.items[item.id].enabled = false;
    }
    expect(validateHomeForm(form)).toContain('ít nhất 1 hạng mục');

    form.items.ac_filter = { enabled: true, source: 'exact', elapsedDays: 0 };
    form.items.washer_drum = { enabled: true, source: 'estimated', elapsedDays: 45 };
    const state = applyHomeForm(null, form, today);
    const roundTrip = homeToForm(state);
    expect(roundTrip.items.ac_filter.enabled).toBe(true);
    expect(roundTrip.items.vacuum_robot.enabled).toBe(false);

    const plan = getNextHomeReminderPlan(state, new Date('2026-11-30T08:00:00.000Z'));
    expect(plan?.item.item.id).toBe('ac_filter');
  });
});
