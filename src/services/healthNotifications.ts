import { addDays, parseISO, set } from 'date-fns';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { summarizePeriodCycle } from '../health/engine';
import type { HealthMaintenanceState } from '../health/types';

const CHANNEL_ID = 'notein-health-reminders';
const WEIGHT_ID = 'notein.health.weight.monthly';
const PERIOD_ID = 'notein.health.period.upcoming';

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Nhắc sức khỏe',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
    enableVibrate: true,
  });
}

async function hasPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  return permission.granted;
}

export async function cancelPeriodNotifications(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(PERIOD_ID).catch(() => {});
}

export async function scheduleHealthNotifications(state: HealthMaintenanceState): Promise<void> {
  if (!(await hasPermission())) return;
  await ensureChannel();
  await Notifications.cancelScheduledNotificationAsync(WEIGHT_ID).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: WEIGHT_ID,
    content: {
      title: 'Cập nhật cân nặng',
      body: 'Ghi nhận cân nặng tháng này để theo dõi chỉ số BMI.',
      data: { type: 'health-weight' },
      sound: 'default',
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 1, hour: 9, minute: 0, channelId: CHANNEL_ID },
  });
  await cancelPeriodNotifications();
  if (state.gender !== 'female' || !state.periodCycle) return;
  const cycle = summarizePeriodCycle(state.periodCycle);
  const reminderDate = set(addDays(parseISO(cycle.nextPredictedDate), -3), { hours: 9, minutes: 0, seconds: 0, milliseconds: 0 });
  if (reminderDate.getTime() <= Date.now()) return;
  await Notifications.scheduleNotificationAsync({
    identifier: PERIOD_ID,
    content: {
      title: 'Chu kỳ sắp tới',
      body: 'Kỳ tiếp theo dự kiến bắt đầu trong 3 ngày nữa. Hãy chuẩn bị đồ dùng cá nhân.',
      data: { type: 'health-period' },
      sound: 'default',
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderDate, channelId: CHANNEL_ID },
  });
}
