import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors, fontSize } from '../../theme';

// 底部只留三个主入口；错题本与设置放在页面右上角（见 components/ui 的 TopActions）
const ICONS: Record<string, string> = { index: '🏠', outline: '📑', practice: '✏️' };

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
          height: 64,
          paddingTop: 6,
          paddingBottom: 10,
        },
        tabBarLabelStyle: { fontSize: fontSize.caption, fontWeight: '600' },
        tabBarIcon: ({ color }) => <Text style={{ fontSize: 15, color }}>{ICONS[route.name] ?? '·'}</Text>,
      })}
    >
      <Tabs.Screen name="index" options={{ title: '首页' }} />
      <Tabs.Screen name="outline" options={{ title: '提纲' }} />
      <Tabs.Screen name="practice" options={{ title: '问题' }} />
    </Tabs>
  );
}
