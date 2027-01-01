import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';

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

function GlassLayer({
  tint,
  intensity,
  bg,
}: {
  tint: 'light' | 'dark';
  intensity: number;
  bg: string;
}) {
  if (NativeBlurView) {
    return (
      <NativeBlurView
        tint={tint}
        intensity={intensity}
        style={[StyleSheet.absoluteFill, { backgroundColor: bg }]}
      />
    );
  }
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: bg }]} />;
}
import * as Haptics from 'expo-haptics';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useApp } from '@/contexts/AppContext';

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'search-outline',
  history: 'time-outline',
  memory: 'bookmark-outline',
  lookouts: 'telescope-outline',
  settings: 'settings-outline',
};

const TAB_LABELS: Record<string, string> = {
  index: 'Search',
  history: 'History',
  memory: 'Memory',
  lookouts: 'Lookouts',
  settings: 'Settings',
};

interface TabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  emitter: {
    emit: (options: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented?: boolean;
    };
  };
  navigateToTab: (routeKey: string) => void;
}

/**
 * Floating Liquid Glass Pill tab bar with a clear glass lens indicator
 * that stretches & magnifies/bends icons as it slides between tabs.
 */
export function LiquidGlassTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { colors, themeMode } = useApp();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const activeIdx = useSharedValue(state.index);
  const lensStretch = useSharedValue(0);

  const tabCount = state.routes.length;
  const tabWidth = barWidth > 0 ? (barWidth - 8) / tabCount : 56;

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEv, () => setKeyboardVisible(true));
    const h = Keyboard.addListener(hideEv, () => setKeyboardVisible(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  useEffect(() => {
    activeIdx.value = withSpring(state.index, {
      damping: 17,
      stiffness: 230,
      mass: 0.75,
    });
    lensStretch.value = withSequence(
      withTiming(1, { duration: 100 }),
      withSpring(0, { damping: 12, stiffness: 250 }),
    );
  }, [activeIdx, lensStretch, state.index]);

  const lensStyle = useAnimatedStyle(() => {
    const scaleX = interpolate(lensStretch.value, [0, 1], [1, 1.2]);
    const scaleY = interpolate(lensStretch.value, [0, 1], [1, 0.9]);
    return {
      width: Math.max(44, tabWidth),
      transform: [
        { translateX: activeIdx.value * tabWidth },
        { scaleX },
        { scaleY },
      ],
    };
  });

  if (keyboardVisible) {
    return null;
  }

  const glassTint = themeMode === 'dark' ? 'dark' : 'light';
  const glassBg =
    themeMode === 'dark' ? 'rgba(20, 20, 24, 0.62)' : 'rgba(255, 255, 255, 0.72)';
  const lensBg =
    themeMode === 'dark' ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.88)';
  const lensBorder =
    themeMode === 'dark' ? 'rgba(255, 255, 255, 0.32)' : 'rgba(0, 0, 0, 0.12)';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outer,
        { bottom: Math.max(10, insets.bottom + 6) },
      ]}
    >
      <View
        style={[styles.pillOuter, { borderColor: lensBorder }]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        <GlassLayer tint={glassTint} intensity={42} bg={glassBg} />
        {barWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lens,
              { backgroundColor: lensBg, borderColor: lensBorder },
              lensStyle,
            ]}
          />
        )}
        <View style={styles.tabsInner}>
          {state.routes.map((route, idx) => {
            const isFocused = state.index === idx;
            return (
              <TabIconItem
                key={route.key}
                index={idx}
                activeIdx={activeIdx}
                icon={TAB_ICONS[route.name] ?? 'ellipse-outline'}
                label={TAB_LABELS[route.name] ?? route.name}
                focused={isFocused}
                activeColor={colors.text}
                inactiveColor={colors.textMuted}
                onPress={() => {
                  const event = emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!isFocused && !event.defaultPrevented) {
                    void Haptics.selectionAsync();
                    navigateToTab(route.key);
                  }
                }}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

function TabIconItem({
  index,
  activeIdx,
  icon,
  label,
  focused,
  activeColor,
  inactiveColor,
  onPress,
}: {
  index: number;
  activeIdx: SharedValue<number>;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  focused: boolean;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
}) {
  // Subtle optical magnification / bend as the glass lens passes over each icon
  const iconStyle = useAnimatedStyle(() => {
    const dist = Math.abs(activeIdx.value - index);
    const scale = interpolate(dist, [0, 0.6, 1.2], [1.22, 1.08, 0.94], 'clamp');
    const tilt = interpolate(activeIdx.value - index, [-1, 0, 1], [-0.08, 0, 0.08], 'clamp');
    return {
      transform: [{ scale }, { skewX: `${tilt}rad` }],
    };
  });

  return (
    <Pressable onPress={onPress} style={styles.tabItem}>
      <Animated.View style={iconStyle}>
        <Ionicons name={icon} size={19} color={focused ? activeColor : inactiveColor} />
      </Animated.View>
      <Text
        style={[
          styles.tabLabel,
          { color: focused ? activeColor : inactiveColor, fontWeight: focused ? '700' : '500' },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 40,
  },
  pillOuter: {
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 4,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 8,
  },
  tabsInner: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  lens: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 25,
    borderWidth: 1,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    height: '100%',
  },
  tabLabel: {
    fontSize: 9.5,
  },
});
