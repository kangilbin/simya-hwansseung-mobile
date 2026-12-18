import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

type Props = {
  onPress: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** 눌렀을 때 축소 정도. 큰 요소일수록 1에 가깝게 */
  pressedScale?: number;
  haptic?: boolean;
  /** true 면 눌리지 않고 흐리게 표시 */
  disabled?: boolean;
  accessibilityLabel?: string;
};

function tick() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/** UI 스레드에서 도는 눌림 피드백. transform/opacity 만 애니메이션한다. */
export function PressableScale({
  onPress,
  children,
  style,
  pressedScale = 0.97,
  haptic = true,
  disabled = false,
  accessibilityLabel,
}: Props) {
  const pressed = useSharedValue(0);

  const tap = Gesture.Tap()
    .enabled(!disabled)
    .onBegin(() => {
      pressed.set(withTiming(1, { duration: 90 }));
    })
    .onFinalize(() => {
      pressed.set(withTiming(0, { duration: 180 }));
    })
    .onEnd((_e, success) => {
      if (!success) return;
      if (haptic) scheduleOnRN(tick);
      scheduleOnRN(onPress);
    });

  const animated = useAnimatedStyle(() => ({
    opacity: interpolate(pressed.get(), [0, 1], [1, 0.7]) * (disabled ? 0.35 : 1),
    transform: [{ scale: interpolate(pressed.get(), [0, 1], [1, pressedScale]) }],
  }));

  return (
    <GestureDetector gesture={tap}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel={accessibilityLabel}
        style={[style, animated]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
