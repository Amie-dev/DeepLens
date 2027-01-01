import { requireOptionalNativeModule } from 'expo-modules-core';
import React, { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useApp } from '@/contexts/AppContext';

interface Props {
  children: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Glass card whose diagonal specular highlight tracks the phone's tilt
 * via Accelerometer (lazy-loaded so older dev clients never crash;
 * falls back to a gentle ambient glass shimmer).
 */
export function SpecularGlassCard({ children, style }: Props) {
  const { colors, themeMode } = useApp();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    if (requireOptionalNativeModule('ExponentAccelerometer')) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mod = require('expo-sensors/build/Accelerometer') as {
          Accelerometer?: {
            setUpdateInterval: (ms: number) => void;
            addListener: (cb: (d: { x: number; y: number }) => void) => { remove: () => void };
          };
        };
        if (mod?.Accelerometer) {
          mod.Accelerometer.setUpdateInterval(60);
          sub = mod.Accelerometer.addListener(({ x, y }) => {
            tiltX.value = withSpring(Math.max(-1, Math.min(1, x)) * 42, {
              damping: 20,
              stiffness: 120,
            });
            tiltY.value = withSpring(Math.max(-1, Math.min(1, y)) * 22, {
              damping: 20,
              stiffness: 120,
            });
          });
          return () => {
            sub?.remove();
          };
        }
      } catch {
        // Native sensor module unavailable — use subtle ambient sheen below
      }
    }

    tiltX.value = withRepeat(
      withTiming(38, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return undefined;
  }, [tiltX, tiltY]);

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tiltX.value },
      { translateY: tiltY.value },
      { rotate: '-18deg' },
    ],
  }));

  const sheenColor =
    themeMode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.45)';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.sheen, { backgroundColor: sheenColor }, highlightStyle]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  sheen: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    left: '28%',
    width: '32%',
    borderRadius: 24,
  },
});
