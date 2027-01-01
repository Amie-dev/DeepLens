import React, { useEffect } from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useApp } from '@/contexts/AppContext';

export interface OriginRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Props {
  visible: boolean;
  origin: OriginRect | null;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * #7 Origin-aware menu: grows smoothly out of the exact button tapped,
 * and shrinks back into it when closed.
 */
export function OriginMenu({ visible, origin, onClose, children }: Props) {
  const { colors } = useApp();
  const progress = useSharedValue(0);
  const { width: screenW, height: screenH } = Dimensions.get('window');

  useEffect(() => {
    if (visible) {
      progress.value = withSpring(1, { damping: 18, stiffness: 260, mass: 0.7 });
    } else {
      progress.value = 0;
    }
  }, [progress, visible]);

  const handleClose = () => {
    progress.value = withTiming(0, { duration: 180 }, (finished) => {
      if (finished) {
        runOnJS(onClose)();
      }
    });
  };

  const menuW = Math.min(280, screenW - 32);
  const targetLeft = origin
    ? Math.max(16, Math.min(screenW - menuW - 16, origin.x + origin.width - menuW))
    : (screenW - menuW) / 2;
  const targetTop = origin ? Math.min(screenH - 280, origin.y + origin.height + 8) : 120;

  const deltaX = origin ? origin.x + origin.width / 2 - (targetLeft + menuW / 2) : 0;
  const deltaY = origin ? origin.y + origin.height / 2 - (targetTop + 90) : -24;

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateX: (1 - progress.value) * deltaX },
      { translateY: (1 - progress.value) * deltaY },
      { scale: 0.18 + progress.value * 0.82 },
    ],
  }));

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={handleClose}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, backdropStyle]}
        />
        <Animated.View
          style={[
            styles.menu,
            {
              width: menuW,
              left: targetLeft,
              top: targetTop,
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
            cardStyle,
          ]}
        >
          <View>{children}</View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.38,
    shadowRadius: 22,
    elevation: 12,
  },
});
