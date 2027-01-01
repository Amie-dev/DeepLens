import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useApp } from '@/contexts/AppContext';

interface Props {
  label: string;
  holdingLabel?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  durationMs?: number;
  variant?: 'danger' | 'accent';
  onConfirm: () => void | Promise<void>;
}

/**
 * Tactile hold-to-confirm button: fills smoothly over `durationMs` (default 1000ms)
 * while held; letting go early drains it cleanly back to 0%.
 */
export function HoldToConfirmButton({
  label,
  holdingLabel = 'Keep holding…',
  icon = 'trash-outline',
  durationMs = 1000,
  variant = 'danger',
  onConfirm,
}: Props) {
  const { colors } = useApp();
  const fill = useSharedValue(0);
  const scale = useSharedValue(1);
  const confirmedRef = useRef(false);
  const [holding, setHolding] = React.useState(false);

  const bgColor = variant === 'danger' ? colors.dangerSoft : colors.accentSoft;
  const fillColor = variant === 'danger' ? colors.danger : colors.accent;
  const textColor = variant === 'danger' ? colors.danger : colors.text;

  const fireConfirm = () => {
    if (confirmedRef.current) return;
    confirmedRef.current = true;
    setHolding(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void onConfirm();
    setTimeout(() => {
      confirmedRef.current = false;
      fill.value = withTiming(0, { duration: 250 });
    }, 350);
  };

  const handlePressIn = () => {
    confirmedRef.current = false;
    setHolding(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    scale.value = withTiming(0.97, { duration: 120 });
    fill.value = withTiming(
      1,
      { duration: durationMs, easing: Easing.linear },
      (finished) => {
        if (finished) {
          runOnJS(fireConfirm)();
        }
      },
    );
  };

  const handlePressOut = () => {
    setHolding(false);
    scale.value = withTiming(1, { duration: 150 });
    if (!confirmedRef.current) {
      // Early release smoothly drains back to empty
      fill.value = withTiming(0, {
        duration: Math.max(180, fill.value * 450),
        easing: Easing.out(Easing.cubic),
      });
    }
  };

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(fill.value * 1000) / 10}%`,
  }));

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut}>
      <Animated.View
        style={[
          styles.button,
          { backgroundColor: bgColor, borderColor: fillColor },
          wrapStyle,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.fill, { backgroundColor: fillColor }, fillStyle]}
        />
        <View style={styles.content}>
          <Ionicons
            name={icon}
            size={16}
            color={holding ? '#FFFFFF' : textColor}
          />
          <Text
            style={[
              styles.label,
              { color: holding ? '#FFFFFF' : textColor },
            ]}
          >
            {holding ? holdingLabel : label}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
});
