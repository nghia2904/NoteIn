import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getManualCategory } from '../expenses/catalog';
import type { ManualCategoryId } from '../expenses/types';

interface Props {
  categoryId: ManualCategoryId;
  size?: number;
}

/**
 * Icon đồ họa hình học thuần React Native cho từng danh mục thu/chi
 * (không dùng chữ viết tắt, không dùng emoji lỗi [?] trên iOS).
 */
export function ExpenseCategoryIcon({ categoryId, size = 32 }: Props) {
  const cat = getManualCategory(categoryId);
  const c = cat.color;
  const s = size;
  const radius = Math.round(s * 0.32);

  const renderGlyph = () => {
    switch (categoryId) {
      case 'food':
        // Đĩa tròn + nĩa bên trái + dao bên phải
        return (
          <View style={styles.rowCenter}>
            <View
              style={{
                width: Math.max(2, s * 0.08),
                height: s * 0.48,
                backgroundColor: c,
                borderRadius: 1,
                marginRight: s * 0.07,
              }}
            />
            <View
              style={{
                width: s * 0.36,
                height: s * 0.36,
                borderRadius: s * 0.18,
                borderWidth: Math.max(1.6, s * 0.065),
                borderColor: c,
              }}
            />
            <View
              style={{
                width: Math.max(2, s * 0.08),
                height: s * 0.48,
                backgroundColor: c,
                borderRadius: 1,
                marginLeft: s * 0.07,
              }}
            />
          </View>
        );

      case 'clothes':
        // Áo thun (2 tay áo + thân áo)
        return (
          <View style={{ alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View
                style={{
                  width: s * 0.14,
                  height: s * 0.22,
                  backgroundColor: c,
                  borderTopLeftRadius: 3,
                  borderBottomLeftRadius: 2,
                  transform: [{ rotate: '18deg' }],
                  marginRight: -1,
                }}
              />
              <View
                style={{
                  width: s * 0.34,
                  height: s * 0.46,
                  backgroundColor: c,
                  borderRadius: 3,
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    width: s * 0.15,
                    height: s * 0.09,
                    backgroundColor: '#FFFFFF',
                    borderBottomLeftRadius: 6,
                    borderBottomRightRadius: 6,
                  }}
                />
              </View>
              <View
                style={{
                  width: s * 0.14,
                  height: s * 0.22,
                  backgroundColor: c,
                  borderTopRightRadius: 3,
                  borderBottomRightRadius: 2,
                  transform: [{ rotate: '-18deg' }],
                  marginLeft: -1,
                }}
              />
            </View>
          </View>
        );

      case 'myself':
        // Hình người (đầu + vai)
        return (
          <View style={{ alignItems: 'center', gap: s * 0.05 }}>
            <View
              style={{
                width: s * 0.24,
                height: s * 0.24,
                borderRadius: s * 0.12,
                backgroundColor: c,
              }}
            />
            <View
              style={{
                width: s * 0.48,
                height: s * 0.22,
                borderTopLeftRadius: s * 0.2,
                borderTopRightRadius: s * 0.2,
                borderBottomLeftRadius: 3,
                borderBottomRightRadius: 3,
                backgroundColor: c,
              }}
            />
          </View>
        );

      case 'medical':
        // Dấu chữ thập y tế
        return (
          <View style={styles.center}>
            <View
              style={{
                width: s * 0.48,
                height: s * 0.16,
                borderRadius: 3,
                backgroundColor: c,
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: s * 0.16,
                height: s * 0.48,
                borderRadius: 3,
                backgroundColor: c,
              }}
            />
          </View>
        );

      case 'education':
        // Quyển sổ tay / sách có dòng chữ
        return (
          <View
            style={{
              width: s * 0.42,
              height: s * 0.5,
              borderRadius: 3,
              borderWidth: Math.max(1.6, s * 0.065),
              borderColor: c,
              padding: s * 0.07,
              justifyContent: 'space-evenly',
            }}
          >
            <View style={{ height: 2, backgroundColor: c, borderRadius: 1 }} />
            <View style={{ height: 2, backgroundColor: c, borderRadius: 1, width: '75%' }} />
            <View style={{ height: 2, backgroundColor: c, borderRadius: 1, width: '88%' }} />
          </View>
        );

      case 'transportation':
        // Đầu tàu / xe buýt (thân xe + kính lái + 2 đèn)
        return (
          <View style={{ alignItems: 'center' }}>
            <View
              style={{
                width: s * 0.44,
                height: s * 0.46,
                borderRadius: 6,
                borderWidth: Math.max(1.6, s * 0.065),
                borderColor: c,
                padding: s * 0.05,
                justifyContent: 'space-between',
              }}
            >
              <View
                style={{
                  height: s * 0.16,
                  backgroundColor: c,
                  borderRadius: 2,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingHorizontal: 2,
                }}
              >
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c }} />
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c }} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: s * 0.18, marginTop: 1 }}>
              <View style={{ width: 4, height: 3, backgroundColor: c, borderRadius: 1 }} />
              <View style={{ width: 4, height: 3, backgroundColor: c, borderRadius: 1 }} />
            </View>
          </View>
        );

      case 'contact_fee':
        // Điện thoại di động
        return (
          <View
            style={{
              width: s * 0.34,
              height: s * 0.52,
              borderRadius: 4,
              borderWidth: Math.max(1.6, s * 0.065),
              borderColor: c,
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: s * 0.05,
            }}
          >
            <View style={{ width: s * 0.12, height: 2, backgroundColor: c, borderRadius: 1 }} />
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c }} />
          </View>
        );

      case 'workout':
        // Tạ tập gym (2 đầu bánh tạ + thanh ngang)
        return (
          <View style={styles.rowCenter}>
            <View style={{ width: s * 0.1, height: s * 0.34, backgroundColor: c, borderRadius: 2 }} />
            <View
              style={{
                width: s * 0.07,
                height: s * 0.24,
                backgroundColor: c,
                borderRadius: 1.5,
                marginLeft: 1,
              }}
            />
            <View style={{ width: s * 0.24, height: Math.max(2.5, s * 0.08), backgroundColor: c }} />
            <View
              style={{
                width: s * 0.07,
                height: s * 0.24,
                backgroundColor: c,
                borderRadius: 1.5,
                marginRight: 1,
              }}
            />
            <View style={{ width: s * 0.1, height: s * 0.34, backgroundColor: c, borderRadius: 2 }} />
          </View>
        );

      case 'gift':
        // Hộp quà + ruy băng
        return (
          <View style={{ alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 2, marginBottom: 1 }}>
              <View
                style={{
                  width: s * 0.14,
                  height: s * 0.1,
                  borderRadius: 4,
                  borderWidth: 1.5,
                  borderColor: c,
                }}
              />
              <View
                style={{
                  width: s * 0.14,
                  height: s * 0.1,
                  borderRadius: 4,
                  borderWidth: 1.5,
                  borderColor: c,
                }}
              />
            </View>
            <View
              style={{
                width: s * 0.46,
                height: s * 0.36,
                borderRadius: 3,
                borderWidth: Math.max(1.6, s * 0.065),
                borderColor: c,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ position: 'absolute', width: 2, height: '100%', backgroundColor: c }} />
              <View style={{ position: 'absolute', width: '100%', height: 2, backgroundColor: c }} />
            </View>
          </View>
        );

      case 'entertainment':
        // Máy quay phim (2 cuộn phim trên + thân máy + ống kính)
        return (
          <View style={{ alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 3, marginBottom: 1 }}>
              <View
                style={{
                  width: s * 0.16,
                  height: s * 0.16,
                  borderRadius: s * 0.08,
                  borderWidth: 1.6,
                  borderColor: c,
                }}
              />
              <View
                style={{
                  width: s * 0.16,
                  height: s * 0.16,
                  borderRadius: s * 0.08,
                  borderWidth: 1.6,
                  borderColor: c,
                }}
              />
            </View>
            <View style={styles.rowCenter}>
              <View
                style={{
                  width: s * 0.36,
                  height: s * 0.24,
                  borderRadius: 3,
                  backgroundColor: c,
                }}
              />
              <View
                style={{
                  width: 0,
                  height: 0,
                  borderTopWidth: s * 0.1,
                  borderBottomWidth: s * 0.1,
                  borderRightWidth: s * 0.14,
                  borderTopColor: 'transparent',
                  borderBottomColor: 'transparent',
                  borderRightColor: c,
                  marginLeft: -1,
                }}
              />
            </View>
          </View>
        );

      case 'pet':
        // Dấu chân thú cưng (3 ngón + đệm lớn)
        return (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2.5 }}>
              <View style={{ width: s * 0.12, height: s * 0.14, borderRadius: 6, backgroundColor: c }} />
              <View
                style={{
                  width: s * 0.13,
                  height: s * 0.16,
                  borderRadius: 6,
                  backgroundColor: c,
                  marginBottom: 2,
                }}
              />
              <View style={{ width: s * 0.12, height: s * 0.14, borderRadius: 6, backgroundColor: c }} />
            </View>
            <View
              style={{
                width: s * 0.3,
                height: s * 0.22,
                borderRadius: s * 0.11,
                backgroundColor: c,
              }}
            />
          </View>
        );

      case 'party':
        // Pháo giấy / nón tiệc
        return (
          <View style={{ alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 4, marginBottom: 2 }}>
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c }} />
              <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: '#f59e0b' }} />
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#3b82f6' }} />
            </View>
            <View
              style={{
                width: 0,
                height: 0,
                borderLeftWidth: s * 0.18,
                borderRightWidth: s * 0.18,
                borderBottomWidth: s * 0.34,
                borderLeftColor: 'transparent',
                borderRightColor: 'transparent',
                borderBottomColor: c,
              }}
            />
          </View>
        );

      case 'house':
        // Ngôi nhà (mái tam giác + thân nhà + cửa)
        return (
          <View style={{ alignItems: 'center' }}>
            <View
              style={{
                width: 0,
                height: 0,
                borderLeftWidth: s * 0.28,
                borderRightWidth: s * 0.28,
                borderBottomWidth: s * 0.22,
                borderLeftColor: 'transparent',
                borderRightColor: 'transparent',
                borderBottomColor: c,
              }}
            />
            <View
              style={{
                width: s * 0.38,
                height: s * 0.26,
                backgroundColor: c,
                borderBottomLeftRadius: 2,
                borderBottomRightRadius: 2,
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              <View
                style={{
                  width: s * 0.12,
                  height: s * 0.14,
                  backgroundColor: '#FFFFFF',
                  borderTopLeftRadius: 2,
                  borderTopRightRadius: 2,
                }}
              />
            </View>
          </View>
        );

      case 'recurring':
        // Vòng lặp định kỳ
        return (
          <View
            style={{
              width: s * 0.44,
              height: s * 0.44,
              borderRadius: s * 0.22,
              borderWidth: Math.max(2, s * 0.08),
              borderColor: c,
              borderRightColor: 'transparent',
            }}
          />
        );

      case 'salary':
        // Tờ tiền / ví lương
        return (
          <View
            style={{
              width: s * 0.52,
              height: s * 0.34,
              borderRadius: 4,
              borderWidth: Math.max(1.8, s * 0.07),
              borderColor: c,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: s * 0.16,
                height: s * 0.16,
                borderRadius: s * 0.08,
                backgroundColor: c,
              }}
            />
          </View>
        );

      case 'bonus':
        // Ngôi sao thưởng (2 hình vuông xoay 45 độ)
        return (
          <View style={styles.center}>
            <View
              style={{
                width: s * 0.34,
                height: s * 0.34,
                backgroundColor: c,
                borderRadius: 3,
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: s * 0.34,
                height: s * 0.34,
                backgroundColor: c,
                borderRadius: 3,
                transform: [{ rotate: '45deg' }],
              }}
            />
          </View>
        );

      case 'business':
        // Cặp công việc
        return (
          <View style={{ alignItems: 'center' }}>
            <View
              style={{
                width: s * 0.2,
                height: s * 0.09,
                borderTopLeftRadius: 3,
                borderTopRightRadius: 3,
                borderWidth: 1.6,
                borderBottomWidth: 0,
                borderColor: c,
              }}
            />
            <View
              style={{
                width: s * 0.48,
                height: s * 0.32,
                borderRadius: 4,
                backgroundColor: c,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ width: s * 0.14, height: 3, backgroundColor: '#FFFFFF', borderRadius: 1 }} />
            </View>
          </View>
        );

      case 'investment':
        // Biểu đồ cột tăng trưởng
        return (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
            <View style={{ width: s * 0.11, height: s * 0.18, backgroundColor: c, borderRadius: 2 }} />
            <View style={{ width: s * 0.11, height: s * 0.3, backgroundColor: c, borderRadius: 2 }} />
            <View style={{ width: s * 0.11, height: s * 0.44, backgroundColor: c, borderRadius: 2 }} />
          </View>
        );

      case 'allowance':
        // Đồng xu xếp tầng
        return (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <View
              style={{
                width: s * 0.42,
                height: s * 0.13,
                borderRadius: 6,
                backgroundColor: c,
              }}
            />
            <View
              style={{
                width: s * 0.42,
                height: s * 0.13,
                borderRadius: 6,
                backgroundColor: c,
                opacity: 0.78,
              }}
            />
            <View
              style={{
                width: s * 0.42,
                height: s * 0.13,
                borderRadius: 6,
                backgroundColor: c,
                opacity: 0.56,
              }}
            />
          </View>
        );

      default:
        // Dấu cộng thu khác
        return (
          <View style={styles.center}>
            <View style={{ width: s * 0.42, height: s * 0.11, borderRadius: 3, backgroundColor: c }} />
            <View
              style={{
                position: 'absolute',
                width: s * 0.11,
                height: s * 0.42,
                borderRadius: 3,
                backgroundColor: c,
              }}
            />
          </View>
        );
    }
  };

  return (
    <View
      style={[
        styles.badge,
        {
          width: s,
          height: s,
          borderRadius: radius,
          backgroundColor: `${c}18`,
          borderColor: `${c}44`,
        },
      ]}
    >
      {renderGlyph()}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
