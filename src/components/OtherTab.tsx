import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { translations } from '../i18n/translations';
import { useScheduleStore } from '../store/scheduleStore';
import type { TimelineItem } from '../types/schedule';

interface OtherTabProps {
  timeline?: TimelineItem[];
  onSyncOS?: () => void;
  onOpenAddDaily?: () => void;
  androidNotificationEnabled?: boolean;
  onToggleAndroidNotification?: () => void;
}

/**
 * Biểu tượng quả địa cầu hình học thuần React Native (tránh lỗi ký tự [?] trên iOS).
 */
function GlobeIcon({ color }: { color: string }) {
  return (
    <View style={[styles.globeOuter, { borderColor: color }]}>
      <View style={[styles.globeMeridian, { borderColor: color }]} />
      <View style={[styles.globeEquator, { backgroundColor: color }]} />
    </View>
  );
}

export function OtherTab(_props: OtherTabProps) {
  const { language, theme, setLanguage, setTheme } = useScheduleStore();
  const isDark = theme === 'dark';
  const t = translations[language];

  const handleToggleLanguage = () => {
    setLanguage(language === 'en' ? 'vi' : 'en');
  };

  const handleToggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={[styles.headerTitle, isDark && styles.textDark]}>
          {t.otherTitle}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.groupCard, isDark && styles.groupCardDark]}>
          {/* 1. Language / Ngôn ngữ (1 chạm chuyển đổi Anh <-> Việt) */}
          <Pressable
            accessibilityRole="button"
            onPress={handleToggleLanguage}
            style={styles.row}
          >
            <View style={styles.iconBox}>
              <GlobeIcon color="#f27821" />
            </View>
            <Text style={[styles.rowTitle, isDark && styles.textDark]}>
              {language === 'en' ? 'Language' : 'Ngôn ngữ'}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <View style={[styles.divider, isDark && styles.dividerDark]} />

          {/* 2. Theme colour (1 chạm đổi màu, logo là ô vuông màu hiện tại của app) */}
          <Pressable
            accessibilityRole="button"
            onPress={handleToggleTheme}
            style={styles.row}
          >
            <View style={styles.iconBox}>
              <View
                style={[
                  styles.themeSwatch,
                  isDark ? styles.themeSwatchDark : styles.themeSwatchLight,
                ]}
              />
            </View>
            <Text style={[styles.rowTitle, isDark && styles.textDark]}>
              Theme colour
            </Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1e293b',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 115,
  },
  groupCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  groupCardDark: {
    backgroundColor: '#111827',
    borderColor: '#334155',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
  },
  iconBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  globeOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  globeMeridian: {
    position: 'absolute',
    width: 11,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.4,
  },
  globeEquator: {
    width: 22,
    height: 1.6,
  },
  themeSwatch: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.8,
  },
  themeSwatchLight: {
    backgroundColor: '#f5f5f7',
    borderColor: '#94a3b8',
  },
  themeSwatchDark: {
    backgroundColor: '#0b1120',
    borderColor: '#64748b',
  },
  rowTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
  },
  chevron: {
    fontSize: 22,
    color: '#94a3b8',
    marginLeft: 8,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#e2e8f0',
    marginLeft: 46,
  },
  dividerDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  textDark: {
    color: '#f8fafc',
  },
});
