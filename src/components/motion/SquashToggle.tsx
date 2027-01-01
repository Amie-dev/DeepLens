import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useApp } from '@/contexts/AppContext';

interface Props {
  value: boolean;
  onValueChange: (next: boolean) => void | Promise<void>;
  disabled?: boolean;
}

const TRACK_W = 52;
const TRACK_H = 30;
const KNOB = 24;
const PAD = 3;
const TRAVEL = TRACK_W - KNOB - PAD * 2;

/**
 * Drop-physics switch: the knob squashes and stretches horizontally while
 * sliding across the track, then settles with a crisp spring.
 */
export function SquashToggle({ value, onValueChange, disabled }: Props) {
  const { colors } = useApp();
  const progress = useSharedValue(value ? 1 : 0);
  const stretch = useSharedValue(0);

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, {
      damping: 16,
      stiffness: 260,
      mass: 0.7,
    });
    stretch.value = withSequence(
      withTiming(1, { duration: 95 }),
      withSpring(0, { damping: 11, stiffness: 280 }),
    );
  }, [progress, stretch, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors.surfaceHover, colors.success],
    ),
  }));

  const knobStyle = useAnimatedStyle(() => {
    const scaleX = interpolate(stretch.value, [0, 1], [1, 1.38]);
    const scaleY = interpolate(stretch.value, [0, 1], [1, 0.74]);
    return {
      transform: [
        { translateX: progress.value * TRAVEL },
        { scaleX },
        { scaleY },
      ],
    };
  });

  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        void onValueChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.knob, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    padding: PAD,
    justifyContent: 'center',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 3,
    elevation: 2,
  },
});
