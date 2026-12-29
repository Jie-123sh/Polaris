import { t } from "../lib/i18n";import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Avatar from '../components/Avatar';
import PersonalizeSheet from '../components/PersonalizeSheet';
import { useCustomization } from '../components/CustomizationProvider';
import { Button, CardBox, Chip, ErrorText, Field, Screen } from '../components/ui';
import { LanguageSegment } from '../components/LanguageToggle';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { AVATAR_PRESETS } from '../lib/customization';
import type { Library, Stats } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

type Panel = 'nickname' | 'password' | 'preset' | 'budget' | 'types' | null;

const PRESET_OPTIONS = [
{ id: 'balanced', get label() { return t("均衡提分包"); }, get desc() { return t("思维导图回忆 → 对比表自测 → 刷题检验，适合日常"); } },
{ id: 'light', get label() { return t("碎片轻松包"); }, get desc() { return t("听音频播客 → 速记单默背 → 迷你快测，适合通勤睡前"); } },
{ id: 'intensive', get label() { return t("薄弱攻坚包"); }, get desc() { return t("对比表辨析 → 费曼复述 → 错题重练，适合考前冲刺"); } }] as
const;

const TYPE_OPTIONS = [
{ id: 'mindmap', get label() { return t("思维导图"); } },
{ id: 'compare', get label() { return t("易混对比表"); } },
{ id: 'cheatsheet', get label() { return t("一页速记单"); } },
{ id: 'podcast', get label() { return t("音频播客"); } },
{ id: 'feynman', get label() { return t("费曼复述"); } },
{ id: 'quiz', get label() { return t("刷题自测"); } }] as
const;

const BUDGET_OPTIONS = [20, 30, 40, 60];

export default function SettingsScreen() {
  const router = useRouter();
  const { user, signOut, refreshUser, updateProfile } = useAuth();
  const { prefs, avatarPreset, setAvatar, resetAll } = useCustomization();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [counts, setCounts] = useState<{ folders: number; decks: number; docs: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([api.get<Library>('/library'), api.get<Stats>('/stats')])
        .then(([library, stats]) => {
          if (!cancelled) {
            setCounts({
              folders: library.summary.subjects,
              decks: stats.decks,
              docs: library.summary.documents,
            });
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const [panel, setPanel] = useState<Panel>(null);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [draftTypes, setDraftTypes] = useState<string[]>(user?.reviewTypes ?? []);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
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
    setConfirmReset(false);
  };

  const savePref = async (patch: Record<string, unknown>, okText = t("复习偏好已保存并同步")) => {
    if (busy) return;
    setBusy(true);
    reset();
    try {
      await updateProfile(patch);
      setMessage(okText);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("保存失败"));
    } finally {
      setBusy(false);
    }
  };

  const saveNickname = async () => {
    if (!nickname.trim()) {
      setError(t("昵称不能为空"));
      return;
    }
    setBusy(true);
    reset();
    try {
      await api.patch('/auth/profile', { nickname: nickname.trim() });
      await refreshUser();
      setMessage(t("昵称已更新"));
      setPanel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("保存失败"));
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (newPassword.length < 8) {
      setError(t("新密码至少 8 位"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("两次输入的新密码不一致"));
      return;
    }
    setBusy(true);
    reset();
    try {
      await api.post('/auth/password', { currentPassword, newPassword });
      setMessage(t("密码已修改，下次登录用新密码"));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPanel(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("修改失败"));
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
      const res = await api.post<{resolved: number;}>('/wrong-items/resolve-all');
      setMessage(res.resolved > 0 ? t("已清空 {0} 道错题", { 0: res.resolved }) : t("错题本本来就是空的"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("操作失败"));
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
      setError(e instanceof Error ? e.message : t("注销失败"));
      setBusy(false);
    }
  };

  const currentPresetLabel =
  PRESET_OPTIONS.find((p) => p.id === (user?.reviewPreset ?? 'balanced'))?.label ?? t("均衡提分包");
  const budget = user?.dailyMinutes ?? 40;
  const avatarLabelKey = AVATAR_PRESETS.find((item) => item.id === avatarPreset)?.labelKey ?? '默认首字';
  const folderCustom = new Set([
    ...Object.keys(prefs.folderIcons),
    ...Object.entries(prefs.folderPins).filter(([, pinned]) => pinned).map(([key]) => key),
  ]).size;
  const deckCustom = Object.values(prefs.deckStyles).filter(
    (style) => style.icon || style.color || style.pinned,
  ).length;
  const docCustom = Object.values(prefs.docMarks).filter(
    (mark) => mark.color || mark.starred || mark.pinned,
  ).length;
  const avatarCustom = avatarPreset !== 'initial' ? 1 : 0;
  const totalCustom = folderCustom + deckCustom + docCustom + avatarCustom;
  useEffect(() => {
    setConfirmReset(false);
  }, [totalCustom]);
  const restoreAll = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setError(null);
      setMessage(null);
      return;
    }
    resetAll();
    setConfirmReset(false);
    setError(null);
    setMessage(t("已恢复默认外观"));
  };

  return (
    <Screen>
      <ErrorText message={error} />
      {message ?
      <View style={styles.toast}>
          <Text style={styles.toastText}>{message}</Text>
        </View> :
      null}

      <CardBox>
        <Text style={styles.groupLabel}>{t("界面语言")}</Text>
        <LanguageSegment />
        <Text style={styles.optDesc}>{t("切换后立即生效，并同步到你的账号")}</Text>
      </CardBox>

      <CardBox>
        <View style={styles.sectionHead}>
          <Text style={styles.groupLabel}>{t("个性外观")}</Text>
          <Text style={styles.sectionSummary}>
            {totalCustom > 0 ? t("已自定义 {0} 项", { 0: totalCustom }) : t("均为默认")}
          </Text>
        </View>
        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => setAvatarOpen(true)}>
          <View style={styles.appearanceRow}>
            <Avatar size={40} preset={avatarPreset} name={user?.nickname ?? ''} />
            <View>
              <Text style={styles.itemLabel}>{t("头像")}</Text>
              <Text style={styles.itemValue}>{t("当前：{0}", { 0: t(avatarLabelKey) })}</Text>
            </View>
          </View>
          <Text style={styles.itemValue}>{t("更换 ›")}</Text>
        </Pressable>
        <View style={styles.appearanceBody}>
          <View style={styles.shortcutRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/outline' as never)}
              style={({ pressed }) => [styles.shortcutChip, pressed && styles.shortcutChipPressed]}>
              <Text style={styles.shortcutChipText}>
                {t("文件夹 {0} ›", { 0: counts ? counts.folders : '…' })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/' as never)}
              style={({ pressed }) => [styles.shortcutChip, pressed && styles.shortcutChipPressed]}>
              <Text style={styles.shortcutChipText}>
                {t("卡组 {0} ›", { 0: counts ? counts.decks : '…' })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/documents' as never)}
              style={({ pressed }) => [styles.shortcutChip, pressed && styles.shortcutChipPressed]}>
              <Text style={styles.shortcutChipText}>
                {t("文档 {0} ›", { 0: counts ? counts.docs : '…' })}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.appearanceHint}>
            {t("长按文件夹、卡组或文档即可更换样式、标色或置顶")}
          </Text>
          {totalCustom > 0 ?
          <Pressable
            onPress={restoreAll}
            accessibilityRole="button"
            accessibilityLabel={confirmReset ? t("再点一次确认恢复") : t("恢复全部默认")}
            style={({ pressed }) => [
            styles.resetBtn,
            confirmReset && styles.resetBtnConfirm,
            pressed && { opacity: 0.75 }]
            }>
              <Text style={[styles.resetBtnText, confirmReset && { color: colors.danger }]}>
                {confirmReset ? t("再点一次确认恢复") : t("恢复全部默认")}
              </Text>
            </Pressable> :
          null}
        </View>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>{t("账号")}</Text>

        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => openPanel('nickname')}>
          <Text style={styles.itemLabel}>{t("昵称")}</Text>
          <Text style={styles.itemValue}>{user?.nickname ?? ''} ›</Text>
        </Pressable>

        {panel === 'nickname' ?
        <View style={styles.panel}>
            <Field label={t("新昵称")} value={nickname} onChangeText={setNickname} maxLength={24} />
            <Button label={t("保存昵称")} size="sm" onPress={saveNickname} loading={busy} />
          </View> :
        null}

        {user?.guest ?
        <View style={styles.item}>
            <Text style={styles.itemLabel}>{t("账号类型")}</Text>
            <Text style={styles.itemValue}>{t("游客 · 无密码，退出即清空")}</Text>
          </View> :

        <>
            <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => openPanel('password')}>
              <Text style={styles.itemLabel}>{t("修改密码")}</Text>
              <Text style={styles.itemValue}>{t("已设置 ›")}</Text>
            </Pressable>

            {panel === 'password' ?
          <View style={styles.panel}>
                <Field
              label={t("当前密码")}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              placeholder={t("用于验证是你本人")}
            />
                <Field
              label={t("新密码")}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder={t("至少 8 位")}
            />
                <Field
              label={t("再输一次新密码")}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
            />
                <Button label={t("保存新密码")} size="sm" onPress={savePassword} loading={busy} />
              </View> :
          null}
          </>
        }

        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => router.push('/profile')}>
          <Text style={styles.itemLabel}>{t("个人信息")}</Text>
          <Text style={styles.itemValue}>{t("查看统计 ›")}</Text>
        </Pressable>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>{t("复习偏好（自动同步到首页默认复习方案）")}</Text>

        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => openPanel('preset')}>
          <Text style={styles.itemLabel}>{t("默认复习方案")}</Text>
          <Text style={styles.itemValue}>{currentPresetLabel} ›</Text>
        </Pressable>
        {panel === 'preset' ?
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
                </Pressable>);

          })}
          </View> :
        null}

        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => openPanel('budget')}>
          <Text style={styles.itemLabel}>{t("每日复习时间预算")}</Text>
          <Text style={styles.itemValue}>{t("{0} 分钟 ›", { 0: budget })}</Text>
        </Pressable>
        {panel === 'budget' ?
        <View style={styles.panel}>
            <Text style={styles.optDesc}>{t("预设复习方案会按这个时间预算自动调整每步分钟数和刷题题量")}</Text>
            <View style={styles.chipRow}>
              {BUDGET_OPTIONS.map((m) =>
            <Chip key={m} label={t("{0} 分钟", { 0: m })} active={budget === m} onPress={() => void savePref({ dailyMinutes: m })} />
            )}
            </View>
          </View> :
        null}

        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={() => openPanel('types')}>
          <Text style={styles.itemLabel}>{t("自定义默认复习方式")}</Text>
          <Text style={styles.itemValue}>
            {user?.reviewTypes?.length ? t("已自定义 {0} 项 ›", { 0: user.reviewTypes.length }) : t("跟随方案配方 ›")}
          </Text>
        </Pressable>
        {panel === 'types' ?
        <View style={styles.panel}>
            <Text style={styles.optDesc}>{t("在首页「自由组合」里默认勾选的方式；留空则完全按所选预设方案配方走")}</Text>
            <View style={styles.chipRow}>
              {TYPE_OPTIONS.map((t) =>
            <Chip
              key={t.id}
              label={t.label}
              active={draftTypes.includes(t.id)}
              onPress={() =>
              setDraftTypes((prev) => prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id])
              }
            />
            )}
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <Button
              label={t("保存默认方式")}
              size="sm"
              loading={busy}
              onPress={() =>
              void savePref({ reviewTypes: draftTypes }).then(() => setPanel(null))
              }
              style={{ flex: 1 }}
            />
              <Button
              label={t("恢复跟随配方")}
              size="sm"
              variant="outline"
              onPress={() => {
                setDraftTypes([]);
                void savePref({ reviewTypes: [] });
              }}
            />
            </View>
          </View> :
        null}

        <SwitchRow
          label={t("思维导图默认收起细枝先回忆")}
          value={user?.reviewMindmapRecall ?? true}
          onToggle={() => void savePref({ reviewMindmapRecall: !(user?.reviewMindmapRecall ?? true) })}
        />
        <SwitchRow
          label={t("对比表默认遮盖答案列自测")}
          value={user?.reviewCompareMask ?? true}
          onToggle={() => void savePref({ reviewCompareMask: !(user?.reviewCompareMask ?? true) })}
        />
        <SwitchRow
          label={t("速记单默认隐藏加粗关键词")}
          value={user?.reviewCheatsheetMask ?? true}
          onToggle={() => void savePref({ reviewCheatsheetMask: !(user?.reviewCheatsheetMask ?? true) })}
        />
        <SwitchRow
          label={t("播客主持人提问后自动暂停思考")}
          value={user?.reviewPodcastPause ?? false}
          onToggle={() => void savePref({ reviewPodcastPause: !(user?.reviewPodcastPause ?? false) })}
        />
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>{t("学习数据")}</Text>
        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={clearWrongItems}>
          <Text style={styles.itemLabel}>{confirmClear ? t("再点一次确认清空") : t("清空错题本")}</Text>
          <Text style={[styles.itemValue, confirmClear && { color: colors.danger }]}>
            {confirmClear ? t("不可撤销") : t("标记全部已掌握")}
          </Text>
        </Pressable>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>{t("关于")}</Text>
        <View style={styles.item}>
          <Text style={styles.itemLabel}>{t("版本")}</Text>
          <Text style={styles.itemValue}>Polaris 0.1.0</Text>
        </View>
        <View style={styles.item}>
          <Text style={styles.itemLabel}>{t("技术栈")}</Text>
          <Text style={styles.itemValue}>Expo + Express + Prisma</Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]}
          onPress={() => Linking.openURL('https://github.com/Jie-123sh/Polaris')}
        >
          <Text style={styles.itemLabel}>{t("源码仓库")}</Text>
          <Text style={styles.itemValue}>GitHub ›</Text>
        </Pressable>
      </CardBox>

      <CardBox>
        <Text style={styles.groupLabel}>{t("危险操作")}</Text>
        <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={deleteAccount}>
          <Text style={[styles.itemLabel, { color: colors.danger }]}>
            {confirmDelete ? t("再点一次彻底删除账号") : t("注销账号")}
          </Text>
          <Text style={[styles.itemValue, confirmDelete && { color: colors.danger }]}>
            {confirmDelete ? t("数据全部清空") : t("删除所有数据")}
          </Text>
        </Pressable>
      </CardBox>

      <Button label={t("退出登录")} variant="danger" onPress={signOut} style={{ marginTop: spacing.sm }} />

      <PersonalizeSheet
        visible={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        mode="avatar"
        previewTitle={user?.nickname ?? t("同学")}
        previewSubtitle={t("预设头像")}
        avatarPreset={avatarPreset}
        avatarName={user?.nickname ?? ''}
        onAvatar={setAvatar}
        onReset={() => setAvatar('initial')}
      />
    </Screen>);

}

function SwitchRow({ label, value, onToggle }: {label: string;value: boolean;onToggle: () => void;}) {
  return (
    <Pressable style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]} onPress={onToggle}>
      <Text style={[styles.itemLabel, { flex: 1, paddingRight: 8 }]}>{label}</Text>
      <View style={[styles.switchTrack, value && styles.switchTrackOn]}>
        <View style={[styles.switchDot, value && styles.switchDotOn]} />
      </View>
    </Pressable>);

}

const styles = StyleSheet.create({
  groupLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  itemLabel: { fontSize: fontSize.body, color: colors.text, fontWeight: '500' },
  itemValue: { fontSize: fontSize.caption, color: colors.textMuted },
  panel: { paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: 8 },
  toast: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md
  },
  toastText: { color: colors.success, fontSize: fontSize.caption, fontWeight: '600' },
  optRow: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  optRowOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  optTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  optDesc: { fontSize: fontSize.caption, color: colors.textMuted, marginTop: 3, lineHeight: 18 },
  appearanceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  sectionSummary: { fontSize: fontSize.caption, color: colors.textMuted },
  appearanceBody: { paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: 8 },
  appearanceHint: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  shortcutRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcutChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border
  },
  shortcutChipPressed: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  shortcutChipText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.text },
  resetBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  resetBtnConfirm: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  resetBtnText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.textMuted },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  optChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  optChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  optChipText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.text },
  switchTrack: { width: 40, height: 24, borderRadius: 12, backgroundColor: '#D8D0BE', justifyContent: 'center', paddingHorizontal: 2 },
  switchTrackOn: { backgroundColor: colors.primary },
  switchDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  switchDotOn: { alignSelf: 'flex-end' }
});