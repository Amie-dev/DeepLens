import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useApp } from '@/contexts/AppContext';
import { SpecularGlassCard } from './SpecularGlassCard';

export interface DeckCardItem {
  label: string;
  query: string;
  mode: string;
}

interface Props {
  items: DeckCardItem[];
  onSelect: (item: DeckCardItem) => void;
}

const CARD_W = 270;
const GAP = 12;
const STRIDE = CARD_W + GAP;

/**
 * Momentum-projected starter card deck with rubber-banding:
 * - #4 Uses flick velocity (translationX + velocityX * 0.22) to pick landing card
 * - #5 Past either edge, pulls at 0.5x half-speed and springs cleanly back
 */
export function MomentumDeck({ items, onSelect }: Props) {
  const { colors } = useApp();
  const [activeIndex, setActiveIndex] = useState(0);
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const maxOffset = Math.max(0, (items.length - 1) * STRIDE);

  const updateIndex = (idx: number) => {
    setActiveIndex(idx);
    void Haptics.selectionAsync();
  };

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = translateX.value;
    })
    .onUpdate((e) => {
      const raw = startX.value + e.translationX;
      // #5 Rubber banding: past left/right edge, pull at 0.5x half speed
      if (raw > 0) {
        translateX.value = raw * 0.5;
      } else if (raw < -maxOffset) {
        const overflow = raw + maxOffset;
        translateX.value = -maxOffset + overflow * 0.5;
      } else {
        translateX.value = raw;
      }
    })
    .onEnd((e) => {
      // #4 Momentum projection: predict landing position using flick velocity
      const projected = translateX.value + e.velocityX * 0.22;
      const targetIndex = Math.max(
        0,
        Math.min(items.length - 1, Math.round(-projected / STRIDE)),
      );
      translateX.value = withSpring(-targetIndex * STRIDE, {
        velocity: e.velocityX,
        damping: 18,
        stiffness: 180,
      });
      runOnJS(updateIndex)(targetIndex);
    });

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View style={styles.wrap}>
      <GestureDetector gesture={pan}>
        <View style={styles.viewport}>
          <Animated.View style={[styles.track, trackStyle]}>
            {items.map((item) => (
              <Pressable
                key={item.label}
                onPress={() => onSelect(item)}
                style={{ width: CARD_W }}
              >
                <SpecularGlassCard style={styles.card}>
                  <Text style={[styles.kicker, { color: colors.textMuted }]}>
                    {item.label}
                  </Text>
                  <Text style={[styles.query, { color: colors.text }]} numberOfLines={2}>
                    {item.query}
                  </Text>
                </SpecularGlassCard>
              </Pressable>
            ))}
          </Animated.View>
        </View>
      </GestureDetector>

      <View style={styles.dots}>
        {items.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                width: i === activeIndex ? 18 : 6,
                backgroundColor: i === activeIndex ? colors.text : colors.border,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', gap: 10, marginTop: 6 },
  viewport: { width: '100%', overflow: 'visible' },
  track: { flexDirection: 'row', gap: GAP, paddingHorizontal: 4 },
  card: { padding: 16, gap: 6, minHeight: 88, justifyContent: 'center' },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  query: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 6, borderRadius: 3 },
});
