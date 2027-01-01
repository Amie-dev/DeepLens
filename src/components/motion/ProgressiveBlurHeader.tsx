import React from 'react';
import { StyleSheet, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useApp } from '@/contexts/AppContext';

let NativeBlurView: React.ComponentType<{
  tint?: 'light' | 'dark' | 'default';
  intensity?: number;
  style?: object;
}> | null = null;

try {
  if (requireOptionalNativeModule('ExpoBlur')) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    NativeBlurView = require('expo-blur').BlurView ?? null;
  }
} catch {
  NativeBlurView = null;
}

/**
 * Progressive blur band that fades smoothly from 20px blur at the top edge
 * down to 0px blur below, using stacked BlurView slices (with safe fallback
 * when running inside a dev client built before expo-blur was installed).
 */
export function ProgressiveBlurHeader({ height = 88 }: { height?: number }) {
  const { themeMode } = useApp();
  const tint = themeMode === 'dark' ? 'dark' : 'light';

  const bands = [
    { top: 0, h: height * 0.36, intensity: 20, opacity: 0.72 },
    { top: height * 0.24, h: height * 0.34, intensity: 13, opacity: 0.44 },
    { top: height * 0.48, h: height * 0.3, intensity: 7, opacity: 0.22 },
    { top: height * 0.68, h: height * 0.26, intensity: 3, opacity: 0.08 },
  ];

  const bgRgb = themeMode === 'dark' ? '9,9,11' : '250,250,250';

  return (
    <View pointerEvents="none" style={[styles.wrap, { height }]}>
      {bands.map((b, i) =>
        NativeBlurView ? (
          <NativeBlurView
            key={i}
            tint={tint}
            intensity={b.intensity}
            style={[
              styles.band,
              {
                top: b.top,
                height: b.h,
                backgroundColor: `rgba(${bgRgb},${b.opacity * 0.55})`,
              },
            ]}
          />
        ) : (
          <View
            key={i}
            style={[
              styles.band,
              {
                top: b.top,
                height: b.h,
                backgroundColor: `rgba(${bgRgb},${b.opacity})`,
              },
            ]}
          />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
