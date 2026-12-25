import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { colors } from '../../theme';

// 底部四个主入口；拍照解题与设置放在首页右上角（见 components/ui 的 TopActions）
const ICONS: Record<string, { active: keyof typeof Ionicons.glyphMap; idle: keyof typeof Ionicons.glyphMap }> = {
  index: { active: 'home', idle: 'home-outline' },
  outline: { active: 'library', idle: 'library-outline' },
  wrong: { active: 'alert-circle', idle: 'alert-circle-outline' },
  community: { active: 'chatbubbles', idle: 'chatbubbles-outline' },
};

const isWeb = Platform.OS === 'web';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={({ route }) => {
        const icon = ICONS[route.name] ?? { active: 'ellipse', idle: 'ellipse-outline' };
        return {
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarHideOnKeyboard: true,
          tabBarStyle: isWeb
            ? {
                // 电脑浏览器里把底栏收成和内容同宽的居中胶囊，不横跨整屏
                width: '100%' as const,
                maxWidth: 560,
                alignSelf: 'center' as const,
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                borderLeftColor: colors.border,
                borderRightColor: colors.border,
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                height: 70,
                paddingTop: 8,
                paddingBottom: 10,
                boxShadow: '0 -6px 24px rgba(18, 23, 42, 0.06)',
              }
            : {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                height: 84,
                paddingTop: 8,
                paddingBottom: 24,
              },
          tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: '600' as const },
          tabBarItemStyle: { paddingTop: 2 },
          tabBarIconStyle: { height: 24, marginBottom: 0 },
          tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
            <Ionicons name={focused ? icon.active : icon.idle} size={22} color={color} />
          ),
        };
      }}
    >
      <Tabs.Screen name="index" options={{ title: '首页' }} />
      <Tabs.Screen name="outline" options={{ title: '我的库' }} />
      <Tabs.Screen name="wrong" options={{ title: '错题' }} />
      <Tabs.Screen name="community" options={{ title: '社区' }} />
    </Tabs>
  );
}
