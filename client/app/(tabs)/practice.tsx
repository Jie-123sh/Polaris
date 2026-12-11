import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { DeckSummary, Stats } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function PracticeScreen() {
  const router = useRouter();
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
      <PageHeader title="问题" subtitle="要练就练，不会的拍一张" />
      <ErrorText message={error} />

      <Pressable style={styles.solveCard} onPress={() => router.push('/solve')}>
        <View style={{ flex: 1 }}>
          <Text style={styles.solveTitle}>拍照解题</Text>
          <Text style={styles.solveHint}>拍一张题，识别后给分步讲解，能直接存成复习卡</Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>

      <Button
        label={dueToday > 0 ? `复习今天到期的 ${dueToday} 道题` : '今天没有被安排复习的题'}
        onPress={() => router.push('/review')}
        disabled={dueToday === 0}
      />

      <Text style={styles.sectionTitle}>按卡组练</Text>

      {decks.length === 0 ? (
        <Empty title="还没有卡组" hint="回首页粘贴一段笔记，生成第一套自测题" />
      ) : (
        decks.map((deck) => (
          <Pressable
            key={deck.id}
            style={({ pressed }) => [styles.deckRow, pressed && { opacity: 0.85 }]}
            onPress={() => router.push(`/quiz/${deck.id}`)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.deckTitle} numberOfLines={1}>
                {deck.title}
              </Text>
              <Text style={styles.deckMeta}>
                {deck.cardCount} 道题{deck.dueCount > 0 ? ` · ${deck.dueCount} 道待复习` : ''}
              </Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  solveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  solveTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.primary },
  solveHint: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.primary, opacity: 0.8, lineHeight: 18 },
  arrow: { fontSize: 24, color: colors.textMuted, fontWeight: '300' },
  sectionTitle: { marginTop: spacing.xl, fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  deckRow: {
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
});
