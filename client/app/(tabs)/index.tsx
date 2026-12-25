import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { DeckSummary, FocusPlan, Stats } from '../../lib/types';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [deckRes, statsRes, focusRes] = await Promise.all([
        api.get<{ decks: DeckSummary[] }>('/decks'),
        api.get<Stats>('/stats'),
        api.get<FocusPlan>('/library/focus'),
      ]);
      setDecks(deckRes.decks);
      setStats(statsRes);
      setFocus(focusRes);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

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

  return (
    <Screen>
      <PageHeader
        title={`Hi，${user?.nickname ?? '同学'}`}
        subtitle={focus?.headline ?? (dueToday > 0 ? `今天有 ${dueToday} 道题该复习了` : '今天没有到期题目')}
      />

      <View style={styles.focusCard}>
        <Text style={styles.focusLabel}>今日复习方向</Text>

        {focusItems.length === 0 ? (
          <Pressable style={styles.focusEmpty} onPress={() => router.push('/library/new')}>
            <Text style={styles.focusEmptyText}>库里还没有提纲，先建一篇，明天就有方向了</Text>
            <Text style={styles.focusEmptyAction}>去新建 ›</Text>
          </Pressable>
        ) : (
          focusItems.slice(0, 3).map((item, index) => (
            <Pressable
              key={item.documentId}
              style={({ pressed }) => [styles.focusRow, pressed && { opacity: 0.75 }]}
              onPress={() => router.push(`/documents/${item.documentId}`)}
            >
              <Text style={styles.focusIndex}>{index + 1}</Text>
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
              <Text style={styles.focusArrow}>›</Text>
            </Pressable>
          ))
        )}

        {dueToday > 0 ? (
          <Pressable style={styles.focusFooter} onPress={() => router.push('/review')}>
            <Text style={styles.focusFooterText}>跨卡组清掉 {dueToday} 张到期卡</Text>
            <Text style={styles.focusFooterArrow}>›</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.searchBar}>
        <Pressable onPress={goSearch} hitSlop={8}>
          <Text style={styles.searchIcon}>⌕</Text>
        </Pressable>
        <TextInput
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="搜我的材料，或直接问 AI 问题…"
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          onSubmitEditing={goSearch}
          returnKeyType="search"
        />
      </View>

      <View style={styles.metrics}>
        <Metric label="提纲" value={focus?.summary.documents ?? 0} />
        <Metric label="题目" value={stats?.cards ?? 0} />
        <Metric label="正确率" value={`${stats?.accuracy ?? 0}%`} />
      </View>

      <View style={styles.quickRow}>
        <Pressable style={styles.quickCard} onPress={() => router.push('/library/new')}>
          <Text style={styles.quickIcon}>📝</Text>
          <Text style={styles.quickTitle}>新建提纲</Text>
          <Text style={styles.quickHint}>贴一段材料就成</Text>
        </Pressable>
        <Pressable style={styles.quickCard} onPress={() => router.push('/practice')}>
          <Text style={styles.quickIcon}>✏️</Text>
          <Text style={styles.quickTitle}>开始练习</Text>
          <Text style={styles.quickHint}>按卡组刷题</Text>
        </Pressable>
        <Pressable style={styles.quickCard} onPress={() => router.push('/solve')}>
          <Text style={styles.quickIcon}>📷</Text>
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
        <Empty title="还没有卡组" hint="建一篇提纲后，从提纲里出题就能生成卡组" />
      ) : (
        decks.map((deck) => (
          <Pressable
            key={deck.id}
            style={({ pressed }) => [styles.deckCard, pressed && { opacity: 0.85 }]}
            onPress={() => router.push(`/deck/${deck.id}`)}
          >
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
            ) : null}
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

const styles = StyleSheet.create({
  focusCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  focusLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  focusEmpty: { paddingVertical: spacing.md },
  focusEmptyText: { color: '#fff', fontSize: fontSize.body, lineHeight: 21 },
  focusEmptyAction: { color: 'rgba(255,255,255,0.85)', fontSize: fontSize.caption, marginTop: spacing.xs },
  focusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
  },
  focusIndex: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 20,
  },
  focusRowTitle: { color: '#fff', fontSize: fontSize.body, fontWeight: '700' },
  focusRowReason: { color: 'rgba(255,255,255,0.82)', fontSize: fontSize.caption, marginTop: 2, lineHeight: 18 },
  focusRowWeak: { color: 'rgba(255,255,255,0.62)', fontSize: 11, marginTop: 3 },
  focusArrow: { color: 'rgba(255,255,255,0.7)', fontSize: 22, fontWeight: '300' },
  focusFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
  },
  focusFooterText: { color: '#fff', fontSize: fontSize.caption, fontWeight: '600' },
  focusFooterArrow: { color: 'rgba(255,255,255,0.7)', fontSize: 20 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    height: 44,
    marginBottom: spacing.lg,
  },
  searchIcon: { fontSize: 18, color: colors.textMuted },
  searchInput: { flex: 1, fontSize: fontSize.body, color: colors.text, height: '100%', outlineStyle: 'none' } as never,
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  newButton: { height: 36, paddingHorizontal: spacing.lg },
  metrics: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    marginBottom: spacing.lg,
  },
  metric: { flex: 1, alignItems: 'center' },
  metricValue: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  metricLabel: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  sectionTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  quickRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  quickCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  quickIcon: { fontSize: 20 },
  quickTitle: { marginTop: spacing.sm, fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  quickHint: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  deckCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  deckTitle: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  deckMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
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
