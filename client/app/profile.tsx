import { t } from "../lib/i18n";import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Avatar from '../components/Avatar';
import PersonalizeSheet from '../components/PersonalizeSheet';
import { useCustomization } from '../components/CustomizationProvider';
import { Button, CardBox, Screen } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Stats } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { avatarPreset, setAvatar } = useCustomization();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      api.
      get<Stats>('/stats').
      then((res) => {
        if (!cancelled) setStats(res);
      }).
      catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const weeklyAnswered = stats?.last7Days.reduce((sum, day) => sum + day.answered, 0) ?? 0;
  const weeklyCorrect = stats?.last7Days.reduce((sum, day) => sum + day.correct, 0) ?? 0;
  const weeklyAccuracy = weeklyAnswered === 0 ? 0 : Math.round(weeklyCorrect / weeklyAnswered * 100);
  const joined = user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '';

  return (
    <Screen>
      <View style={styles.hero}>
        <Pressable
          onLongPress={() => setAvatarOpen(true)}
          delayLongPress={350}
          style={({ pressed }) => [styles.avatarBtn, pressed && { opacity: 0.8 }]}
          accessibilityLabel={t("更换头像")}
          accessibilityHint={t("长按头像可更换")}
        >
          <Avatar size={76} preset={avatarPreset} name={user?.nickname ?? ''} />
        </Pressable>
        <Pressable onPress={() => setAvatarOpen(true)} hitSlop={6}>
          <Text style={styles.avatarHint}>{t("长按头像可更换")}</Text>
        </Pressable>
        <Text style={styles.nickname}>{user?.nickname ?? t("同学")}</Text>
        {user?.account ?
        <Text style={styles.account} selectable>{t("登录账号：{0}", { 0:
            user.account })}
        </Text> :
        null}
        {!user?.guest && user?.email ? <Text style={styles.email}>{user.email}</Text> : null}
        {joined ? <Text style={styles.joined}>{t("加入于 {0}", { 0: joined })}</Text> : null}
        <Button
          label={t("修改资料")}
          size="sm"
          variant="soft"
          icon="create-outline"
          onPress={() => router.push('/settings')}
          style={{ marginTop: spacing.md }}
        />
      </View>

      <CardBox>
        <Text style={styles.sectionLabel}>{t("累计")}</Text>
        <Row label={t("练习次数")} value={t("{0} 次", { 0: stats?.attempts ?? 0 })} />
        <Row label={t("总正确率")} value={`${stats?.accuracy ?? 0}%`} />
        <Row label={t("待复习")} value={t("{0} 道", { 0: stats?.dueToday ?? 0 })} />
        <Row label={t("未解决错题")} value={t("{0} 道", { 0: stats?.openWrongItems ?? 0 })} />
      </CardBox>

      <CardBox>
        <Text style={styles.sectionLabel}>{t("最近 7 天")}</Text>
        <Row label={t("答题数")} value={t("{0} 道", { 0: weeklyAnswered })} />
        <Row label={t("本周正确率")} value={`${weeklyAccuracy}%`} />
        <View style={styles.bars}>
          {stats?.last7Days.map((day) => {
            const height = Math.min(48, day.answered * 6);
            return (
              <View key={day.date} style={styles.barColumn}>
                <View style={[styles.bar, { height: Math.max(4, height) }]} />
                <Text style={styles.barLabel}>{day.date.slice(5)}</Text>
              </View>);

          })}
        </View>
      </CardBox>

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

function Row({ label, value }: {label: string;value: string;}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>);

}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: spacing.xl },
  avatarBtn: { borderRadius: 40 },
  avatarHint: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  nickname: { marginTop: spacing.sm, fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  account: { marginTop: spacing.xs, fontSize: fontSize.body, fontWeight: '700', color: colors.primaryDeep },
  email: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  joined: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  editButton: {
    marginTop: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft
  },
  editText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.primary },
  sectionLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  rowLabel: { fontSize: fontSize.body, color: colors.textMuted },
  rowValue: { fontSize: fontSize.body, color: colors.text, fontWeight: '600' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md, height: 70 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '70%', borderRadius: 4, backgroundColor: colors.primary },
  barLabel: { fontSize: 10, color: colors.textMuted }
});