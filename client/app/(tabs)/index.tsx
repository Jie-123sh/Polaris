import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { DeckSummary, Stats } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function DeckListScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [deckRes, statsRes] = await Promise.all([
        api.get<{ decks: DeckSummary[] }>('/decks'),
        api.get<Stats>('/stats'),
      ]);
      setDecks(deckRes.decks);
      setStats(statsRes);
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

  return (
    <Screen>
      <PageHeader
        title={`Hi，${user?.nickname ?? '同学'}`}
        subtitle={dueToday > 0 ? `今天有 ${dueToday} 道题该复习了` : '今天没有到期题目，可以新建卡组'}
      />

      <Pressable style={styles.searchBar} onPress={() => router.push('/search')}>
        <Text style={styles.searchIcon}>⌕</Text>
        <Text style={styles.searchText}>搜我的材料，AI 给答案</Text>
      </Pressable>

      <View style={styles.metrics}>
        <Metric label="卡组" value={stats?.decks ?? 0} />
        <Metric label="题目" value={stats?.cards ?? 0} />
        <Metric label="正确率" value={`${stats?.accuracy ?? 0}%`} />
      </View>

      <View style={styles.quickRow}>
        <Pressable style={styles.quickCard} onPress={() => router.push('/solve')}>
          <Text style={styles.quickIcon}>📷</Text>
          <Text style={styles.quickTitle}>拍照解题</Text>
          <Text style={styles.quickHint}>拍一张题给讲解</Text>
        </Pressable>
        <Pressable style={styles.quickCard} onPress={() => router.push('/practice')}>
          <Text style={styles.quickIcon}>✏️</Text>
          <Text style={styles.quickTitle}>开始练习</Text>
          <Text style={styles.quickHint}>按卡组刷题</Text>
        </Pressable>
        <Pressable style={styles.quickCard} onPress={() => router.push('/documents')}>
          <Text style={styles.quickIcon}>📄</Text>
          <Text style={styles.quickTitle}>我的文档</Text>
          <Text style={styles.quickHint}>提纲与检索记录</Text>
        </Pressable>
      </View>

      {dueToday > 0 ? (
        <Pressable style={styles.reviewBanner} onPress={() => router.push('/review')}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>开始今日复习</Text>
            <Text style={styles.bannerHint}>{dueToday} 道到期题，跨卡组混合练习</Text>
          </View>
          <Text style={styles.bannerArrow}>›</Text>
        </Pressable>
      ) : null}

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>我的卡组</Text>
        <Button label="新建" onPress={() => router.push('/deck/new')} style={styles.newButton} />
      </View>
      <ErrorText message={error} />

      {decks.length === 0 ? (
        <Empty title="还没有卡组" hint="粘贴一段课件或笔记，30 秒生成第一套自测题" />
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
  searchIcon: { fontSize: 16, color: colors.textMuted },
  searchText: { fontSize: fontSize.caption, color: colors.textMuted },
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
  reviewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  bannerTitle: { color: '#fff', fontSize: fontSize.body, fontWeight: '700' },
  bannerHint: { color: 'rgba(255,255,255,0.8)', fontSize: fontSize.caption, marginTop: 2 },
  bannerArrow: { color: '#fff', fontSize: 26, fontWeight: '300' },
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
