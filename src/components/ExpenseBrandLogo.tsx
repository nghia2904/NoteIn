import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ExpensePresetId } from '../expenses/types';

interface Props {
  presetId: ExpensePresetId;
  size?: number;
}

/**
 * Logo thương hiệu & tiện ích vẽ bằng hình học React Native thuần + LinearGradient
 * (không dùng emoji lỗi font, nét căng ở mọi kích thước từ ô lịch 16px tới thẻ 40px).
 */
export function ExpenseBrandLogo({ presetId, size = 34 }: Props) {
  const radius = Math.round(size * 0.28);
  const boxStyle = { width: size, height: size, borderRadius: radius };
  const fontScale = (ratio: number) => Math.max(8, Math.round(size * ratio));

  switch (presetId) {
    case 'youtube':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#FF0000' }]}>
          <View
            style={{
              width: 0,
              height: 0,
              marginLeft: Math.max(1, Math.round(size * 0.08)),
              borderTopWidth: Math.round(size * 0.2),
              borderBottomWidth: Math.round(size * 0.2),
              borderLeftWidth: Math.round(size * 0.34),
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: '#FFFFFF',
            }}
          />
        </View>
      );

    case 'capcut':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#111111' }]}>
          <View style={styles.rowCenter}>
            <View
              style={{
                width: Math.round(size * 0.28),
                height: Math.round(size * 0.28),
                borderTopWidth: Math.max(1.5, size * 0.08),
                borderRightWidth: Math.max(1.5, size * 0.08),
                borderColor: '#FFFFFF',
                transform: [{ rotate: '45deg' }],
                marginRight: -Math.round(size * 0.04),
              }}
            />
            <View
              style={{
                width: Math.round(size * 0.28),
                height: Math.round(size * 0.28),
                borderBottomWidth: Math.max(1.5, size * 0.08),
                borderLeftWidth: Math.max(1.5, size * 0.08),
                borderColor: '#FFFFFF',
                transform: [{ rotate: '45deg' }],
                marginLeft: -Math.round(size * 0.04),
              }}
            />
          </View>
        </View>
      );

    case 'gemini':
      return (
        <LinearGradient
          colors={['#2563EB', '#7C3AED', '#EC4899']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.center, boxStyle]}
        >
          {/* Ngôi sao 4 cánh Gemini */}
          <View
            style={{
              width: Math.round(size * 0.44),
              height: Math.round(size * 0.44),
              backgroundColor: '#FFFFFF',
              borderRadius: Math.round(size * 0.08),
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: Math.round(size * 0.14),
              height: Math.round(size * 0.14),
              borderRadius: Math.round(size * 0.07),
              backgroundColor: '#7C3AED',
            }}
          />
        </LinearGradient>
      );

    case 'chatgpt':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#10A37F' }]}>
          <View
            style={{
              width: Math.round(size * 0.54),
              height: Math.round(size * 0.54),
              borderRadius: Math.round(size * 0.27),
              borderWidth: Math.max(1.5, size * 0.085),
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: Math.round(size * 0.22),
                height: Math.round(size * 0.22),
                borderRadius: Math.round(size * 0.06),
                borderWidth: Math.max(1.2, size * 0.065),
                borderColor: '#FFFFFF',
                transform: [{ rotate: '45deg' }],
              }}
            />
          </View>
        </View>
      );

    case 'claude':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#D97757' }]}>
          {/* Tia nắng mặt trời Claude */}
          {[0, 45, 90, 135].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute',
                width: Math.round(size * 0.56),
                height: Math.max(1.6, size * 0.095),
                borderRadius: 2,
                backgroundColor: '#FFF7ED',
                transform: [{ rotate: `${deg}deg` }],
              }}
            />
          ))}
        </View>
      );

    case 'cursor':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#0F172A' }]}>
          <View
            style={{
              width: Math.round(size * 0.44),
              height: Math.round(size * 0.44),
              borderWidth: Math.max(1.5, size * 0.08),
              borderColor: '#F8FAFC',
              transform: [{ rotate: '45deg' }],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: Math.round(size * 0.18),
                height: Math.round(size * 0.18),
                backgroundColor: '#38BDF8',
              }}
            />
          </View>
        </View>
      );

    case 'canva':
      return (
        <LinearGradient
          colors={['#00C4CC', '#7D2AE8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.center, boxStyle]}
        >
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: fontScale(0.54),
              fontWeight: '900',
              fontStyle: 'italic',
            }}
          >
            C
          </Text>
        </LinearGradient>
      );

    case 'notion':
      return (
        <View
          style={[
            styles.center,
            boxStyle,
            {
              backgroundColor: '#FFFFFF',
              borderWidth: Math.max(1.5, size * 0.07),
              borderColor: '#111827',
            },
          ]}
        >
          <Text
            style={{
              color: '#111827',
              fontSize: fontScale(0.54),
              fontWeight: '900',
            }}
          >
            N
          </Text>
        </View>
      );

    case 'microsoft365': {
      const pane = Math.max(4, Math.round(size * 0.25));
      const gap = Math.max(1.5, Math.round(size * 0.06));
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#F1F5F9' }]}>
          <View style={{ gap }}>
            <View style={{ flexDirection: 'row', gap }}>
              <View style={{ width: pane, height: pane, backgroundColor: '#F25022' }} />
              <View style={{ width: pane, height: pane, backgroundColor: '#7FBA00' }} />
            </View>
            <View style={{ flexDirection: 'row', gap }}>
              <View style={{ width: pane, height: pane, backgroundColor: '#00A4EF' }} />
              <View style={{ width: pane, height: pane, backgroundColor: '#FFB900' }} />
            </View>
          </View>
        </View>
      );
    }

    case 'netflix':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#141414' }]}>
          <Text
            style={{
              color: '#E50914',
              fontSize: fontScale(0.6),
              fontWeight: '900',
            }}
          >
            N
          </Text>
        </View>
      );

    case 'spotify':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#1DB954' }]}>
          <View style={{ alignItems: 'center', gap: Math.max(1.5, size * 0.07) }}>
            <View
              style={{
                width: Math.round(size * 0.56),
                height: Math.max(1.6, size * 0.09),
                borderRadius: 4,
                backgroundColor: '#111827',
              }}
            />
            <View
              style={{
                width: Math.round(size * 0.44),
                height: Math.max(1.6, size * 0.09),
                borderRadius: 4,
                backgroundColor: '#111827',
              }}
            />
            <View
              style={{
                width: Math.round(size * 0.32),
                height: Math.max(1.6, size * 0.09),
                borderRadius: 4,
                backgroundColor: '#111827',
              }}
            />
          </View>
        </View>
      );

    case 'icloud':
      return (
        <LinearGradient
          colors={['#38BDF8', '#0284C7']}
          style={[styles.center, boxStyle]}
        >
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <View
              style={{
                width: Math.round(size * 0.54),
                height: Math.round(size * 0.28),
                borderRadius: Math.round(size * 0.14),
                backgroundColor: '#FFFFFF',
                marginTop: Math.round(size * 0.12),
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 0,
                width: Math.round(size * 0.3),
                height: Math.round(size * 0.3),
                borderRadius: Math.round(size * 0.15),
                backgroundColor: '#FFFFFF',
              }}
            />
          </View>
        </LinearGradient>
      );

    case 'google_one':
      return (
        <View
          style={[
            styles.center,
            boxStyle,
            {
              backgroundColor: '#FFFFFF',
              borderWidth: Math.max(1.5, size * 0.08),
              borderColor: '#2563EB',
            },
          ]}
        >
          <Text
            style={{
              color: '#2563EB',
              fontSize: fontScale(0.46),
              fontWeight: '900',
            }}
          >
            G1
          </Text>
        </View>
      );

    case 'mobile_data':
      return (
        <LinearGradient
          colors={['#FB923C', '#EA580C']}
          style={[styles.center, boxStyle]}
        >
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: fontScale(0.42),
              fontWeight: '900',
            }}
          >
            5G
          </Text>
        </LinearGradient>
      );

    case 'wifi':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#4F46E5' }]}>
          <View
            style={{
              width: Math.round(size * 0.54),
              height: Math.round(size * 0.54),
              borderRadius: Math.round(size * 0.27),
              borderTopWidth: Math.max(1.8, size * 0.09),
              borderColor: '#FFFFFF',
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: Math.round(size * 0.14),
            }}
          >
            <View
              style={{
                width: Math.round(size * 0.28),
                height: Math.round(size * 0.28),
                borderRadius: Math.round(size * 0.14),
                borderTopWidth: Math.max(1.6, size * 0.085),
                borderColor: '#FFFFFF',
                borderLeftColor: 'transparent',
                borderRightColor: 'transparent',
                borderBottomColor: 'transparent',
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              <View
                style={{
                  width: Math.max(3, Math.round(size * 0.12)),
                  height: Math.max(3, Math.round(size * 0.12)),
                  borderRadius: 6,
                  backgroundColor: '#FFFFFF',
                }}
              />
            </View>
          </View>
        </View>
      );

    case 'rent':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#D97706' }]}>
          {/* Mái nhà + Thân nhà */}
          <View style={{ alignItems: 'center' }}>
            <View
              style={{
                width: 0,
                height: 0,
                borderLeftWidth: Math.round(size * 0.28),
                borderRightWidth: Math.round(size * 0.28),
                borderBottomWidth: Math.round(size * 0.22),
                borderLeftColor: 'transparent',
                borderRightColor: 'transparent',
                borderBottomColor: '#FFFFFF',
              }}
            />
            <View
              style={{
                width: Math.round(size * 0.38),
                height: Math.round(size * 0.26),
                backgroundColor: '#FFFFFF',
                borderBottomLeftRadius: 2,
                borderBottomRightRadius: 2,
              }}
            />
          </View>
        </View>
      );

    case 'electricity':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#EAB308' }]}>
          <Text
            style={{
              color: '#111827',
              fontSize: fontScale(0.42),
              fontWeight: '900',
            }}
          >
            kW
          </Text>
        </View>
      );

    case 'water':
      return (
        <LinearGradient
          colors={['#38BDF8', '#0284C7']}
          style={[styles.center, boxStyle]}
        >
          {/* Giọt nước hình học */}
          <View
            style={{
              width: Math.round(size * 0.36),
              height: Math.round(size * 0.36),
              backgroundColor: '#FFFFFF',
              borderTopLeftRadius: 2,
              borderTopRightRadius: Math.round(size * 0.18),
              borderBottomLeftRadius: Math.round(size * 0.18),
              borderBottomRightRadius: Math.round(size * 0.18),
              transform: [{ rotate: '45deg' }],
              marginTop: Math.round(size * 0.06),
            }}
          />
        </LinearGradient>
      );

    case 'building_fee':
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#475569' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            <View
              style={{
                width: Math.round(size * 0.2),
                height: Math.round(size * 0.44),
                backgroundColor: '#FFFFFF',
                borderRadius: 1.5,
              }}
            />
            <View
              style={{
                width: Math.round(size * 0.2),
                height: Math.round(size * 0.3),
                backgroundColor: '#CBD5E1',
                borderRadius: 1.5,
              }}
            />
          </View>
        </View>
      );

    default:
      return (
        <View style={[styles.center, boxStyle, { backgroundColor: '#64748B' }]}>
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: fontScale(0.5),
              fontWeight: '900',
            }}
          >
            ₫
          </Text>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
