import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { getNextHomeReminderPlan, type HomeReminderPlan } from '../home/engine';
import type { HomeMaintenanceState } from '../home/types';

const CHANNEL_ID = 'notein-home-reminders';
const NEXT_REMINDER_ID = 'notein.home.reminder.next';

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Nhắc nhà cửa & đồ gia dụng',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
    enableVibrate: true,
  });
}

export async function scheduleHomeNotifications(
  state: HomeMaintenanceState,
  now = new Date(),
): Promise<HomeReminderPlan | null> {
  const plan = getNextHomeReminderPlan(state, now);
  if (Platform.OS === 'web') return plan;

  const permissions = await Notifications.getPermissionsAsync();
  const permission = permissions.granted
    ? permissions
    : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;

  await ensureChannel();
  await Notifications.cancelScheduledNotificationAsync(NEXT_REMINDER_ID).catch(() => {});
  if (!plan) return null;

  await Notifications.scheduleNotificationAsync({
    identifier: NEXT_REMINDER_ID,
    content: {
      title: `Nhắc định kỳ: ${plan.item.item.name}`,
      body: 'Đã sắp đến hạn vệ sinh / kiểm tra định kỳ trong mục Nhà cửa & Đồ gia dụng.',
      data: { type: 'home-maintenance', itemId: plan.item.item.id },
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
