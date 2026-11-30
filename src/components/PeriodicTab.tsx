import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatFullVnd, getMonthlyLedgerReport } from '../expenses/engine';
import {
  bmiCategoryLabel,
  calculateBmi,
  getHealthPartSummaries,
  summarizePeriodCycle,
} from '../health/engine';
import { getHomeItemSummaries } from '../home/engine';
import { useScheduleStore } from '../store/scheduleStore';
import { HealthMaintenanceModal } from './HealthMaintenanceModal';
import { HomeMaintenanceModal } from './HomeMaintenanceModal';
import { MonthlyExpensesModal } from './MonthlyExpensesModal';
import { VehicleMaintenanceModal } from './VehicleMaintenanceModal';

export function PeriodicTab() {
  const [maintenanceVisible, setMaintenanceVisible] = useState(false);
  const [healthVisible, setHealthVisible] = useState(false);
  const [homeVisible, setHomeVisible] = useState(false);
  const [expensesVisible, setExpensesVisible] = useState(false);
  const {
    vehicleMaintenance,
    setVehicleMaintenance,
    healthMaintenance,
    setHealthMaintenance,
    homeMaintenance,
    setHomeMaintenance,
    monthlyExpenses,
    setMonthlyExpenses,
    theme,
    hasHydrated,
  } = useScheduleStore();
  const dark = theme === 'dark';

  const healthSummary = healthMaintenance
    ? (() => {
        const bmi = calculateBmi(
          healthMaintenance.heightCm,
          healthMaintenance.weightKg,
        );
        const cycle = healthMaintenance.periodCycle
          ? summarizePeriodCycle(healthMaintenance.periodCycle)
          : null;
        if (cycle?.status === 'upcoming_soon') {
          return `BMI ${bmi.value} · Sắp tới kỳ sau ${cycle.daysUntilNext} ngày`;
        }
        const attention = getHealthPartSummaries(healthMaintenance).filter(
          (item) => item.status !== 'ok',
        ).length;
        return `BMI ${bmi.value} (${bmiCategoryLabel(bmi.category)}) · ${attention} mục cần chú ý`;
      })()
    : 'Chưa thiết lập';

  const homeSummary = homeMaintenance
    ? (() => {
        const enabled = getHomeItemSummaries(homeMaintenance).filter(
          (item) => item.enabled,
        );
        const attention = enabled.filter((item) => item.status !== 'ok').length;
        return attention > 0
          ? `${enabled.length} mục · ${attention} cần chú ý`
          : `${enabled.length} mục · Tất cả ổn`;
      })()
    : 'Chưa thiết lập';

  const now = new Date();
  const currentMonthExpenses = getMonthlyLedgerReport(
    monthlyExpenses,
    now.getFullYear(),
    now.getMonth(),
  );
  const expensesSummary =
    currentMonthExpenses.totalExpense > 0 || currentMonthExpenses.totalIncome > 0
      ? `Tháng ${now.getMonth() + 1}: Chi -${formatFullVnd(currentMonthExpenses.totalExpense)}`
      : 'Ghi chi tiêu, lịch, báo cáo & định kỳ';

  if (!hasHydrated) {
    return (
      <View style={[styles.root, dark && styles.rootDark]}>
        <Text style={[styles.subtitle, dark && styles.subDark]}>
          Đang tải dữ liệu định kỳ…
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, dark && styles.rootDark]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, dark && styles.textDark]}>Định Kỳ</Text>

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
                ? `${vehicleMaintenance.odo.toLocaleString('vi-VN')} km`
                : 'Chưa thiết lập'}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => setHealthVisible(true)}
          style={[styles.card, dark && styles.cardDark]}
        >
          <View style={[styles.badgeIconBox, styles.healthIconBox]}>
            <Text style={[styles.badgeIconText, styles.healthIconText]}>+</Text>
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, dark && styles.textDark]}>
              Sức khỏe
            </Text>
            <Text style={[styles.cardSub, dark && styles.subDark]}>
              {healthSummary}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => setHomeVisible(true)}
          style={[styles.card, dark && styles.cardDark]}
        >
          <View style={[styles.badgeIconBox, styles.homeIconBox]}>
            <Text style={[styles.badgeIconText, styles.homeIconText]}>NHÀ</Text>
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, dark && styles.textDark]}>
              Nhà cửa & Đồ gia dụng
            </Text>
            <Text style={[styles.cardSub, dark && styles.subDark]}>
              {homeSummary}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => setExpensesVisible(true)}
          style={[styles.card, dark && styles.cardDark]}
        >
          <View style={[styles.badgeIconBox, styles.expenseIconBox]}>
            <Text style={[styles.badgeIconText, styles.expenseIconText]}>₫</Text>
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.cardTitle, dark && styles.textDark]}>
              Chi phí
            </Text>
            <Text style={[styles.cardSub, dark && styles.subDark]}>
              {expensesSummary}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </ScrollView>

      <VehicleMaintenanceModal
        visible={maintenanceVisible}
        maintenance={vehicleMaintenance}
        onClose={() => setMaintenanceVisible(false)}
        onChange={setVehicleMaintenance}
      />
      <HealthMaintenanceModal
        visible={healthVisible}
        maintenance={healthMaintenance}
        onClose={() => setHealthVisible(false)}
        onChange={setHealthMaintenance}
      />
      <HomeMaintenanceModal
        visible={homeVisible}
        maintenance={homeMaintenance}
        onClose={() => setHomeVisible(false)}
        onChange={setHomeMaintenance}
      />
      <MonthlyExpensesModal
        visible={expensesVisible}
        expenses={monthlyExpenses}
        onClose={() => setExpensesVisible(false)}
        onChange={setMonthlyExpenses}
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
  healthIconBox: {
    backgroundColor: 'rgba(236, 72, 153, 0.14)',
    borderColor: 'rgba(236, 72, 153, 0.35)',
  },
  healthIconText: { color: '#db2777', fontSize: 24, lineHeight: 25 },
  homeIconBox: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
    borderColor: 'rgba(14, 165, 233, 0.35)',
  },
  homeIconText: { color: '#0284c7', fontSize: 12 },
  expenseIconBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  expenseIconText: { color: '#059669', fontSize: 20 },
  cardText: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: '#1e293b' },
  cardSub: { color: '#64748b', lineHeight: 19 },
  chevron: { fontSize: 26, color: '#94a3b8' },
  textDark: { color: '#f8fafc' },
  subDark: { color: '#94a3b8' },
});
