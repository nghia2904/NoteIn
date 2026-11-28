import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'notein-maintenance-reminders';
const MONTHLY_ID = 'notein.maintenance.odo.monthly';
const LEGACY_FOLLOW_UP_ID = 'notein.maintenance.odo.follow-up';
const LEGACY_CHECK_IN_ID = 'notein.maintenance.odo.check-in';

/** Hủy hai lịch nhắc ODO cũ (ngày 8 và hằng tuần) còn tồn tại từ bản trước.
 *  Gọi khi app khởi động để không phụ thuộc vào việc người dùng có vào thiết lập xe hay không.
 */
export async function cancelLegacyOdoReminders(): Promise<void> {
  await Promise.all([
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

async function replace(identifier: string, trigger: Notifications.NotificationTriggerInput): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: 'Cập nhật ODO xe',
      body: 'Nhập ODO hiện tại để NoteIn kiểm tra lịch bảo dưỡng xe.',
      data: { type: 'maintenance-odo' },
      sound: 'default',
    },
    trigger,
  });
}

export async function scheduleMonthlyOdoReminders(): Promise<void> {
  const permissions = await Notifications.getPermissionsAsync();
  const permission = permissions.granted ? permissions : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return;
  await ensureChannel();
  await cancelLegacyOdoReminders();
  await replace(MONTHLY_ID, {
    type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
    day: 1,
    hour: 9,
    minute: 0,
    channelId: CHANNEL_ID,
  });
}
