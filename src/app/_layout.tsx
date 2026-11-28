import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { cancelLegacyOdoReminders } from '../services/maintenanceNotifications';
import { useScheduleStore } from '../store/scheduleStore';

export default function RootLayout() {
  const theme = useScheduleStore((state) => state.theme);

  useEffect(() => {
    // Hủy lịch nhắc ODO cũ (ngày 8 + hằng tuần) còn sót từ bản trước ngay khi app khởi động,
    // không đợi người dùng vào thiết lập xe.
    cancelLegacyOdoReminders().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </SafeAreaProvider>
  );
}
