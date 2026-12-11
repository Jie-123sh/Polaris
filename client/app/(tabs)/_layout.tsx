import { Tabs } from 'expo-router';
import { colors, fontSize } from '../../theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: fontSize.caption, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: '卡组' }} />
      <Tabs.Screen name="wrong" options={{ title: '错题本' }} />
      <Tabs.Screen name="profile" options={{ title: '我的' }} />
    </Tabs>
  );
}
