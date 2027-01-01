import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export interface IslandPayload {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  durationMs?: number;
}

interface IslandContextValue {
  showIsland: (payload: IslandPayload) => void;
}

const IslandContext = createContext<IslandContextValue>({
  showIsland: () => {},
});

/**
 * Dynamic Island morph notification: grows from a compact pill into a live
 * expanded card, stays visible, then shrinks smoothly back and hides.
 */
export function IslandProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [payload, setPayload] = useState<IslandPayload | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const expand = useSharedValue(0);
  const visible = useSharedValue(0);

  const dismiss = useCallback(() => {
    expand.value = withSpring(0, { damping: 18, stiffness: 260 });
    visible.value = withTiming(0, { duration: 240 });
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [expand, visible]);

  const showIsland = useCallback(
    (next: IslandPayload) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setPayload(next);
      visible.value = withTiming(1, { duration: 180 });
      expand.value = withSpring(1, { damping: 15, stiffness: 230 });
      timerRef.current = setTimeout(() => {
        dismiss();
      }, next.durationMs ?? 2800);
    },
    [dismiss, expand, visible],
  );

  const containerStyle = useAnimatedStyle(() => ({
    opacity: visible.value,
    transform: [
      { translateY: (1 - visible.value) * -28 },
      { scale: 0.78 + expand.value * 0.22 },
    ],
    width: 120 + expand.value * 210,
    borderRadius: 20 + expand.value * 4,
  }));

  const toneColor =
    payload?.tone === 'success'
      ? '#22C55E'
      : payload?.tone === 'warning'
        ? '#F59E0B'
        : payload?.tone === 'danger'
          ? '#EF4444'
          : '#60A5FA';

  return (
    <IslandContext.Provider value={{ showIsland }}>
      {children}
      <View
        pointerEvents="box-none"
        style={[styles.overlay, { top: Math.max(10, insets.top + 4) }]}
      >
        <Pressable onPress={dismiss}>
          <Animated.View style={[styles.island, containerStyle]}>
            <View style={[styles.dotWrap, { backgroundColor: `${toneColor}22` }]}>
              <Ionicons
                name={payload?.icon ?? 'sparkles'}
                size={16}
                color={toneColor}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {payload?.title ?? ''}
              </Text>
              {payload?.subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {payload.subtitle}
                </Text>
              ) : null}
            </View>
            <View style={[styles.liveDot, { backgroundColor: toneColor }]} />
          </Animated.View>
        </Pressable>
      </View>
    </IslandContext.Provider>
  );
}

export function useIsland() {
  return useContext(IslandContext);
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 999,
  },
  island: {
    minHeight: 46,
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  dotWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#FAFAFA',
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    color: '#A1A1AA',
    fontSize: 11,
    marginTop: 1,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
});
