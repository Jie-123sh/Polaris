import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, ErrorText, Field, PageTitle, Screen } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { colors, fontSize, spacing } from '../../theme';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.includes('@')) {
      setError('邮箱格式不正确');
      return;
    }
    if (password.length < 8) {
      setError('密码至少 8 位');
      return;
    }
    if (password !== confirm) {
      setError('两次输入的密码不一致');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signUp(email.trim().toLowerCase(), password, nickname.trim() || email.split('@')[0] || '同学');
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : '注册失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageTitle title="创建账号" subtitle="注册后就能建卡组、练题、看错题本" />

      <ErrorText message={error} />

      <Field label="昵称" value={nickname} onChangeText={setNickname} placeholder="怎么称呼你" maxLength={24} />
      <Field
        label="邮箱"
        value={email}
        onChangeText={setEmail}
        placeholder="you@mumail.ie"
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Field label="密码" value={password} onChangeText={setPassword} placeholder="至少 8 位" secureTextEntry />
      <Field label="确认密码" value={confirm} onChangeText={setConfirm} placeholder="再输一次" secureTextEntry />

      <Button label="注册并登录" onPress={submit} loading={busy} style={{ marginTop: spacing.sm }} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>已经有账号？</Text>
        <Link href="/login" style={styles.link}>
          去登录
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl, gap: spacing.xs },
  footerText: { color: colors.textMuted, fontSize: fontSize.body },
  link: { color: colors.primary, fontSize: fontSize.body, fontWeight: '600' },
});
