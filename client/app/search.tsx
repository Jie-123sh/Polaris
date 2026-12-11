import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, CardBox, ErrorText, Screen } from '../components/ui';
import { api } from '../lib/api';
import { exportMarkdown, searchToMarkdown } from '../lib/doc';
import type { SearchResult } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

export default function SearchScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (text?: string) => {
    const finalQuery = (text ?? query).trim();
    if (finalQuery.length < 2) {
      setError('至少输入 2 个字');
      return;
    }
    setQuery(finalQuery);
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      const res = await api.post<SearchResult>('/search', { query: finalQuery });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : '检索失败');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post<{ document: { id: string } }>('/documents', {
        title: result.query,
        content: searchToMarkdown(result),
        kind: 'search',
      });
      setNotice('已存进「文档」');
      router.push(`/documents/${res.document.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const exportNow = async () => {
    if (!result) return;
    try {
      const how = await exportMarkdown(result.query, searchToMarkdown(result));
      setNotice(how === 'downloaded' ? '已下载 .md 文件' : '已打开系统分享');
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出失败');
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>搜我的材料</Text>
      <Text style={styles.subtitle}>只在你自己的卡组里找，答案后面标的是出处编号</Text>

      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="例如：useEffect 什么时候执行"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          onSubmitEditing={() => run()}
          returnKeyType="search"
        />
      </View>

      <Button label={busy ? '正在检索…' : '搜索'} onPress={() => run()} loading={busy} />
      <ErrorText message={error} />

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {result ? (
        <View style={{ marginTop: spacing.lg }}>
          {result.answer ? (
            <CardBox style={styles.answerCard}>
              <Text style={styles.answerLabel}>
                {result.provider === 'ai' ? 'AI 回答' : '检索结果'} · {result.tookMs} ms
              </Text>
              <Text style={styles.answerText}>{result.answer}</Text>
            </CardBox>
          ) : (
            <CardBox>
              <Text style={styles.hintTitle}>没有配 AI，只列命中的原文片段</Text>
              <Text style={styles.hint}>在 server/.env 填 AI_API_KEY 与 AI_BASE_URL，重启后端就会给出归纳后的答案。</Text>
            </CardBox>
          )}

          {result.hits.length > 0 ? (
            <>
              <View style={styles.actionRow}>
                <Button label="存为文档" onPress={save} loading={saving} style={{ flex: 1 }} />
                <Button label="导出 .md" onPress={exportNow} variant="ghost" style={{ flex: 1 }} />
              </View>

              <Text style={styles.sectionTitle}>出处 {result.hits.length} 条</Text>
              {result.hits.map((hit) => (
                <Pressable
                  key={`${hit.kind}-${hit.index}`}
                  style={({ pressed }) => [styles.hit, pressed && { opacity: 0.85 }]}
                  onPress={() => router.push(`/deck/${hit.deckId}`)}
                >
                  <View style={styles.hitHead}>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{hit.index}</Text>
                    </View>
                    <Text style={styles.hitLabel} numberOfLines={1}>
                      {hit.label}
                    </Text>
                    <Text style={styles.hitKind}>{hit.kind === 'card' ? '题目' : '原文'}</Text>
                  </View>
                  <Text style={styles.snippet}>{hit.snippet}</Text>
                </Pressable>
              ))}
            </>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  searchRow: { marginBottom: spacing.md },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
  },
  notice: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.primary },
  answerCard: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  answerLabel: { fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: spacing.sm, letterSpacing: 0.5 },
  answerText: { fontSize: fontSize.body, color: colors.text, lineHeight: 24 },
  hintTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  hint: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  actionRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  sectionTitle: { fontSize: fontSize.caption, fontWeight: '700', color: colors.textMuted, marginBottom: spacing.sm },
  hit: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  hitHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.primary },
  hitLabel: { flex: 1, fontSize: fontSize.caption, fontWeight: '600', color: colors.text },
  hitKind: { fontSize: 10, color: colors.textMuted },
  snippet: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 20 },
});
