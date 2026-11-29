import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { VehicleMaintenanceModal } from './VehicleMaintenanceModal';
import { useScheduleStore } from '../store/scheduleStore';

export function PeriodicTab() {
  const [maintenanceVisible, setMaintenanceVisible] = useState(false);
  const { vehicleMaintenance, setVehicleMaintenance, theme, hasHydrated } =
    useScheduleStore();
  const dark = theme === 'dark';

  if (!hasHydrated) {
    return (
      <View style={[styles.root, dark && styles.rootDark]}>
        <Text style={[styles.subtitle, dark && styles.subDark]}>
          Đang tải dữ liệu bảo dưỡng…
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, dark && styles.rootDark]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, dark && styles.textDark]}>Định Kỳ</Text>
        <Text style={[styles.subtitle, dark && styles.subDark]}>
          Một chỗ cho các việc cần theo dõi lặp lại — xe, sức khỏe và nhiều hơn nữa.
        </Text>

        <Pressable
          onPress={() => setMaintenanceVisible(true)}
          style={[styles.card, dark && styles.cardDark]}
        >
          <View style={styles.badgeIconBox}>
            <Text style={styles.badgeIconText}>ODO</Text>
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, dark && styles.textDark]}>
              Bảo dưỡng xe
            </Text>
            <Text style={[styles.cardSub, dark && styles.subDark]}>
              {vehicleMaintenance
                ? `ODO ${vehicleMaintenance.odo.toLocaleString('vi-VN')} km · chạm để cập nhật & xem hạn`
                : 'Chọn loại xe, nhập số km hiện tại và bật nhắc hẹn thông minh'}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <View style={[styles.coming, dark && styles.cardDark]}>
          <Text style={[styles.cardTitle, dark && styles.textDark]}>Sức khỏe</Text>
          <Text style={[styles.cardSub, dark && styles.subDark]}>
            Sắp có: theo dõi các việc định kỳ cho sức khỏe.
          </Text>
        </View>
      </ScrollView>

      <VehicleMaintenanceModal
        visible={maintenanceVisible}
        maintenance={vehicleMaintenance}
        onClose={() => setMaintenanceVisible(false)}
        onChange={setVehicleMaintenance}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f5f5f7' },
  rootDark: { backgroundColor: '#0b1120' },
  content: { padding: 20, paddingBottom: 110, gap: 14 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  subtitle: { color: '#64748b', lineHeight: 21, marginBottom: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 17,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 13,
  },
  cardDark: { backgroundColor: '#111827', borderColor: '#334155' },
  badgeIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIconText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#d97706',
    letterSpacing: 0.5,
  },
  cardText: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: '#1e293b' },
  cardSub: { color: '#64748b', lineHeight: 19 },
  chevron: { fontSize: 26, color: '#94a3b8' },
  coming: {
    padding: 17,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  textDark: { color: '#f8fafc' },
  subDark: { color: '#94a3b8' },
});
