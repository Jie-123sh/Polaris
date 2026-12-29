import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform, View } from 'react-native';
import { usePreviewMode } from '../../lib/previewMode';
import { colors } from '../../theme';

// 底部五个主入口：首页 / 我的库 / 练习 / 错题 / 社区
const ICONS: Record<string, { active: keyof typeof Ionicons.glyphMap; idle: keyof typeof Ionicons.glyphMap }> = {
  index: { active: 'home', idle: 'home-outline' },
  outline: { active: 'library', idle: 'library-outline' },
  practice: { active: 'flash', idle: 'flash-outline' },
  wrong: { active: 'alert-circle', idle: 'alert-circle-outline' },
  community: { active: 'chatbubbles', idle: 'chatbubbles-outline' },
};

const isWeb = Platform.OS === 'web';

export default function TabsLayout() {
  const { mobilePreview } = usePreviewMode();
  const phoneStyle = mobilePreview || !isWeb;

  return (
    <Tabs
      screenOptions={({ route }) => {
        const icon = ICONS[route.name] ?? { active: 'ellipse', idle: 'ellipse-outline' };
        return {
          headerShown: false,
          tabBarLabelPosition: 'below-icon' as const,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarHideOnKeyboard: true,
          tabBarBackground: isWeb
            ? () => <View style={{ flex: 1, backgroundColor: phoneStyle ? colors.surface : colors.bg }} />
            : undefined,
          tabBarStyle: phoneStyle
            ? {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                height: isWeb ? 72 : 84,
                paddingTop: 8,
                paddingBottom: isWeb ? 10 : 24,
                ...(isWeb
                  ? { maxWidth: 430, width: '100%' as const, alignSelf: 'center' as const, marginBottom: 0, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#CBD5E1' }
                  : {}),
              }
            : {
                // 电脑浏览器宽屏模式：固定贴底的居中圆角胶囊（非悬浮，不会遮挡页面内容）
                width: '100%' as const,
                maxWidth: 560,
                alignSelf: 'center' as const,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 20,
                marginBottom: 10,
                height: 62,
                paddingTop: 6,
                paddingBottom: 8,
                boxShadow: '0 4px 20px rgba(18, 23, 42, 0.08)',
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
      <Tabs.Screen name="practice" options={{ title: '练习' }} />
      <Tabs.Screen name="wrong" options={{ title: '错题' }} />
      <Tabs.Screen name="community" options={{ title: '社区' }} />
    </Tabs>
  );
}
