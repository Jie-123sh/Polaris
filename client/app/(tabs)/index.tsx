import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import ReviewPlanCard from '../../components/ReviewPlanCard';
import StudyPackPanel from '../../components/StudyPackPanel';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { DeckSummary, DocumentSummary, FocusPlan, Stats, StudyPlanResponse } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

// 首页 Bento 仪表盘：宽屏自动展开双栏，手机自动收成单列
export default function HomeScreen() {
  const router = useRouter();
  // Polaris 为移动应用，首页固定单列手机布局
  const isWide = false;

  const [searchInput, setSearchInput] = useState('');
  const goSearch = () => {
    const q = searchInput.trim();
    if (q.length >= 2) router.push({ pathname: '/search', params: { q } });
    else router.push('/search' as never);
  };
  const { user } = useAuth();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [sourceDocs, setSourceDocs] = useState<DocumentSummary[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [focus, setFocus] = useState<FocusPlan | null>(null);
  const [plan, setPlan] = useState<StudyPlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [deckRes, statsRes, focusRes, docsRes, planResult] = await Promise.all([
        api.get<{ decks: DeckSummary[] }>('/decks'),
        api.get<Stats>('/stats'),
        api.get<FocusPlan>('/library/focus'),
        api.get<{ documents: DocumentSummary[] }>('/documents').catch(() => ({ documents: [] as DocumentSummary[] })),
        api
          .get<StudyPlanResponse>('/plan')
          .then((r) => ({ data: r }))
          .catch(() => ({ data: null as StudyPlanResponse | null })),
      ]);
      setDecks(deckRes.decks);
      setStats(statsRes);
      setFocus(focusRes);
      setSourceDocs(docsRes.documents);
      setPlan(planResult.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const candidateSources = useMemo(
    () => sourceDocs.filter((d) => d.kind === 'outline' || d.kind === 'search').slice(0, 8),
    [sourceDocs],
  );
  const selectedSource =
    candidateSources.find((d) => d.id === selectedSourceId) ?? candidateSources[0] ?? null;

  if (loading) {
    return (
      <Screen maxWidth={isWide ? 1120 : 430}>
        <Loading />
      </Screen>
    );
  }

  const profile = focus?.profile;

  const profileBlock =
    profile && profile.kpCount > 0 ? (
      <View style={styles.profileCard}>
        <View style={styles.planHeader}>
          <View style={styles.cardTitleRow}>
            <View style={[styles.titleIcon, { backgroundColor: colors.successSoft }]}>
              <Ionicons name="stats-chart-outline" size={14} color={colors.success} />
            </View>
            <Text style={styles.profileTitle}>学习状态画像</Text>
          </View>
          <Text style={styles.budgetLabel}>整体掌握度 {profile.overallMastery}%</Text>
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
    ) : null;

  const decksBlock = (
    <View style={styles.decksWrap}>
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>我的卡组（{decks.length}）</Text>
        <Button label="+ 新建卡组" onPress={() => router.push('/deck/new' as never)} style={styles.newButton} />
      </View>
      {decks.length === 0 ? (
        <Empty icon="albums-outline" title="还没有卡组" hint="建一篇提纲后，从提纲里出题就能生成卡组" />
      ) : (
        <View style={styles.deckGrid}>
          {decks.slice(0, isWide ? 6 : 4).map((deck) => (
            <Pressable
              key={deck.id}
              style={({ pressed }) => [styles.deckCard, isWide && { width: '48.5%' }, pressed && { opacity: 0.85 }]}
              onPress={() => router.push(`/deck/${deck.id}` as never)}
            >
              <View style={styles.deckIconBox}>
                <Ionicons name="layers-outline" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.deckTitle} numberOfLines={1}>
                  {deck.title}
                </Text>
                <Text style={styles.deckMeta}>
                  {deck.cardCount} 道题{deck.dueCount > 0 ? ` · ${deck.dueCount} 道待复习` : ''}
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
          ))}
        </View>
      )}
    </View>
  );

  const reviewCard = (
    <ReviewPlanCard focus={focus} plan={plan} onPlanChange={setPlan} />
  );

  return (
    <Screen maxWidth={1120}>
      <PageHeader
        title={`Hi，${user?.nickname ?? '同学'}`}
        subtitle="选一个顺手的方案，今天一步步来"
      />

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

      <View style={styles.quickRow}>
        <QuickAction
          icon="document-text-outline"
          title="导入材料"
          hint="生成提纲与学习包"
          color={colors.primary}
          bg={colors.primarySoft}
          onPress={() => router.push('/library/new' as never)}
          isWide={isWide}
        />
        <QuickAction
          icon="camera-outline"
          title="拍照解题"
          hint="拍一张题给讲解"
          color={colors.warning}
          bg={colors.warningSoft}
          onPress={() => router.push('/solve' as never)}
          isWide={isWide}
        />
      </View>

      {reviewCard}

      <View style={styles.packPanelWrap}>
        <View style={styles.packTopRow}>
          <View style={styles.metricInline}>
            <MetricInline label="学习资料" value={focus?.summary.documents ?? sourceDocs.length} />
            <View style={styles.metricDot} />
            <MetricInline label="题目" value={stats?.cards ?? 0} />
            <View style={styles.metricDot} />
            <MetricInline label="正确率" value={`${stats?.accuracy ?? 0}%`} />
          </View>
          {candidateSources.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={isWide ? { maxWidth: '62%' } : { width: '100%', marginTop: 4 }}
              contentContainerStyle={styles.chipRow}
            >
              {candidateSources.map((s) => {
                const active = s.id === selectedSource?.id;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setSelectedSourceId(s.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && { color: colors.primary }]} numberOfLines={1}>
                      {s.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
        {selectedSource ? (
          <StudyPackPanel
            embedded
            key={selectedSource.id}
            sourceDoc={{ id: selectedSource.id, title: selectedSource.title, subject: selectedSource.subject }}
            onGenerated={load}
          />
        ) : (
          <Pressable style={styles.packEmptyBox} onPress={() => router.push('/library/new' as never)}>
            <Ionicons name="sparkles-outline" size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.packEmptyTitle}>导入第一篇材料，解锁完整 AI 学习包</Text>
              <Text style={styles.packHint}>生成提纲后，可一键扩展思维导图、易混对比表、一页速记单、音频播客和讲解概览</Text>
            </View>
            <Text style={styles.packEmptyAction}>去导入 ›</Text>
          </Pressable>
        )}
      </View>

      <ErrorText message={error} />

      {decksBlock}
      {profileBlock}
    </Screen>
  );
}

function QuickAction({
  icon,
  title,
  hint,
  color,
  bg,
  onPress,
  isWide,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  color: string;
  bg: string;
  onPress: () => void;
  isWide: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.quickCard, { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 10 }, pressed && { opacity: 0.82 }]}
      onPress={onPress}
    >
      <View style={[styles.quickIconBox, { backgroundColor: bg, width: 34, height: 34 }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={{ marginLeft: 8, flex: 1, minWidth: 0 }}>
        <Text style={styles.quickTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.quickHint} numberOfLines={1}>{hint}</Text>
      </View>
    </Pressable>
  );
}

function MetricInline({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
      <Text style={styles.metricInlineValue}>{value}</Text>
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
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04)',
  },
  searchInput: { flex: 1, fontSize: fontSize.body, color: colors.text, height: '100%', outlineStyle: 'none' } as never,
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  newButton: { height: 34, paddingHorizontal: 14, borderRadius: radius.pill, boxShadow: 'none' },
  metricLabel: { fontSize: fontSize.caption, color: colors.textMuted },
  metricInline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metricInlineValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  metricDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.border },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  titleIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm, gap: spacing.sm },
  budgetLabel: {
    fontSize: 11,
    color: colors.textMuted,
    flexShrink: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    overflow: 'hidden',
  },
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
  distPill: { flex: 1, alignItems: 'center', backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: spacing.sm },
  distCount: { fontSize: fontSize.body, fontWeight: '700' },
  distLabel: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  profileWeakLine: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted },
  decksWrap: { marginTop: spacing.xs, marginBottom: spacing.lg },
  quickRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  quickCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    alignItems: 'center',
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04)',
  },
  quickCardWide: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: spacing.lg },
  quickIconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  quickHint: { marginTop: 2, fontSize: 11, color: colors.textMuted, lineHeight: 15 },
  packPanelWrap: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  packTopRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 220,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  packEmptyBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: spacing.lg },
  packEmptyTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  packHint: { fontSize: fontSize.caption, color: colors.textMuted, marginTop: 4 },
  packEmptyAction: { color: colors.primary, fontWeight: '700', fontSize: fontSize.body },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0 },
  deckGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  deckCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04)',
  },
  deckIconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  deckTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  deckMeta: { marginTop: 3, fontSize: fontSize.caption, color: colors.textMuted },
  badge: { minWidth: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: colors.primary, fontWeight: '700', fontSize: fontSize.caption },
});
