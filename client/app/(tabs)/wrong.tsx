import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Empty, ErrorText, Loading, Screen } from '../../components/ui';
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
      <Text style={styles.title}>错题本</Text>
      <Text style={styles.subtitle}>
        {items.length > 0 ? `${items.length} 道题还欠着，答对一次就会自动消失` : '答错的题会自动收进这里'}
      </Text>

      <ErrorText message={error} />

      {items.length === 0 ? (
        <Empty title="错题本是空的" hint="去练几组题，答错的会自动出现" />
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.deck}>{item.deck.title}</Text>
              <Text style={styles.count}>错 {item.wrongCount} 次</Text>
            </View>
            <Text style={styles.prompt}>{item.card.prompt}</Text>
            <Text style={styles.answer}>答案：{item.card.answer}</Text>
            {item.card.explanation ? <Text style={styles.explanation}>{item.card.explanation}</Text> : null}
            <Pressable onPress={() => resolve(item.id)} style={styles.resolveButton}>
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
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  deck: { fontSize: fontSize.caption, color: colors.textMuted },
  count: { fontSize: fontSize.caption, color: colors.danger, fontWeight: '600' },
  prompt: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  answer: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.success, fontWeight: '600' },
  explanation: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  resolveButton: { alignSelf: 'flex-start', marginTop: spacing.md, paddingVertical: 6, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  resolveText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
});
