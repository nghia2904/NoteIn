import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import {
  formatFullVnd,
  getNextExpenseReminder,
} from '../expenses/engine';
import type {
  MonthlyExpensesState,
  UpcomingExpenseReminder,
} from '../expenses/types';

const CHANNEL_ID = 'notein-expense-reminders';
const NEXT_EXPENSE_ID = 'notein.expenses.reminder.next';

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Nhắc chi phí hằng tháng',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
    enableVibrate: true,
  });
}

export async function scheduleMonthlyExpenseNotifications(
  state: MonthlyExpensesState,
  now = new Date(),
): Promise<UpcomingExpenseReminder | null> {
  const next = getNextExpenseReminder(state, now);
  if (Platform.OS === 'web') return next;

  const permissions = await Notifications.getPermissionsAsync();
  const permission = permissions.granted
    ? permissions
    : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;

  await ensureChannel();
  await Notifications.cancelScheduledNotificationAsync(NEXT_EXPENSE_ID).catch(() => {});
  if (!next) return null;

  await Notifications.scheduleNotificationAsync({
    identifier: NEXT_EXPENSE_ID,
    content: {
      title: `Sắp đến hạn: ${next.item.name}`,
      body: `Ngày ${next.item.dayOfMonth} hằng tháng · ${formatFullVnd(next.item.amount)}.`,
      data: { type: 'monthly-expense', expenseId: next.item.id },
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: next.reminderDate,
      channelId: CHANNEL_ID,
    },
  });

  return next;
}
