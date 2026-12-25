import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, CardBox, ErrorText, Screen } from '../components/ui';
import { api } from '../lib/api';
import { exportMarkdown, searchToMarkdown } from '../lib/doc';
import type { SearchResult } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

type Scope = 'auto' | 'materials';

export default function SearchScreen() {
  const router = useRouter();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const initialQ = (q || '').trim();
  const [query, setQuery] = useState(initialQ);
  const [scope, setScope] = useState<Scope>('auto');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  const run = async (text?: string, overrideScope?: Scope) => {
    const finalQuery = (text ?? query).trim();
    const useScope = overrideScope ?? scope;
    if (finalQuery.length < 2) {
      setError('至少输入 2 个字，或写一句想问 AI 的问题');
      return;
    }
    setQuery(finalQuery);
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      const res = await api.post<SearchResult>('/search', { query: finalQuery, scope: useScope });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : '检索失败');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (initialQ.length >= 2) void run(initialQ, 'auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);

  const switchScope = (next: Scope) => {
    setScope(next);
    if (result && query.trim().length >= 2) void run(query, next);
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

  const answerTitle =
    result?.mode === 'material-ai'
      ? 'AI 回答 · 结合你的材料'
      : result?.mode === 'general-ai'
        ? 'AI 直接回答 · 材料库未命中'
        : 'AI 回答';

  return (
    <Screen>
      <Text style={styles.title}>搜索与提问</Text>
      <Text style={styles.subtitle}>
        {scope === 'auto'
          ? '既搜你库里的提纲和题目，也能直接问 AI：命中材料会标出处，没命中 AI 直接答'
          : '只在你的提纲文档、卡组原文与题目里检索原文片段，不调用 AI'}
      </Text>

      <View style={styles.segmentRow}>
        <Pressable
          style={[styles.segment, scope === 'auto' && styles.segmentActive]}
          onPress={() => switchScope('auto')}
        >
          <Text style={[styles.segmentText, scope === 'auto' && styles.segmentTextActive]}>材料 + AI 问答</Text>
        </Pressable>
        <Pressable
          style={[styles.segment, scope === 'materials' && styles.segmentActive]}
          onPress={() => switchScope('materials')}
        >
          <Text style={[styles.segmentText, scope === 'materials' && styles.segmentTextActive]}>只查我的材料</Text>
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={scope === 'auto' ? '搜材料关键词，或直接问 AI 一个问题…' : '输入要搜的关键词…'}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          onSubmitEditing={() => run()}
          returnKeyType="search"
        />
      </View>

      <Button
        label={busy ? (scope === 'auto' ? '正在检索并思考…' : '正在检索…') : scope === 'auto' ? '搜索 / 问 AI' : '搜索材料'}
        onPress={() => run()}
        loading={busy}
      />
      <ErrorText message={error} />

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {result ? (
        <View style={{ marginTop: spacing.lg }}>
          {result.answer ? (
            <CardBox style={styles.answerCard}>
              <Text style={styles.answerLabel}>
                {answerTitle} · {(result.tookMs / 1000).toFixed(1)} 秒
              </Text>
              <Text style={styles.answerText}>{result.answer}</Text>
            </CardBox>
          ) : result.mode === 'search-only' ? (
            <CardBox>
              <Text style={styles.hintTitle}>检索到 {result.hits.length} 条材料片段</Text>
              <Text style={styles.hint}>当前是「只查我的材料」模式，未调用 AI；切到上方「材料 + AI 问答」可获得整理好的回答。</Text>
            </CardBox>
          ) : (
            <CardBox>
              <Text style={styles.hintTitle}>
                {result.hits.length > 0 ? '已找到相关材料，但这次 AI 总结没成功' : '材料库没有命中，AI 这次也没返回结果'}
              </Text>
              <Text style={styles.hint}>
                {result.hits.length > 0 ? '可以先看下方命中的原文片段，或稍后重试一次。' : '可以换个说法再问一次，或确认后端 AI 配置正常。'}
              </Text>
            </CardBox>
          )}

          {(result.answer || result.hits.length > 0) ? (
            <View style={styles.actionRow}>
              <Button label="存为文档" onPress={save} loading={saving} style={{ flex: 1 }} />
              <Button label="导出 .md" onPress={exportNow} variant="ghost" style={{ flex: 1 }} />
            </View>
          ) : null}

          {result.hits.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>相关材料 {result.hits.length} 条（点开查看原文）</Text>
              {result.hits.map((hit) => (
                <Pressable
                  key={`${hit.kind}-${hit.index}`}
                  style={({ pressed }) => [styles.hit, pressed && { opacity: 0.85 }]}
                  onPress={() => {
                    if (hit.kind === 'outline' && hit.documentId) router.push(`/documents/${hit.documentId}`);
                    else if (hit.deckId) router.push(`/deck/${hit.deckId}`);
                  }}
                >
                  <View style={styles.hitHead}>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{hit.index}</Text>
                    </View>
                    <Text style={styles.hitLabel} numberOfLines={1}>
                      {hit.label}
                    </Text>
                    <Text style={styles.hitKind}>
                      {hit.kind === 'card' ? '题目' : hit.kind === 'outline' ? '提纲' : '原文'}
                    </Text>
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
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginBottom: spacing.md,
    gap: 3,
  },
  segment: { flex: 1, minHeight: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: colors.primarySoft },
  segmentText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  segmentTextActive: { color: colors.primary, fontWeight: '700' },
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
  answerCard: { borderColor: colors.primary, backgroundColor: colors.primarySoft, marginBottom: spacing.md },
  answerLabel: { fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: spacing.sm, letterSpacing: 0.5 },
  answerText: { fontSize: fontSize.body, color: colors.text, lineHeight: 24 },
  hintTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  hint: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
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
