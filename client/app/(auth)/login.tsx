import { t } from "../../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AuthBackdrop from '../../components/AuthBackdrop';
import { Button, ErrorText, Field, Screen } from '../../components/ui';
import { LanguagePill } from '../../components/LanguageToggle';
import { useAuth } from '../../lib/auth';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function LoginScreen() {
  const { signIn, signInAsGuest } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{account?: string;}>();
  const [account, setAccount] = useState(typeof params.account === 'string' ? params.account : '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);

  const submit = async () => {
    if (!account.trim() || password.length < 8) {
      setError(t("请填写数字账号，密码至少 8 位"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(account.trim(), password);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : t("登录失败"));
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
      setError(e instanceof Error ? e.message : t("游客登录失败"));
    } finally {
      setGuestBusy(false);
    }
  };

  return (
    <Screen backdrop={<AuthBackdrop />}>
      <LanguagePill style={{ marginBottom: spacing.sm }} />
      <View style={styles.hero}>
        <View style={styles.logoBadge}>
          <Ionicons name="sparkles" size={26} color="#fff" />
        </View>
        <Text style={styles.logo}>Polaris</Text>
        <Text style={styles.tagline}>{t("把笔记变成题，答错的题会自己回来找你")}</Text>
      </View>

      <View style={styles.panel}>
        <ErrorText message={error} />

        <Field
          label={t("账号")}
          value={account}
          onChangeText={setAccount}
          placeholder={t("输入分配给你的 8 位数字账号")}
          autoCapitalize="none"
          keyboardType="default"
          autoComplete="username"
        />
        <Text style={styles.accountHint}>{t("注册邮箱仅用于分配账号；老用户也可输注册邮箱登录一次自动补发数字账号")}</Text>
        <Field
          label={t("密码")}
          value={password}
          onChangeText={setPassword}
          placeholder={t("至少 8 位")}
          secureTextEntry
        />

        <Button
          label={t("登录")}
          size="lg"
          onPress={submit}
          loading={busy}
          disabled={guestBusy}
          style={{ marginTop: spacing.xs }}
        />
      </View>

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>{t("或")}</Text>
        <View style={styles.dividerLine} />
      </View>

      <Button
        label={t("先逛逛，跳过登录")}
        variant="text"
        onPress={skip}
        loading={guestBusy}
        disabled={busy}
        style={{ alignSelf: 'center' }}
      />
      <View style={styles.guestRow}>
        <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} style={{ marginTop: 1 }} />
        <Text style={styles.guestHint}>{t("游客模式无需注册，数据留在这台设备，退出登录即清空")}</Text>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>{t("还没有账号？")}</Text>
        <Link href="/register" style={styles.link}>{t("去注册")}

        </Link>
      </View>
    </Screen>);

}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xl },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    boxShadow: '0 10px 24px rgba(126, 155, 121, 0.30)'
  },
  logo: { fontSize: 32, fontWeight: '800', color: colors.text, letterSpacing: -0.6, lineHeight: 38 },
  tagline: { marginTop: 6, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22, textAlign: 'center' },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 10px 30px rgba(92, 78, 52, 0.06)'
  },
  accountHint: {
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    lineHeight: 18
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.lg },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: fontSize.caption, color: colors.textMuted },
  guestRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg
  },
  guestHint: {
    flexShrink: 1,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    lineHeight: 18
  },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl, gap: spacing.xs },
  footerText: { color: colors.textMuted, fontSize: fontSize.body },
  link: { color: colors.primaryDeep, fontSize: fontSize.body, fontWeight: '700' }
});