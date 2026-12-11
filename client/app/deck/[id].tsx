import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Deck } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function DeckDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ deck: Deck }>(`/decks/${id}`);
      setDeck(res.deck);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const addCards = async () => {
    setBusy(true);
    try {
      await api.post(`/decks/${id}/generate`, { count: 5, types: ['mc', 'blank'] });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '追加失败');
    } finally {
      setBusy(false);
    }
  };

  const removeDeck = () => {
    Alert.alert('删除卡组', '题目和作答记录会一起删掉，不能恢复。', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.del(`/decks/${id}`);
            router.back();
          } catch (e) {
            setError(e instanceof Error ? e.message : '删除失败');
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (!deck) {
    return (
      <Screen>
        <ErrorText message={error ?? '卡组不存在'} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.title}>{deck.title}</Text>
      <Text style={styles.meta}>
        {deck.cardCount} 道题 · {deck.dueCount} 道待复习
      </Text>

      <ErrorText message={error} />

      <Button
        label="开始练习"
        onPress={() => router.push(`/quiz/${deck.id}`)}
        disabled={deck.cardCount === 0}
        style={{ marginTop: spacing.md }}
      />
      <Button
        label={busy ? '正在追加…' : '再生成 5 道题'}
        variant="ghost"
        onPress={addCards}
        loading={busy}
        style={{ marginTop: spacing.sm }}
      />

      <Text style={styles.sectionTitle}>题目</Text>
      {deck.cards.length === 0 ? (
        <Empty title="这个卡组还没有题" hint="点上面的「再生成」补几道" />
      ) : (
        deck.cards.map((card, index) => (
          <Pressable
            key={card.id}
            style={styles.card}
            onPress={() => Alert.alert('答案', `${card.answer}\n\n${card.explanation}`)}
          >
            <View style={styles.cardHead}>
              <Text style={styles.index}>{index + 1}</Text>
              <Text style={styles.type}>{card.type === 'mc' ? '选择题' : '填空题'}</Text>
            </View>
            <Text style={styles.prompt}>{card.prompt}</Text>
            {card.options.length > 0 ? (
              <Text style={styles.options} numberOfLines={2}>
                {card.options.join(' / ')}
              </Text>
            ) : null}
          </Pressable>
        ))
      )}

      <Button label="删除这个卡组" variant="danger" onPress={removeDeck} style={{ marginTop: spacing.lg }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  meta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.md, fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  index: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '700' },
  type: {
    fontSize: 10,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  prompt: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  options: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
});
