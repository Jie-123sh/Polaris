import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, ErrorText, Field, Screen } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors, fontSize, radius, spacing } from '../theme';

type Panel = 'nickname' | 'password' | null;

export default function SettingsScreen() {
  const router = useRouter();
  const { user, signOut, refreshUser } = useAuth();

  const [panel, setPanel] = useState<Panel>(null);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reset = () => {
    setError(null);
    setMessage(null);
  };

  const openPanel = (next: Panel) => {
    reset();
    // 展开昵称面板时把当前昵称填进去，避免空框
    if (next === 'nickname') setNickname(user?.nickname ?? '');
    setPanel(panel === next ? null : next);
    setConfirmClear(false);
    setConfirmDelete(false);
  };

  const saveNickname = async () => {
    if (!nickname.trim()) {
      setError('昵称不能为空');
      return;
    }
    setBusy(true);
    reset();
    try {
      await api.patch('/auth/profile', { nickname: nickname.trim() });
      await refreshUser();
      setMessage('昵称已更新');
      setPanel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (newPassword.length < 8) {
      setError('新密码至少 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    setBusy(true);
    reset();
    try {
      await api.post('/auth/password', { currentPassword, newPassword });
      setMessage('密码已修改，下次登录用新密码');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPanel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改失败');
    } finally {
      setBusy(false);
    }
  };

  const clearWrongItems = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setMessage(null);
      setError(null);
      return;
    }
    setBusy(true);
    reset();
    try {
      const res = await api.post<{ resolved: number }>('/wrong-items/resolve-all');
      setMessage(res.resolved > 0 ? `已清空 ${res.resolved} 道错题` : '错题本本来就是空的');
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    } finally {
      setConfirmClear(false);
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      setMessage(null);
      setError(null);
      return;
    }
    setBusy(true);
    reset();
    try {
      await api.del('/auth/account');
      await signOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : '注销失败');
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ErrorText message={error} />
      {message ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{message}</Text>
        </View>
      ) : null}

      <CardBox>
        <Text style={styles.groupLabel}>账号</Text>

        <Pressable style={styles.item} onPress={() => openPanel('nickname')}>
          <Text style={styles.itemLabel}>昵称</Text>
          <Text style={styles.itemValue}>{user?.nickname ?? ''} ›</Text>
        </Pressable>

        {panel === 'nickname' ? (
          <View style={styles.panel}>
            <Field label="新昵称" value={nickname} onChangeText={setNickname} maxLength={24} />
            <Button label="保存昵称" onPress={saveNickname} loading={busy} />
          </View>
        ) : null}

        {user?.guest ? (
          <View style={styles.item}>
            <Text style={styles.itemLabel}>账号类型</Text>
            <Text style={styles.itemValue}>游客 · 无密码，退出即清空</Text>
          </View>
        ) : (
          <>
            <Pressable style={styles.item} onPress={() => openPanel('password')}>
              <Text style={styles.itemLabel}>修改密码</Text>
              <Text style={styles.itemValue}>已设置 ›</Text>
            </Pressable>

            {panel === 'password' ? (
              <View style={styles.panel}>
                <Field
                  label="当前密码"
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry
                  placeholder="用于验证是你本人"
                />
                <Field
                  label="新密码"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  placeholder="至少 8 位"
                />
                <Field
                  label="再输一次新密码"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                />
                <Button label="保存新密码" onPress={savePassword} loading={busy} />
              </View>
            ) : null}
          </>
        )}

        <Pressable style={styles.item} onPress={() => router.push('/profile')}>
          <Text style={styles.itemLabel}>个人信息</Text>
          <Text style={styles.itemValue}>查看统计 ›</Text>
        </Pressable>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>学习数据</Text>
        <Pressable style={styles.item} onPress={clearWrongItems}>
          <Text style={styles.itemLabel}>{confirmClear ? '再点一次确认清空' : '清空错题本'}</Text>
          <Text style={[styles.itemValue, confirmClear && { color: colors.danger }]}>
            {confirmClear ? '不可撤销' : '标记全部已掌握'}
          </Text>
        </Pressable>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>关于</Text>
        <View style={styles.item}>
          <Text style={styles.itemLabel}>版本</Text>
          <Text style={styles.itemValue}>Polaris 0.1.0</Text>
        </View>
        <View style={styles.item}>
          <Text style={styles.itemLabel}>技术栈</Text>
          <Text style={styles.itemValue}>Expo + Express + Prisma</Text>
        </View>
        <Pressable
          style={styles.item}
          onPress={() => Linking.openURL('https://github.com/Jie-123sh/Polaris')}
        >
          <Text style={styles.itemLabel}>源码仓库</Text>
          <Text style={styles.itemValue}>GitHub ›</Text>
        </Pressable>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>危险操作</Text>
        <Pressable style={styles.item} onPress={deleteAccount}>
          <Text style={[styles.itemLabel, { color: colors.danger }]}>
            {confirmDelete ? '再点一次彻底删除账号' : '注销账号'}
          </Text>
          <Text style={[styles.itemValue, confirmDelete && { color: colors.danger }]}>
            {confirmDelete ? '数据全部清空' : '删除所有数据'}
          </Text>
        </Pressable>
      </CardBox>

      <Button label="退出登录" variant="danger" onPress={signOut} style={{ marginTop: spacing.sm }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  groupLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemLabel: { fontSize: fontSize.body, color: colors.text, fontWeight: '500' },
  itemValue: { fontSize: fontSize.caption, color: colors.textMuted },
  panel: { paddingTop: spacing.sm, paddingBottom: spacing.xs },
  toast: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  toastText: { color: colors.success, fontSize: fontSize.caption, fontWeight: '600' },
});
