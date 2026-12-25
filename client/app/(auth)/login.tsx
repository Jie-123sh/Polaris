import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ErrorText, Field, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { colors, fontSize, spacing } from '../../theme';

export default function LoginScreen() {
  const { signIn, signInAsGuest } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ account?: string }>();
  const [account, setAccount] = useState(typeof params.account === 'string' ? params.account : '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);

  const submit = async () => {
    if (!account.trim() || password.length < 8) {
      setError('请填写数字账号，密码至少 8 位');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(account.trim(), password);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败');
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    setGuestBusy(true);
    setError(null);
    try {
      await signInAsGuest();
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : '游客登录失败');
    } finally {
      setGuestBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.brand}>
        <Text style={styles.logo}>Polaris</Text>
        <Text style={styles.tagline}>把笔记变成题，答错的题会自己回来找你</Text>
      </View>

      <ErrorText message={error} />

      <Field
        label="账号"
        value={account}
        onChangeText={setAccount}
        placeholder="输入分配给你的 8 位数字账号"
        autoCapitalize="none"
        keyboardType="default"
        autoComplete="username"
      />
      <Text style={styles.accountHint}>注册邮箱仅用于分配账号；老用户也可输注册邮箱登录一次自动补发数字账号</Text>
      <Field
        label="密码"
        value={password}
        onChangeText={setPassword}
        placeholder="至少 8 位"
        secureTextEntry
      />

      <Button
        label="登录"
        onPress={submit}
        loading={busy}
        disabled={guestBusy}
        style={{ marginTop: spacing.sm }}
      />

      <Button
        label="先逛逛，跳过登录"
        variant="ghost"
        onPress={skip}
        loading={guestBusy}
        disabled={busy}
        style={{ marginTop: spacing.sm }}
      />
      <Text style={styles.guestHint}>游客模式无需注册，数据留在这台设备，退出登录即清空</Text>

      <View style={styles.footer}>
        <Text style={styles.footerText}>还没有账号？</Text>
        <Link href="/register" style={styles.link}>
          去注册
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { marginTop: spacing.xxl, marginBottom: spacing.xxl },
  logo: { fontSize: 34, fontWeight: '800', color: colors.primary, letterSpacing: -0.5 },
  tagline: { marginTop: spacing.sm, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22 },
  accountHint: {
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl, gap: spacing.xs },
  guestHint: {
    marginTop: spacing.xs,
    textAlign: 'center',
    fontSize: fontSize.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  footerText: { color: colors.textMuted, fontSize: fontSize.body },
  link: { color: colors.primary, fontSize: fontSize.body, fontWeight: '600' },
});
