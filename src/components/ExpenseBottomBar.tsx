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

export type ExpenseTabKey = 'input' | 'calendar' | 'report' | 'recurring';

interface ExpenseBottomBarProps {
  activeTab: ExpenseTabKey;
  dark: boolean;
  bottomInset: number;
  onChangeTab: (tab: ExpenseTabKey) => void;
}

const TABS: { key: ExpenseTabKey; label: string; icon: string }[] = [
  { key: 'input', label: 'Nhập', icon: '✎' },
  { key: 'calendar', label: 'Lịch', icon: '▦' },
  { key: 'report', label: 'Báo cáo', icon: '◔' },
  { key: 'recurring', label: 'Định kỳ', icon: '↻' },
];

/**
 * Thanh 4 tab nổi bo tròn với bong bóng kính trượt mượt theo tay kéo (PanResponder + Animated.spring).
 */
export function ExpenseBottomBar({
  activeTab,
  dark,
  bottomInset,
  onChangeTab,
}: ExpenseBottomBarProps) {
  const [barWidth, setBarWidth] = useState(0);
  const [bubbleX] = useState(() => new Animated.Value(0));

  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => t.key === activeTab),
  );

  const horizontalPadding = 5;
  const innerWidth = Math.max(0, barWidth - horizontalPadding * 2);
  const tabWidth = innerWidth / TABS.length;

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
        const maxX = tabWidth * (TABS.length - 1);
        const nextX = Math.max(0, Math.min(maxX, dragStartX + gesture.dx));
        bubbleX.setValue(nextX);
      },
      onPanResponderRelease: (_, gesture) => {
        if (tabWidth <= 0) return;
        const maxX = tabWidth * (TABS.length - 1);
        const rawX = Math.max(0, Math.min(maxX, dragStartX + gesture.dx));
        const targetIdx = Math.max(
          0,
          Math.min(TABS.length - 1, Math.round(rawX / tabWidth)),
        );
        Animated.spring(bubbleX, {
          toValue: targetIdx * tabWidth,
          useNativeDriver: true,
          damping: 20,
          stiffness: 230,
          mass: 0.75,
        }).start();
        if (targetIdx !== activeIndex) {
          onChangeTab(TABS[targetIdx].key);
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
      bubbleX.setValue(activeIndex * ((w - horizontalPadding * 2) / TABS.length));
    }
  };

  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(14, bottomInset) }]}
      pointerEvents="box-none"
    >
      <BlurView
        intensity={dark ? 50 : 82}
        tint={dark ? 'dark' : 'light'}
        onLayout={handleLayout}
        style={[styles.bar, dark ? styles.barDark : styles.barLight]}
        {...panResponder.panHandlers}
      >
        {/* Bong bóng bo tròn trượt mượt qua lại giữa 4 tab */}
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

        {TABS.map((item) => {
          const active = item.key === activeTab;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangeTab(item.key)}
              style={styles.tabItem}
            >
              <Text
                style={[
                  styles.icon,
                  dark && styles.textDark,
                  active && styles.activeText,
                ]}
              >
                {item.icon}
              </Text>
              <Text
                style={[
                  styles.label,
                  dark && styles.textDark,
                  active && styles.activeText,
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
  barLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: 'rgba(226, 232, 240, 0.95)',
  },
  barDark: {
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
  tabItem: {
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
  textDark: {
    color: '#cbd5e1',
  },
  activeText: {
    color: '#f97316',
    fontWeight: '800',
  },
});
