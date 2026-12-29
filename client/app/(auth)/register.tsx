import { t } from "../../lib/i18n";import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../lib/api';
import type { User } from '../../lib/types';
import { Button, ErrorText, Field, PageTitle, Screen } from '../../components/ui';
import AuthBackdrop from '../../components/AuthBackdrop';
import { LanguagePill } from '../../components/LanguageToggle';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function RegisterScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [assignedAccount, setAssignedAccount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.includes('@')) {
      setError(t("邮箱格式不正确"));
      return;
    }
    if (password.length < 8) {
      setError(t("密码至少 8 位"));
      return;
    }
    if (password !== confirm) {
      setError(t("两次输入的密码不一致"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // 只创建账号，不自动写入登录态：避免 AuthGate 立刻把已登录用户弹回首页而看不到账号
      const result = await api.post<{user: User;}>('/auth/register', {
        email: email.trim().toLowerCase(),
        password
      });
      setAssignedAccount(result.user.account ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("注册失败"));
    } finally {
      setBusy(false);
    }
  };

  // 注册完成页：明确展示分配到的数字账号，用户确认后点按钮去登录页用账号登录
  if (assignedAccount) {
    return (
      <Screen backdrop={<AuthBackdrop />}>
        <PageTitle title={t("注册成功，请记好你的账号")} subtitle={t("登录不使用邮箱，下次用下面这串数字账号登录")} />

        <View style={styles.accountCard}>
          <Text style={styles.accountLabel}>{t("你的专属账号（8 位数字）")}</Text>
          <Text style={styles.accountNumber} selectable>
            {assignedAccount}
          </Text>
          <Text style={styles.accountTip}>{t("点选上方数字可复制；登录后点头像进「个人信息」也能随时查看")}

          </Text>
        </View>

        <View style={styles.howtoCard}>
          <Text style={styles.howtoTitle}>{t("下次怎么登录")}</Text>
          <Text style={styles.howtoLine}>{t("账号：{0}", { 0: assignedAccount })}</Text>
          <Text style={styles.howtoLine}>{t("密码：你刚才设置的密码")}</Text>
        </View>

        <Button
          label={t("记住了，去用账号登录")}
          size="lg"
          onPress={() =>
          router.replace({
            pathname: '/login',
            params: { account: assignedAccount }
          })
          }
        />
      </Screen>);

  }

  return (
    <Screen backdrop={<AuthBackdrop />}>
      <LanguagePill style={{ marginBottom: spacing.sm }} />
      <PageTitle title={t("创建账号")} subtitle={t("只需邮箱和密码，系统会分配一个专属数字账号供以后登录")} />

      <ErrorText message={error} />

      <Field
        label={t("邮箱")}
        value={email}
        onChangeText={setEmail}
        placeholder="you@mumail.ie"
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Field label={t("密码")} value={password} onChangeText={setPassword} placeholder={t("至少 8 位")} secureTextEntry />
      <Field label={t("确认密码")} value={confirm} onChangeText={setConfirm} placeholder={t("再输一次")} secureTextEntry />

      <Button label={t("注册并分配账号")} size="lg" onPress={submit} loading={busy} style={{ marginTop: spacing.sm }} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>{t("已经有账号？")}</Text>
        <Link href="/login" style={styles.link}>{t("去登录")}

        </Link>
      </View>
    </Screen>);

}

const styles = StyleSheet.create({
  accountCard: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg
  },
  accountLabel: { fontSize: fontSize.body, color: colors.textMuted },
  accountNumber: {
    marginTop: spacing.sm,
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.primaryDeep
  },
  accountTip: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center' },
  howtoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    gap: spacing.xs
  },
  howtoTitle: { fontSize: fontSize.caption, fontWeight: '700', color: colors.textMuted, marginBottom: 2 },
  howtoLine: { fontSize: fontSize.body, color: colors.text, fontWeight: '600' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl, gap: spacing.xs },
  footerText: { color: colors.textMuted, fontSize: fontSize.body },
  link: { color: colors.primaryDeep, fontSize: fontSize.body, fontWeight: '600' }
});