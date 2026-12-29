import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../lib/auth';
import { PreviewModeProvider } from '../lib/previewMode';
import { ReviewSessionProvider } from '../components/ReviewSession';
import { colors } from '../theme';

/** 未登录统一送回登录页；已登录还停在登录页就送回首页 */
function AuthGate() {
  const { user, ready } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!user && !inAuthGroup) router.replace('/login');
    if (user && inAuthGroup) router.replace('/');
  }, [ready, user, segments, router]);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PreviewModeProvider>
        <AuthProvider>
          <ReviewSessionProvider>
            <StatusBar style="dark" />
            <AuthGate />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.text,
              }}
            >
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="deck/new" options={{ headerShown: true, title: '新建卡组' }} />
              <Stack.Screen name="deck/[id]" options={{ headerShown: true, title: '卡组详情' }} />
              <Stack.Screen name="quiz/[deckId]/index" options={{ headerShown: true, title: '练习' }} />
              <Stack.Screen name="quiz/[deckId]/result" options={{ headerShown: true, title: '本次成绩' }} />
              <Stack.Screen name="review" options={{ headerShown: true, title: '今日复习' }} />
              <Stack.Screen name="solve" options={{ headerShown: true, title: '拍照学习' }} />
              <Stack.Screen name="community/new" options={{ headerShown: true, title: '提问' }} />
              <Stack.Screen name="community/[id]" options={{ headerShown: true, title: '问题详情' }} />
              <Stack.Screen name="search" options={{ headerShown: true, title: '搜索与提问' }} />
              <Stack.Screen name="documents/index" options={{ headerShown: true, title: '我的文档' }} />
              <Stack.Screen name="documents/[id]" options={{ headerShown: true, title: '文档' }} />
              <Stack.Screen name="settings" options={{ headerShown: true, title: '设置' }} />
              <Stack.Screen name="profile" options={{ headerShown: true, title: '个人信息' }} />
            </Stack>
          </ReviewSessionProvider>
        </AuthProvider>
      </PreviewModeProvider>
    </SafeAreaProvider>
  );
}
