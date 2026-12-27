import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { DeckSummary, FocusPlan, PlanTaskItem, Stats, StudyPlanResponse } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

// 首页第一件事是「你今天该复习什么」，卡组列表排在后面
export default function HomeScreen() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState('');
  const goSearch = () => {
    const q = searchInput.trim();
    if (q.length >= 2) router.push({ pathname: '/search', params: { q } });
    else router.push('/search');
  };
  const { user } = useAuth();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [focus, setFocus] = useState<FocusPlan | null>(null);
  const [plan, setPlan] = useState<StudyPlanResponse | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [taskBusy, setTaskBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [deckRes, statsRes, focusRes, planResult] = await Promise.all([
        api.get<{ decks: DeckSummary[] }>('/decks'),
        api.get<Stats>('/stats'),
        api.get<FocusPlan>('/library/focus'),
        api
          .get<StudyPlanResponse>('/plan')
          .then((r) => ({ data: r, err: null as string | null }))
          .catch((e: unknown) => ({
            data: null,
            err: e instanceof Error ? e.message : '专属计划加载失败',
          })),
      ]);
      setDecks(deckRes.decks);
      setStats(statsRes);
      setFocus(focusRes);
      setPlan(planResult.data);
      setPlanError(planResult.err);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  // 手动按当前每日预算重新生成专属计划
  const regeneratePlan = async () => {
    if (planBusy) return;
    setPlanBusy(true);
    setPlanError(null);
    try {
      const res = await api.post<StudyPlanResponse>('/plan/generate', {
        dailyMinutes: plan?.plan.dailyMinutes ?? 40,
        days: plan?.plan.days ?? 7,
      });
      setPlan(res);
    } catch (e) {
      setPlanError(e instanceof Error ? e.message : '重新生成计划失败');
    } finally {
      setPlanBusy(false);
    }
  };

  // 点击计划任务：已有卡组直接按知识点筛卡练习；还没建卡组的提纲先现场出题再练
  // 跳过某项计划任务：顺延到明天（最后一天则移出本计划），用接口返回的最新计划直接更新
  const skipPlanTask = async (item: PlanTaskItem) => {
    setTaskBusy(item.id);
    try {
      const res = await api.post<{ plan: StudyPlanResponse }>(`/plan/items/${item.id}/skip`, {});
      setPlan(res.plan);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '暂时跳不过这项任务');
    } finally {
      setTaskBusy(null);
    }
  };

  const runPlanTask = async (item: PlanTaskItem) => {
    setTaskBusy(item.id);
    try {
      let deckId = item.deckId;
      if (!deckId) {
        const created = await api.post<{ deckId: string }>(`/documents/${item.documentId}/practice`, { count: 8 });
        deckId = created.deckId;
      }
      router.push({
        pathname: '/quiz/[deckId]',
        params: { deckId, kpId: item.knowledgePointId },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '暂时开不了这个练习');
    } finally {
      setTaskBusy(null);
    }
  };

  // 从答题页返回时也要刷新，所以用 useFocusEffect 而不是 useEffect
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const dueToday = stats?.dueToday ?? 0;
  const focusItems = focus?.items ?? [];
  const todayTasks = plan?.days.find((d) => d.dayIndex === 0)?.items ?? [];
  const tomorrowCount = plan?.days.find((d) => d.dayIndex === 1)?.items.length ?? 0;
  const profile = focus?.profile;

  return (
    <Screen>
      <PageHeader
        title={`Hi，${user?.nickname ?? '同学'}`}
        subtitle={focus?.headline ?? (dueToday > 0 ? `今天有 ${dueToday} 道题该复习了` : '今天没有到期题目')}
      />

      <View style={styles.focusCard}>
        <View pointerEvents="none" style={styles.focusGlowA} />
        <View pointerEvents="none" style={styles.focusGlowB} />

        <View style={styles.focusLabelRow}>
          <View style={styles.focusLabelIcon}>
            <Ionicons name="compass-outline" size={13} color="#fff" />
          </View>
          <Text style={styles.focusLabel}>今日复习方向</Text>
        </View>

        {focusItems.length === 0 ? (
          <Pressable style={styles.focusEmpty} onPress={() => router.push('/library/new')}>
            <Text style={styles.focusEmptyText}>库里还没有提纲，先建一篇，明天就有方向了</Text>
            <View style={styles.focusEmptyActionRow}>
              <Text style={styles.focusEmptyAction}>去新建</Text>
              <Ionicons name="arrow-forward" size={14} color="#fff" />
            </View>
          </Pressable>
        ) : (
          focusItems.slice(0, 3).map((item, index) => (
            <Pressable
              key={item.documentId}
              style={({ pressed }) => [styles.focusRow, pressed && { opacity: 0.75 }]}
              onPress={() => router.push(`/documents/${item.documentId}`)}
            >
              <View style={styles.focusIndex}>
                <Text style={styles.focusIndexText}>{index + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.focusRowTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.focusRowReason} numberOfLines={2}>
                  {item.reason}
                </Text>
                {item.weakPoints.length > 0 ? (
                  <Text style={styles.focusRowWeak} numberOfLines={2}>
                    错在：{item.weakPoints.join('；')}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.55)" />
            </Pressable>
          ))
        )}

        {dueToday > 0 ? (
          <Pressable
            style={({ pressed }) => [styles.focusFooter, pressed && { opacity: 0.85 }]}
            onPress={() => router.push('/review')}
          >
            <View style={styles.focusFooterLeft}>
              <Ionicons name="refresh-outline" size={15} color="#fff" />
              <Text style={styles.focusFooterText}>跨卡组清掉 {dueToday} 张到期卡</Text>
            </View>
            <Ionicons name="arrow-forward" size={15} color="rgba(255,255,255,0.8)" />
          </Pressable>
        ) : null}
      </View>

      {todayTasks.length > 0 || planError ? (
        <View style={styles.planCard}>
          <View style={styles.planHeader}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.titleIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="calendar-outline" size={14} color={colors.primary} />
              </View>
              <Text style={styles.sectionTitle}>今日专属计划</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={styles.planBudget}>
                {plan?.plan.dailyMinutes ?? 40} 分钟
                {tomorrowCount > 0 ? ` · 明天 ${tomorrowCount} 项` : ''}
              </Text>
              <Pressable onPress={regeneratePlan} disabled={planBusy} hitSlop={6}>
                <Text style={styles.planRegenText}>{planBusy ? '正在重新生成…' : '重新生成'}</Text>
              </Pressable>
            </View>
          </View>
          {planError ? (
            <View style={{ paddingVertical: spacing.sm }}>
              <Text style={styles.planErrorText}>计划加载失败：{planError}</Text>
              <View style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}>
                <Button label="重试" variant="ghost" onPress={load} disabled={planBusy} />
              </View>
            </View>
          ) : null}
          {todayTasks.slice(0, 4).map((item) => (
            <View key={item.id} style={styles.planRow}>
              <Pressable
                style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.75 }]}
                disabled={taskBusy !== null}
                onPress={() => runPlanTask(item)}
              >
                <View style={styles.planTitleRow}>
                  <View style={styles.typeChip}>
                    <Text style={styles.typeChipText}>{item.typeLabel}</Text>
                  </View>
                  <Text style={styles.planRowTitle} numberOfLines={1}>
                    {item.kpName}
                  </Text>
                </View>
                <Text style={styles.planRowReason} numberOfLines={2}>
                  {item.reason}
                </Text>
              </Pressable>
              <View style={styles.planSide}>
                <Pressable
                  disabled={taskBusy !== null}
                  onPress={() => runPlanTask(item)}
                  hitSlop={6}
                  style={styles.planMetaBtn}
                >
                  <Text style={styles.planMeta}>{item.estMinutes}分</Text>
                  <Ionicons name="chevron-forward" size={13} color={colors.primary} />
                </Pressable>
                <Pressable
                  disabled={taskBusy !== null}
                  onPress={() => skipPlanTask(item)}
                  hitSlop={6}
                  style={({ pressed }) => [styles.planSkipBtn, pressed && { opacity: 0.6 }]}
                >
                  <Text style={styles.planSkipText}>
                    {taskBusy === item.id ? '…' : '跳过'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {profile && profile.kpCount > 0 ? (
        <View style={styles.profileCard}>
          <View style={styles.planHeader}>
            <View style={styles.cardTitleRow}>
              <View style={[styles.titleIcon, { backgroundColor: colors.successSoft }]}>
                <Ionicons name="stats-chart-outline" size={14} color={colors.success} />
              </View>
              <Text style={styles.profileTitle}>学习状态画像</Text>
            </View>
            <Text style={styles.planBudget}>整体掌握度 {profile.overallMastery}%</Text>
          </View>
          <View style={styles.distRow}>
            <DistPill label="已掌握" count={profile.distribution.mastered} color={colors.success} />
            <DistPill label="巩固中" count={profile.distribution.consolidating} color={colors.warning} />
            <DistPill label="薄弱" count={profile.distribution.weak} color={colors.danger} />
            <DistPill label="未摸底" count={profile.distribution.untested} color={colors.textMuted} />
          </View>
          {profile.weakKps.length > 0 ? (
            <Text style={styles.profileWeakLine} numberOfLines={2}>
              优先补强：{profile.weakKps.slice(0, 3).map((k) => `${k.name}（${k.masteryScore}%）`).join(' · ')}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.searchBar}>
        <Pressable onPress={goSearch} hitSlop={8}>
          <Ionicons name="search" size={17} color={colors.textMuted} />
        </Pressable>
        <TextInput
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="搜我的材料，或直接问 AI 问题…"
          placeholderTextColor="#9AA1B1"
          style={styles.searchInput}
          onSubmitEditing={goSearch}
          returnKeyType="search"
        />
        <Pressable onPress={goSearch} hitSlop={8} accessibilityLabel="搜索">
          <Ionicons name="arrow-forward-circle" size={24} color={colors.primary} />
        </Pressable>
      </View>

      <View style={styles.metrics}>
        <Metric label="提纲" value={focus?.summary.documents ?? 0} />
        <View style={styles.metricDivider} />
        <Metric label="题目" value={stats?.cards ?? 0} />
        <View style={styles.metricDivider} />
        <Metric label="正确率" value={`${stats?.accuracy ?? 0}%`} />
      </View>

      <View style={styles.quickRow}>
        <Pressable
          style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.8 }]}
          onPress={() => router.push('/library/new')}
        >
          <View style={[styles.quickIconBox, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="document-text-outline" size={19} color={colors.primary} />
          </View>
          <Text style={styles.quickTitle}>新建提纲</Text>
          <Text style={styles.quickHint}>贴一段材料就成</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.8 }]}
          onPress={() => router.push('/practice')}
        >
          <View style={[styles.quickIconBox, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="flash-outline" size={19} color={colors.success} />
          </View>
          <Text style={styles.quickTitle}>开始练习</Text>
          <Text style={styles.quickHint}>按卡组刷题</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.8 }]}
          onPress={() => router.push('/solve')}
        >
          <View style={[styles.quickIconBox, { backgroundColor: colors.warningSoft }]}>
            <Ionicons name="camera-outline" size={19} color={colors.warning} />
          </View>
          <Text style={styles.quickTitle}>拍照解题</Text>
          <Text style={styles.quickHint}>拍一张题给讲解</Text>
        </Pressable>
      </View>

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>我的卡组</Text>
        <Button label="新建" onPress={() => router.push('/deck/new')} style={styles.newButton} />
      </View>
      <ErrorText message={error} />

      {decks.length === 0 ? (
        <Empty
          icon="albums-outline"
          title="还没有卡组"
          hint="建一篇提纲后，从提纲里出题就能生成卡组"
        />
      ) : (
        decks.map((deck) => (
          <Pressable
            key={deck.id}
            style={({ pressed }) => [styles.deckCard, pressed && { opacity: 0.85 }]}
            onPress={() => router.push(`/deck/${deck.id}`)}
          >
            <View style={styles.deckIconBox}>
              <Ionicons name="layers-outline" size={19} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.deckTitle} numberOfLines={1}>
                {deck.title}
              </Text>
              <Text style={styles.deckMeta}>
                {deck.cardCount} 道题
                {deck.dueCount > 0 ? ` · ${deck.dueCount} 道待复习` : ''}
              </Text>
            </View>
            {deck.dueCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{deck.dueCount}</Text>
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={18} color={colors.border} />
            )}
          </Pressable>
        ))
      )}
    </Screen>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function DistPill({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <View style={styles.distPill}>
      <Text style={[styles.distCount, { color }]}>{count}</Text>
      <Text style={styles.distLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  focusCard: {
    backgroundColor: colors.text,
    borderRadius: 20,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    boxShadow: '0 14px 34px rgba(18, 23, 42, 0.22)',
  },
  focusGlowA: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(47, 91, 234, 0.42)',
    top: -90,
    right: -50,
  },
  focusGlowB: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(47, 91, 234, 0.18)',
    bottom: -80,
    left: -40,
  },
  focusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: spacing.xs },
  focusLabelIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  focusEmpty: { paddingTop: spacing.md, paddingBottom: spacing.xs },
  focusEmptyText: { color: '#fff', fontSize: fontSize.body, lineHeight: 22 },
  focusEmptyActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  focusEmptyAction: { color: '#fff', fontSize: fontSize.caption, fontWeight: '700' },
  focusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  focusIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusIndexText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  focusRowTitle: { color: '#fff', fontSize: fontSize.body, fontWeight: '700' },
  focusRowReason: { color: 'rgba(255,255,255,0.72)', fontSize: fontSize.caption, marginTop: 2, lineHeight: 18 },
  focusRowWeak: { color: 'rgba(255,255,255,0.50)', fontSize: 11, marginTop: 3 },
  focusFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  focusFooterLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  focusFooterText: { color: '#fff', fontSize: fontSize.caption, fontWeight: '600' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: spacing.lg,
    paddingRight: 10,
    height: 46,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04)',
  },
  searchInput: { flex: 1, fontSize: fontSize.body, color: colors.text, height: '100%', outlineStyle: 'none' } as never,
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  newButton: { height: 34, paddingHorizontal: 14, borderRadius: radius.pill, boxShadow: 'none' },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  metric: { flex: 1, alignItems: 'center' },
  metricDivider: { width: 1, height: 26, backgroundColor: colors.border },
  metricValue: { fontSize: 20, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  metricLabel: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  titleIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  planBudget: {
    fontSize: 11,
    color: colors.textMuted,
    flexShrink: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  typeChip: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  typeChipText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  planRowTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, flexShrink: 1 },
  planRowReason: { marginTop: 4, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  planMetaBtn: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  planMeta: { fontSize: fontSize.caption, fontWeight: '700', color: colors.primary },
  planSide: { alignItems: 'flex-end', gap: spacing.sm },
  planSkipBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
  },
  planSkipText: { fontSize: 11, color: colors.textMuted },
  planRegenText: { fontSize: 11, fontWeight: '600', color: colors.primary },
  planErrorText: { fontSize: fontSize.caption, color: colors.danger, lineHeight: 18 },
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  profileTitle: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  distRow: { flexDirection: 'row', gap: spacing.sm },
  distPill: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
  },
  distCount: { fontSize: fontSize.body, fontWeight: '700' },
  distLabel: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  profileWeakLine: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted },
  quickRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  quickCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  quickIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: { marginTop: spacing.sm, fontSize: 14, fontWeight: '700', color: colors.text },
  quickHint: { marginTop: 2, fontSize: 11, color: colors.textMuted, lineHeight: 15 },
  deckCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  deckIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  deckMeta: { marginTop: 3, fontSize: fontSize.caption, color: colors.textMuted },
  badge: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  badgeText: { color: colors.primary, fontWeight: '700', fontSize: fontSize.caption },
});
