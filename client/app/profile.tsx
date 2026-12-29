import { t, formatLocaleDate } from "../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Avatar from '../components/Avatar';
import PersonalizeSheet from '../components/PersonalizeSheet';
import { useCustomization } from '../components/CustomizationProvider';
import { CardBox, Screen } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Library, Stats } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { avatarPreset, setAvatar } = useCustomization();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [library, setLibrary] = useState<Library['summary'] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      api.
      get<Stats>('/stats').
      then((res) => {
        if (!cancelled) setStats(res);
      }).
      catch(() => undefined);
      api.
      get<Library>('/library').
      then((res) => {
        if (!cancelled) setLibrary(res.summary);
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
  const activeDays = stats?.last7Days.filter((day) => day.answered > 0).length ?? 0;
  const last7Days = stats?.last7Days ?? [];
  const maxAnswered = Math.max(1, ...last7Days.map((day) => day.answered));
  const joined = user?.createdAt ?
  formatLocaleDate(new Date(user.createdAt), { year: 'numeric', month: 'short', day: 'numeric' }) :
  '';
  const practicedPct = library && library.documents > 0 ?
  Math.min(100, Math.round(library.practiced / library.documents * 100)) :
  0;

  const overviewTiles: { icon: IconName; label: string; value: string; tint: string; color: string }[] = [
  {
    icon: 'repeat-outline',
    label: t("练习次数"),
    value: t("{0} 次", { 0: stats?.attempts ?? 0 }),
    tint: colors.primarySoft,
    color: colors.primaryDeep
  },
  {
    icon: 'checkmark-circle-outline',
    label: t("总正确率"),
    value: `${stats?.accuracy ?? 0}%`,
    tint: colors.accentSoft,
    color: colors.accentDeep
  },
  {
    icon: 'time-outline',
    label: t("待复习"),
    value: t("{0} 道", { 0: stats?.dueToday ?? 0 }),
    tint: colors.warningSoft,
    color: colors.warning
  },
  {
    icon: 'alert-circle-outline',
    label: t("未解决错题"),
    value: t("{0} 道", { 0: stats?.openWrongItems ?? 0 }),
    tint: colors.dangerSoft,
    color: colors.danger
  }];

  return (
    <Screen>
      <View style={styles.heroCard}>
        <Image
          source={require('../assets/backgrounds/profile-bg.jpg')}
          style={styles.heroBg}
          resizeMode="cover"
        />
        <View style={styles.heroTint} pointerEvents="none" />
        <View style={styles.heroTop}>
          <Pressable
            onPress={() => setAvatarOpen(true)}
            onLongPress={() => setAvatarOpen(true)}
            delayLongPress={350}
            style={({ pressed }) => [styles.avatarWrap, pressed && { opacity: 0.85 }]}
            accessibilityLabel={t("更换头像")}
            accessibilityHint={t("点击更换头像")}>
            <Avatar size={76} preset={avatarPreset} name={user?.nickname ?? ''} />
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={13} color={colors.white} />
            </View>
          </Pressable>

          <View style={styles.heroInfo}>
            <Text style={styles.nickname} numberOfLines={1}>
              {user?.nickname ?? t("同学")}
            </Text>
            {user?.account ?
            <View style={styles.accountPill}>
                <Ionicons name="key-outline" size={12} color={colors.primaryDeep} />
                <Text style={styles.accountText} selectable>{t("登录账号：{0}", { 0: user.account })}</Text>
              </View> :
            null}
            {!user?.guest && user?.email ?
            <View style={styles.metaRow}>
                <Ionicons name="mail-outline" size={12} color={colors.textMuted} />
                <Text style={styles.metaText} numberOfLines={1}>{user.email}</Text>
              </View> :
            null}
            {joined ?
            <View style={styles.metaRow}>
                <Ionicons name="calendar-outline" size={12} color={colors.textMuted} />
                <Text style={styles.metaText}>{t("加入于 {0}", { 0: joined })}</Text>
              </View> :
            null}
          </View>

          <Pressable
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={t("修改资料")}>
            <Ionicons name="create-outline" size={17} color={colors.primaryDeep} />
          </Pressable>
        </View>

        <View style={styles.heroActions}>
          <QuickAction icon="flash-outline" label={t("去练习")} onPress={() => router.push('/practice' as never)} />
          <QuickAction icon="alert-circle-outline" label={t("错题本")} onPress={() => router.push('/wrong' as never)} />
          <QuickAction icon="library-outline" label={t("我的库")} onPress={() => router.push('/outline' as never)} />
        </View>
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{t("学习概览")}</Text>
      </View>
      <View style={styles.tileGrid}>
        {overviewTiles.map((tile) =>
        <View key={tile.label} style={styles.tile}>
            <View style={[styles.tileIcon, { backgroundColor: tile.tint }]}>
              <Ionicons name={tile.icon} size={18} color={tile.color} />
            </View>
            <Text style={styles.tileValue}>{tile.value}</Text>
            <Text style={styles.tileLabel}>{tile.label}</Text>
          </View>
        )}
      </View>

      <CardBox style={styles.activityCard}>
        <View style={styles.activityHead}>
          <View>
            <Text style={styles.sectionTitle}>{t("最近 7 天")}</Text>
            {activeDays > 0 ?
            <Text style={styles.activitySub}>{t("本周活跃 {0} 天", { 0: activeDays })}</Text> :
            null}
          </View>
          <View style={styles.activityIcon}>
            <Ionicons name="pulse-outline" size={18} color={colors.primaryDeep} />
          </View>
        </View>

        <View style={styles.weekMetrics}>
          <View style={styles.weekMetric}>
            <Text style={styles.weekMetricLabel}>{t("答题数")}</Text>
            <Text style={styles.weekMetricValue}>{t("{0} 道", { 0: weeklyAnswered })}</Text>
          </View>
          <View style={styles.weekDivider} />
          <View style={styles.weekMetric}>
            <Text style={styles.weekMetricLabel}>{t("本周正确率")}</Text>
            <Text style={styles.weekMetricValue}>{weeklyAccuracy}%</Text>
          </View>
        </View>

        {last7Days.length === 0 ?
        <Text style={styles.emptyHint}>{t("加载中…")}</Text> :
        <View style={styles.chart}>
            {last7Days.map((day, index) => {
            const isToday = index === last7Days.length - 1;
            const barHeight = day.answered === 0 ?
            0 :
            Math.max(8, Math.round(day.answered / maxAnswered * 58));
            return (
              <View key={day.date} style={styles.chartCol}>
                  <Text style={[styles.chartValue, day.answered === 0 && { opacity: 0 }]}>
                    {day.answered}
                  </Text>
                  <View style={styles.chartTrack}>
                    {day.answered > 0 ?
                  <View
                    style={[
                    styles.chartBar,
                    { height: barHeight },
                    isToday && { backgroundColor: colors.primaryDeep }]
                    } /> :

                  null}
                  </View>
                  <Text style={[styles.chartDate, isToday && styles.chartDateToday]}>
                    {day.date.slice(5)}
                  </Text>
                </View>);

          })}
          </View>
        }

        <View style={styles.insightBox}>
          <Ionicons
            name={weeklyAnswered > 0 ? 'sparkles-outline' : 'leaf-outline'}
            size={15}
            color={colors.primaryDeep} />
          <Text style={styles.insightText}>
            {weeklyAnswered > 0 ?
            t("本周有 {0} 天在练习，继续保持", { 0: activeDays }) :
            t("本周还没有答题记录，完成一次练习后会显示在这里")}
          </Text>
        </View>
      </CardBox>

      {library ?
      <CardBox style={styles.libraryCard}>
          <Pressable
          onPress={() => router.push('/outline' as never)}
          style={({ pressed }) => [styles.libraryPress, pressed && { opacity: 0.7 }]}
          accessibilityRole="button">
            <View style={styles.libraryRow}>
              <View style={styles.libraryIcon}>
                <Ionicons name="library-outline" size={20} color={colors.primaryDeep} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.libraryTitle}>{t("我的库")}</Text>
                <Text style={styles.librarySub}>
                  {t("{0} 份材料 · {1} 个科目", { 0: library.documents, 1: library.subjects })}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </View>

            <View style={styles.progressHead}>
              <Text style={styles.progressLabel}>
                {library.documents > 0 ?
              t("已练 {0}/{1} 份材料", { 0: library.practiced, 1: library.documents }) :
              t("还没有导入材料")}
              </Text>
              {library.documents > 0 ? <Text style={styles.progressPct}>{practicedPct}%</Text> : null}
            </View>
            {library.documents > 0 ?
          <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${practicedPct}%` as `${number}%` }]} />
              </View> :

          null}
          </Pressable>
        </CardBox> :
      null}

      <PersonalizeSheet
        visible={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        mode="avatar"
        previewTitle={user?.nickname ?? t("同学")}
        previewSubtitle={t("预设头像")}
        avatarPreset={avatarPreset}
        avatarName={user?.nickname ?? ''}
        onAvatar={setAvatar}
        onReset={() => setAvatar('initial')} />

    </Screen>);

}

function QuickAction({ icon, label, onPress }: {icon: IconName;label: string;onPress: () => void;}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quickAction, pressed && styles.quickActionPressed]}
      accessibilityRole="button">
      <Ionicons name={icon} size={17} color={colors.primaryDeep} />
      <Text style={styles.quickActionText}>{label}</Text>
    </Pressable>);

}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    overflow: 'hidden'
  },
  heroBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 1 },
  heroTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.08)'
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  avatarWrap: { position: 'relative' },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primaryDeep,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroInfo: { flex: 1, minWidth: 0, paddingTop: 2 },
  nickname: { fontSize: 21, fontWeight: '700', color: colors.text },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft
  },
  accountText: { fontSize: fontSize.caption, fontWeight: '700', color: colors.primaryDeep },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  metaText: { flexShrink: 1, fontSize: fontSize.caption, color: colors.textMuted },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border
  },
  heroActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  quickAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border
  },
  quickActionPressed: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  quickActionText: { fontSize: fontSize.caption, fontWeight: '700', color: colors.primaryDeep },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm
  },
  sectionTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing.lg },
  tile: {
    width: '48%',
    flexGrow: 1,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm
  },
  tileValue: { fontSize: 20, fontWeight: '700', color: colors.text },
  tileLabel: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  activityCard: { marginBottom: spacing.lg },
  activityHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  activitySub: { marginTop: 3, fontSize: fontSize.caption, color: colors.textMuted },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft
  },
  weekMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.bg
  },
  weekMetric: { flex: 1 },
  weekMetricLabel: { fontSize: fontSize.caption, color: colors.textMuted },
  weekMetricValue: { marginTop: 3, fontSize: 18, fontWeight: '700', color: colors.text },
  weekDivider: { width: 1, height: 30, backgroundColor: colors.border, marginHorizontal: spacing.md },
  emptyHint: { paddingVertical: spacing.lg, textAlign: 'center', fontSize: fontSize.caption, color: colors.textMuted },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: spacing.md },
  chartCol: { flex: 1, alignItems: 'center' },
  chartValue: { fontSize: 10, fontWeight: '600', color: colors.textMuted, marginBottom: 4 },
  chartTrack: {
    width: '100%',
    height: 66,
    borderRadius: 8,
    backgroundColor: colors.bg,
    justifyContent: 'flex-end',
    overflow: 'hidden'
  },
  chartBar: { width: '100%', borderRadius: 8, backgroundColor: colors.primary },
  chartDate: { marginTop: 5, fontSize: 10, color: colors.textMuted },
  chartDateToday: { color: colors.primaryDeep, fontWeight: '700' },
  insightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft
  },
  insightText: { flex: 1, fontSize: fontSize.caption, color: colors.primaryDeep, lineHeight: 17 },
  libraryCard: { marginBottom: spacing.lg },
  libraryPress: { gap: spacing.sm },
  libraryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  libraryIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft
  },
  libraryTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  librarySub: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  progressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressLabel: { fontSize: fontSize.caption, color: colors.textMuted },
  progressPct: { fontSize: fontSize.caption, fontWeight: '700', color: colors.primaryDeep },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary }
});