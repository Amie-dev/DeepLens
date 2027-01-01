import React from 'react';
import { Tabs } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import { LiquidGlassTabBar } from '@/components/motion/LiquidGlassTabBar';

export default function TabsLayout() {
  const { colors } = useApp();

  return (
    <Tabs
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Search',
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
        }}
      />
      <Tabs.Screen
        name="memory"
        options={{
          title: 'Memory',
        }}
      />
      <Tabs.Screen
        name="lookouts"
        options={{
          title: 'Lookouts',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
        }}
      />
    </Tabs>
  );
}
