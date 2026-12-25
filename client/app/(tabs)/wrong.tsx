import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { WrongItem } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function WrongListScreen() {
  const [items, setItems] = useState<WrongItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ total: number; items: WrongItem[] }>('/wrong-items');
      setItems(res.items);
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

  const resolve = async (id: string) => {
    try {
      await api.post(`/wrong-items/${id}/resolve`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        title="错题本"
        subtitle={
          items.length > 0 ? `${items.length} 道题还欠着，答对一次就会自动消失` : '答错的题会自动收进这里'
        }
      />

      <ErrorText message={error} />

      {items.length === 0 ? (
        <Empty icon="checkmark-done-circle-outline" title="错题本是空的" hint="去练几组题，答错的会自动出现" />
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.deckRow}>
                <Ionicons name="layers-outline" size={13} color={colors.textMuted} />
                <Text style={styles.deck} numberOfLines={1}>{item.deck.title}</Text>
              </View>
              <View style={styles.countPill}>
                <Text style={styles.count}>错 {item.wrongCount} 次</Text>
              </View>
            </View>
            <Text style={styles.prompt}>{item.card.prompt}</Text>
            <View style={styles.answerRow}>
              <Ionicons name="checkmark-circle" size={15} color={colors.success} style={{ marginTop: 2 }} />
              <Text style={styles.answer}>答案：{item.card.answer}</Text>
            </View>
            {item.card.explanation ? <Text style={styles.explanation}>{item.card.explanation}</Text> : null}
            <Pressable
              onPress={() => resolve(item.id)}
              style={({ pressed }) => [styles.resolveButton, pressed && { opacity: 0.75 }]}
            >
              <Ionicons name="checkmark-outline" size={14} color={colors.primary} />
              <Text style={styles.resolveText}>标为已掌握</Text>
            </Pressable>
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm, gap: spacing.sm },
  deckRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  deck: { fontSize: fontSize.caption, color: colors.textMuted, flexShrink: 1 },
  countPill: { backgroundColor: colors.dangerSoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  count: { fontSize: 11, color: colors.danger, fontWeight: '700' },
  prompt: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  answerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: spacing.sm },
  answer: { flex: 1, fontSize: fontSize.caption, color: colors.success, fontWeight: '600', lineHeight: 19 },
  explanation: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  resolveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  resolveText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '700' },
});
