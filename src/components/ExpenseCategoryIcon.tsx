import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getManualCategory } from '../expenses/catalog';
import type { ManualCategoryId } from '../expenses/types';

interface Props {
  categoryId: ManualCategoryId;
  size?: number;
}

/**
 * Icon danh mục thu chi tối giản, sắc nét (không dùng emoji lỗi font trên iOS Simulator).
 */
export function ExpenseCategoryIcon({ categoryId, size = 30 }: Props) {
  const cat = getManualCategory(categoryId);
  const radius = Math.round(size * 0.34);

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: `${cat.color}1C`,
          borderColor: `${cat.color}55`,
        },
      ]}
    >
      <Text
        style={[
          styles.glyph,
          {
            color: cat.color,
            fontSize: Math.max(10, Math.round(size * 0.38)),
          },
        ]}
      >
        {cat.glyph}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
  },
  glyph: {
    fontWeight: '900',
    letterSpacing: -0.3,
  },
});
