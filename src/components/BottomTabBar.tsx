import { BlurView } from 'expo-blur';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { translations } from '../i18n/translations';
import { useScheduleStore } from '../store/scheduleStore';

export type MainTab = 'daily' | 'calendar' | 'periodic' | 'other';

interface BottomTabBarProps {
  activeTab: MainTab;
  onChangeTab: (tab: MainTab) => void;
}

const TAB_KEYS: MainTab[] = ['daily', 'calendar', 'periodic', 'other'];

export function BottomTabBar({ activeTab, onChangeTab }: BottomTabBarProps) {
  const { language, theme } = useScheduleStore();
  const insets = useSafeAreaInsets();
  const dark = theme === 'dark';
  const t = translations[language];

  const [barWidth, setBarWidth] = useState(0);
  const [bubbleX] = useState(() => new Animated.Value(0));

  const tabs: { key: MainTab; label: string; icon: string }[] = [
    { key: 'daily', label: t.tabDaily, icon: '◷' },
    { key: 'calendar', label: t.tabCalendar, icon: '▦' },
    { key: 'periodic', label: language === 'vi' ? 'Định Kỳ' : 'Periodic', icon: '↻' },
    { key: 'other', label: t.tabOther, icon: '•••' },
  ];

  const activeIndex = Math.max(0, TAB_KEYS.indexOf(activeTab));
  const horizontalPadding = 5;
  const innerWidth = Math.max(0, barWidth - horizontalPadding * 2);
  const tabWidth = innerWidth / TAB_KEYS.length;

  useEffect(() => {
    if (tabWidth <= 0) return;
    Animated.spring(bubbleX, {
      toValue: activeIndex * tabWidth,
      useNativeDriver: true,
      damping: 20,
      stiffness: 230,
      mass: 0.75,
    }).start();
  }, [activeIndex, tabWidth, bubbleX]);

  const panResponder = useMemo(() => {
    const dragStartX = activeIndex * tabWidth;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        if (tabWidth <= 0) return;
        const maxX = tabWidth * (TAB_KEYS.length - 1);
        const nextX = Math.max(0, Math.min(maxX, dragStartX + gesture.dx));
        bubbleX.setValue(nextX);
      },
      onPanResponderRelease: (_, gesture) => {
        if (tabWidth <= 0) return;
        const maxX = tabWidth * (TAB_KEYS.length - 1);
        const rawX = Math.max(0, Math.min(maxX, dragStartX + gesture.dx));
        const targetIdx = Math.max(
          0,
          Math.min(TAB_KEYS.length - 1, Math.round(rawX / tabWidth)),
        );
        Animated.spring(bubbleX, {
          toValue: targetIdx * tabWidth,
          useNativeDriver: true,
          damping: 20,
          stiffness: 230,
          mass: 0.75,
        }).start();
        if (targetIdx !== activeIndex) {
          onChangeTab(TAB_KEYS[targetIdx]);
        }
      },
      onPanResponderTerminate: () => {
        if (tabWidth <= 0) return;
        Animated.spring(bubbleX, {
          toValue: activeIndex * tabWidth,
          useNativeDriver: true,
          damping: 20,
          stiffness: 230,
          mass: 0.75,
        }).start();
      },
    });
  }, [activeIndex, tabWidth, bubbleX, onChangeTab]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    if (w > 0 && w !== barWidth) {
      setBarWidth(w);
      bubbleX.setValue(activeIndex * ((w - horizontalPadding * 2) / TAB_KEYS.length));
    }
  };

  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(14, insets.bottom) }]}
      pointerEvents="box-none"
    >
      <BlurView
        intensity={dark ? 50 : 82}
        tint={dark ? 'dark' : 'light'}
        onLayout={handleLayout}
        style={[styles.bar, dark ? styles.darkBar : styles.lightBar]}
        {...panResponder.panHandlers}
      >
        {tabWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.bubble,
              dark ? styles.bubbleDark : styles.bubbleLight,
              {
                width: tabWidth,
                transform: [{ translateX: bubbleX }],
              },
            ]}
          />
        )}

        {tabs.map((item) => {
          const active = item.key === activeTab;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangeTab(item.key)}
              style={styles.item}
            >
              <Text
                style={[
                  styles.icon,
                  dark && styles.darkText,
                  active && styles.orange,
                ]}
              >
                {item.icon}
              </Text>
              <Text
                style={[
                  styles.label,
                  dark && styles.darkText,
                  active && styles.orange,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 30,
  },
  bar: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 34,
    paddingVertical: 5,
    paddingHorizontal: 5,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 8,
  },
  lightBar: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: 'rgba(226, 232, 240, 0.95)',
  },
  darkBar: {
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  bubble: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 5,
    borderRadius: 28,
  },
  bubbleLight: {
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
  },
  bubbleDark: {
    backgroundColor: 'rgba(249, 115, 22, 0.22)',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 28,
  },
  icon: {
    fontSize: 17,
    lineHeight: 20,
    fontWeight: '700',
    color: '#334155',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    color: '#334155',
  },
  darkText: {
    color: '#cbd5e1',
  },
  orange: {
    color: '#f97316',
    fontWeight: '800',
  },
});
