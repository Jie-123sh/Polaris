import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Empty, ErrorText, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { DocumentSummary } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function DocumentsScreen() {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ documents: DocumentSummary[] }>('/documents');
      setDocuments(res.documents);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载文档失败');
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

  return (
    <Screen>
      <Text style={styles.title}>我的文档</Text>
      <Text style={styles.subtitle}>提纲和检索结果都存在这里，点开能导出 .md、Word、PDF 或纯文本</Text>
      <ErrorText message={error} />

      {documents.length === 0 ? (
        <Empty title="还没有文档" hint="在「我的库」页生成后点保存，或搜索完点「存为文档」" />
      ) : (
        documents.map((doc) => (
          <Pressable
            key={doc.id}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
            onPress={() => router.push(`/documents/${doc.id}`)}
          >
            <View style={styles.head}>
              <View style={[styles.tag, doc.kind === 'search' ? styles.tagSearch : styles.tagOutline]}>
                <Text style={[styles.tagText, doc.kind === 'search' ? { color: colors.success } : { color: colors.primary }]}>
                  {doc.kind === 'search' ? '检索' : '提纲'}
                </Text>
              </View>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {doc.title}
              </Text>
            </View>
            <Text style={styles.preview} numberOfLines={2}>
              {doc.preview}
            </Text>
            <Text style={styles.meta}>
              {doc.deck ? `${doc.deck.title} · ` : ''}
              {formatTime(doc.updatedAt)} · {doc.charCount} 字
            </Text>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return `今天 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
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
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  tagOutline: { backgroundColor: colors.primarySoft },
  tagSearch: { backgroundColor: colors.successSoft },
  tagText: { fontSize: 10, fontWeight: '700' },
  cardTitle: { flex: 1, fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  preview: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  meta: { marginTop: spacing.sm, fontSize: 11, color: colors.textMuted },
});
