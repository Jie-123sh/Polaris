import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, ErrorText, Field, Screen } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors, fontSize, radius, spacing } from '../theme';

type Panel = 'nickname' | 'password' | 'preset' | 'budget' | 'types' | null;

const PRESET_OPTIONS = [
  { id: 'balanced', label: '均衡提分包', desc: '思维导图回忆 → 对比表自测 → 刷题检验，适合日常' },
  { id: 'light', label: '碎片轻松包', desc: '听音频播客 → 速记单默背 → 迷你快测，适合通勤睡前' },
  { id: 'intensive', label: '薄弱攻坚包', desc: '对比表辨析 → 费曼复述 → 错题重练，适合考前冲刺' },
] as const;

const TYPE_OPTIONS = [
  { id: 'mindmap', label: '思维导图' },
  { id: 'compare', label: '易混对比表' },
  { id: 'cheatsheet', label: '一页速记单' },
  { id: 'podcast', label: '音频播客' },
  { id: 'feynman', label: '费曼复述' },
  { id: 'quiz', label: '刷题自测' },
] as const;

const BUDGET_OPTIONS = [20, 30, 40, 60];

export default function SettingsScreen() {
  const router = useRouter();
  const { user, signOut, refreshUser, updateProfile } = useAuth();

  const [panel, setPanel] = useState<Panel>(null);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [draftTypes, setDraftTypes] = useState<string[]>(user?.reviewTypes ?? []);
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
    if (next === 'nickname') setNickname(user?.nickname ?? '');
    if (next === 'types') setDraftTypes(user?.reviewTypes ?? []);
    setPanel(panel === next ? null : next);
    setConfirmClear(false);
    setConfirmDelete(false);
  };

  const savePref = async (patch: Record<string, unknown>, okText = '复习偏好已保存并同步') => {
    if (busy) return;
    setBusy(true);
    reset();
    try {
      await updateProfile(patch);
      setMessage(okText);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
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

  const currentPresetLabel =
    PRESET_OPTIONS.find((p) => p.id === (user?.reviewPreset ?? 'balanced'))?.label ?? '均衡提分包';
  const budget = user?.dailyMinutes ?? 40;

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
        <Text style={styles.groupLabel}>复习偏好（自动同步到首页默认复习方案）</Text>

        <Pressable style={styles.item} onPress={() => openPanel('preset')}>
          <Text style={styles.itemLabel}>默认复习方案</Text>
          <Text style={styles.itemValue}>{currentPresetLabel} ›</Text>
        </Pressable>
        {panel === 'preset' ? (
          <View style={styles.panel}>
            {PRESET_OPTIONS.map((opt) => {
              const on = (user?.reviewPreset ?? 'balanced') === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => void savePref({ reviewPreset: opt.id })}
                  style={[styles.optRow, on && styles.optRowOn]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optTitle}>{opt.label}{on ? '  ✓' : ''}</Text>
                    <Text style={styles.optDesc}>{opt.desc}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Pressable style={styles.item} onPress={() => openPanel('budget')}>
          <Text style={styles.itemLabel}>每日复习时间预算</Text>
          <Text style={styles.itemValue}>{budget} 分钟 ›</Text>
        </Pressable>
        {panel === 'budget' ? (
          <View style={styles.panel}>
            <Text style={styles.optDesc}>预设复习方案会按这个时间预算自动调整每步分钟数和刷题题量</Text>
            <View style={styles.chipRow}>
              {BUDGET_OPTIONS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => void savePref({ dailyMinutes: m })}
                  style={[styles.optChip, budget === m && styles.optChipOn]}
                >
                  <Text style={[styles.optChipText, budget === m && { color: '#fff' }]}>{m} 分钟</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <Pressable style={styles.item} onPress={() => openPanel('types')}>
          <Text style={styles.itemLabel}>自定义默认复习方式</Text>
          <Text style={styles.itemValue}>
            {user?.reviewTypes?.length ? `已自定义 ${user.reviewTypes.length} 项 ›` : '跟随方案配方 ›'}
          </Text>
        </Pressable>
        {panel === 'types' ? (
          <View style={styles.panel}>
            <Text style={styles.optDesc}>在首页「自由组合」里默认勾选的方式；留空则完全按所选预设方案配方走</Text>
            <View style={styles.chipRow}>
              {TYPE_OPTIONS.map((t) => {
                const on = draftTypes.includes(t.id);
                return (
                  <Pressable
                    key={t.id}
                    onPress={() =>
                      setDraftTypes((prev) => (prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]))
                    }
                    style={[styles.optChip, on && styles.optChipOn]}
                  >
                    <Text style={[styles.optChipText, on && { color: '#fff' }]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <Button
                label="保存默认方式"
                loading={busy}
                onPress={() =>
                  void savePref({ reviewTypes: draftTypes }).then(() => setPanel(null))
                }
                style={{ flex: 1 }}
              />
              <Button
                label="恢复跟随配方"
                variant="ghost"
                onPress={() => {
                  setDraftTypes([]);
                  void savePref({ reviewTypes: [] });
                }}
              />
            </View>
          </View>
        ) : null}

        <SwitchRow
          label="思维导图默认收起细枝先回忆"
          value={user?.reviewMindmapRecall ?? true}
          onToggle={() => void savePref({ reviewMindmapRecall: !(user?.reviewMindmapRecall ?? true) })}
        />
        <SwitchRow
          label="对比表默认遮盖答案列自测"
          value={user?.reviewCompareMask ?? true}
          onToggle={() => void savePref({ reviewCompareMask: !(user?.reviewCompareMask ?? true) })}
        />
        <SwitchRow
          label="速记单默认隐藏加粗关键词"
          value={user?.reviewCheatsheetMask ?? true}
          onToggle={() => void savePref({ reviewCheatsheetMask: !(user?.reviewCheatsheetMask ?? true) })}
        />
        <SwitchRow
          label="播客主持人提问后自动暂停思考"
          value={user?.reviewPodcastPause ?? false}
          onToggle={() => void savePref({ reviewPodcastPause: !(user?.reviewPodcastPause ?? false) })}
        />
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

function SwitchRow({ label, value, onToggle }: { label: string; value: boolean; onToggle: () => void }) {
  return (
    <Pressable style={styles.item} onPress={onToggle}>
      <Text style={[styles.itemLabel, { flex: 1, paddingRight: 8 }]}>{label}</Text>
      <View style={[styles.switchTrack, value && styles.switchTrackOn]}>
        <View style={[styles.switchDot, value && styles.switchDotOn]} />
      </View>
    </Pressable>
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
  panel: { paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: 8 },
  toast: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  toastText: { color: colors.success, fontSize: fontSize.caption, fontWeight: '600' },
  optRow: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  optRowOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  optTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  optDesc: { fontSize: fontSize.caption, color: colors.textMuted, marginTop: 3, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  optChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  optChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  optChipText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.text },
  switchTrack: { width: 40, height: 24, borderRadius: 12, backgroundColor: '#CBD5E1', justifyContent: 'center', paddingHorizontal: 2 },
  switchTrackOn: { backgroundColor: colors.primary },
  switchDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  switchDotOn: { alignSelf: 'flex-end' },
});
