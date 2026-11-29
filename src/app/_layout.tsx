import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Appearance, Platform } from 'react-native';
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

  useEffect(() => {
    // Đồng bộ colorScheme xuống tầng native iOS/Android để mọi Modal toàn màn hình
    // đều hiển thị rõ giờ giấc, sóng và % pin trên thanh trạng thái (tránh chữ trắng trên nền trắng).
    if (Platform.OS !== 'web' && typeof Appearance.setColorScheme === 'function') {
      Appearance.setColorScheme(theme);
    }
  }, [theme]);

  return (
    <SafeAreaProvider>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} hidden={false} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </SafeAreaProvider>
  );
}
