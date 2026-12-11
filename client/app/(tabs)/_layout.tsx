import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors, fontSize } from '../../theme';

// 底部四个主入口；拍照解题与设置放在首页右上角（见 components/ui 的 TopActions）
const ICONS: Record<string, string> = { index: '🏠', outline: '📚', wrong: '📕', community: '💬' };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 84,
          paddingTop: 8,
          paddingBottom: 24,
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
        tabBarItemStyle: { paddingTop: 2 },
        tabBarIconStyle: { height: 20, marginBottom: 0 },
        tabBarIcon: ({ color }) => <Text style={{ fontSize: 16, color, lineHeight: 20 }}>{ICONS[route.name] ?? '·'}</Text>,
      })}
    >
      <Tabs.Screen name="index" options={{ title: '首页' }} />
      <Tabs.Screen name="outline" options={{ title: '我的库' }} />
      <Tabs.Screen name="wrong" options={{ title: '错题' }} />
      <Tabs.Screen name="community" options={{ title: '社区' }} />
    </Tabs>
  );
}
