import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { getNextOdoReminderPlan, type OdoReminderPlan } from '../maintenance/engine';
import type { VehicleMaintenanceState } from '../maintenance/types';

const CHANNEL_ID = 'notein-maintenance-reminders';
const DYNAMIC_REMINDER_ID = 'notein.maintenance.odo.dynamic';
const LEGACY_MONTHLY_ID = 'notein.maintenance.odo.monthly';
const LEGACY_FOLLOW_UP_ID = 'notein.maintenance.odo.follow-up';
const LEGACY_CHECK_IN_ID = 'notein.maintenance.odo.check-in';

/**
 * Hủy các lịch nhắc ODO cố định cũ (hằng tháng / ngày 8 / hằng tuần) còn sót từ bản trước.
 */
export async function cancelLegacyOdoReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Promise.all([
    Notifications.cancelScheduledNotificationAsync(LEGACY_MONTHLY_ID).catch(() => {}),
    Notifications.cancelScheduledNotificationAsync(LEGACY_FOLLOW_UP_ID).catch(() => {}),
    Notifications.cancelScheduledNotificationAsync(LEGACY_CHECK_IN_ID).catch(() => {}),
  ]);
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Nhắc bảo dưỡng xe',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
    enableVibrate: true,
  });
}

/**
 * Đặt lịch thông báo hỏi ODO động theo đúng hành vi sử dụng của người dùng:
 * - Lần đầu mới nhập ODO: hẹn đúng 1 tháng (30 ngày) sau hỏi lại ODO lần 2.
 * - Từ lần thứ 2 trở đi: lấy tốc độ chạy thực tế của 2 lần nhập ODO liền kề gần nhất,
 *   tính số ngày chạy hết ngưỡng km tùy chỉnh (mặc định 500 km) rồi hẹn thông báo hỏi ODO mới.
 */
export async function scheduleOdoReminderForState(
  state: VehicleMaintenanceState,
  now = new Date(),
): Promise<OdoReminderPlan | null> {
  const plan = getNextOdoReminderPlan(state, now);
  if (Platform.OS === 'web') return plan;

  const permissions = await Notifications.getPermissionsAsync();
  const permission = permissions.granted
    ? permissions
    : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;

  await ensureChannel();
  await cancelLegacyOdoReminders();
  await Notifications.cancelScheduledNotificationAsync(DYNAMIC_REMINDER_ID).catch(() => {});

  const title =
    plan.mode === 'initial-month'
      ? 'Tròn 1 tháng — Cập nhật số km xe'
      : 'Đến lúc kiểm tra số km (ODO) hiện tại';

  const body =
    plan.mode === 'initial-month'
      ? 'Nhập số km hiện tại để NoteIn tính tốc độ di chuyển thực tế và hẹn lịch bảo dưỡng chính xác.'
      : `Ước tính xe đã chạy thêm ~${plan.remindIntervalKm.toLocaleString('vi-VN')} km (từ mốc ${state.odo.toLocaleString('vi-VN')} km). Nhập ODO mới để xem còn bao nhiêu km & thời gian tới hạn bảo dưỡng!`;

  await Notifications.scheduleNotificationAsync({
    identifier: DYNAMIC_REMINDER_ID,
    content: {
      title,
      body,
      data: { type: 'maintenance-odo' },
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: plan.targetDate,
      channelId: CHANNEL_ID,
    },
  });

  return plan;
}
