import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { StyleProp, ViewStyle } from 'react-native';
import { color, hairline } from '../design/tokens';

/** 아이콘은 지도 앱에서 흔히 쓰는 '내 위치'(머티리얼 my-location: 원 + 중심점 + 네 방향 눈금). */
type Props = {
  onPress: () => void;
  label: string;
  /** 위치를 따라가는 중이면 true: 버튼 배경을 진하게 채워서 표시 */
  active?: boolean;
  loading?: boolean;
  /** 지도 위에 띄울 때는 테두리가 있는 동그란 버튼, 입력줄 안에서는 테두리 없음 */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
};

export const LocateButton = memo(function LocateButton({ onPress, label, active = false, loading = false, floating = false, style }: Props) {
  const tint = floating && active ? color.inkInverse : color.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [styles.base, floating && styles.floating, floating && active && styles.floatingOn, pressed && styles.pressed, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
    >
      {loading ? <ActivityIndicator color={tint} /> : <MaterialIcons name="my-location" size={26} color={tint} accessible={false} />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  base: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  floating: { borderRadius: 24, backgroundColor: color.paper, borderWidth: hairline, borderColor: color.line },
  floatingOn: { backgroundColor: color.ink, borderColor: color.ink },
  pressed: { opacity: 0.6 },
});
