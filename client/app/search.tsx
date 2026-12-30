import { t } from "../lib/i18n";import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import VoiceMicButton from '../components/VoiceMicButton';
import { Button, CardBox, ErrorText, Screen, Segment } from '../components/ui';
import { api } from '../lib/api';
import { useVoiceInput } from '../lib/voiceInput';
import { exportMarkdown, searchToMarkdown } from '../lib/doc';
import type { SearchResult } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

type Scope = 'auto' | 'materials';

export default function SearchScreen() {
  const router = useRouter();
  const { q } = useLocalSearchParams<{q?: string;}>();
  const initialQ = (q || '').trim();
  const [query, setQuery] = useState(initialQ);
  const [scope, setScope] = useState<Scope>('auto');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  // 语音提问：识别结果直接填进输入框，可修改后再点搜索 / 问 AI
  const voice = useVoiceInput({
    onTranscript: (text) => {
      setQuery(text);
      setError(null);
    },
    onPartial: (text) => setQuery(text)
  });

  const run = async (text?: string, overrideScope?: Scope) => {
    const finalQuery = (text ?? query).trim();
    const useScope = overrideScope ?? scope;
    if (finalQuery.length < 2) {
      setError(t("至少输入 2 个字，或写一句想问 AI 的问题"));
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
      setError(e instanceof Error ? e.message : t("检索失败"));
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
      const res = await api.post<{document: {id: string;};}>('/documents', {
        title: result.query,
        content: searchToMarkdown(result),
        kind: 'search'
      });
      setNotice(t("已存进「文档」"));
      router.push(`/documents/${res.document.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("保存失败"));
    } finally {
      setSaving(false);
    }
  };

  const exportNow = async () => {
    if (!result) return;
    try {
      const how = await exportMarkdown(result.query, searchToMarkdown(result));
      setNotice(how === 'downloaded' ? t("已下载 .md 文件") : t("已打开系统分享"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("导出失败"));
    }
  };

  const answerTitle =
  result?.mode === 'material-ai' ? t("AI 回答 · 结合你的材料") :

  result?.mode === 'general-ai' ? t("AI 直接回答 · 材料库未命中") : t("AI 回答");



  return (
    <Screen>
      <Text style={styles.subtitle}>
        {scope === 'auto' ? t("既搜你库里的提纲和题目，也能直接问 AI：命中材料会标出处，没命中 AI 直接答") : t("只在你的提纲文档、卡组原文与题目里检索原文片段，不调用 AI")

        }
      </Text>

      <Segment
        options={[
        { key: 'auto', label: t("材料 + AI 问答") },
        { key: 'materials', label: t("只查我的材料") }]
        }
        value={scope}
        onChange={switchScope}
        style={{ marginBottom: spacing.md }}
      />

      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={voice.listening ? t("正在聆听，请说话…") : scope === 'auto' ? t("搜材料关键词，或直接问 AI 一个问题…") : t("输入要搜的关键词…")}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { flex: 1 }]}
          onSubmitEditing={() => run()}
          returnKeyType="search"
        />
        <VoiceMicButton phase={voice.phase} onPress={voice.toggle} size={40} />
      </View>
      {voice.error || voice.notice ? (
        <Text style={[styles.voiceHint, voice.error ? styles.voiceError : null]}>{voice.error ?? voice.notice}</Text>
      ) : null}

      <Button
        label={busy ? scope === 'auto' ? t("正在检索并思考…") : t("正在检索…") : scope === 'auto' ? t("搜索 / 问 AI") : t("搜索材料")}
        onPress={() => run()}
        loading={busy}
      />
      <ErrorText message={error} />

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {result ?
      <View style={{ marginTop: spacing.lg }}>
          {result.answer ?
        <CardBox style={styles.answerCard}>
              <Text style={styles.answerLabel}>{t("{0} · {1}秒", { 0:
              answerTitle, 1: (result.tookMs / 1000).toFixed(1) })}
          </Text>
              <Text style={styles.answerText}>{result.answer}</Text>
            </CardBox> :
        result.mode === 'search-only' ?
        <CardBox>
              <Text style={styles.hintTitle}>{t("检索到 {0} 条材料片段", { 0: result.hits.length })}</Text>
              <Text style={styles.hint}>{t("当前是「只查我的材料」模式，未调用 AI；切到上方「材料 + AI 问答」可获得整理好的回答。")}</Text>
            </CardBox> :

        <CardBox>
              <Text style={styles.hintTitle}>
                {result.hits.length > 0 ? t("已找到相关材料，但这次 AI 总结没成功") : t("材料库没有命中，AI 这次也没返回结果")}
              </Text>
              <Text style={styles.hint}>
                {result.hits.length > 0 ? t("可以先看下方命中的原文片段，或稍后重试一次。") : t("可以换个说法再问一次，或确认后端 AI 配置正常。")}
              </Text>
            </CardBox>
        }

          {result.answer || result.hits.length > 0 ?
        <View style={styles.actionRow}>
              <Button label={t("存为文档")} size="sm" onPress={save} loading={saving} style={{ flex: 1 }} />
              <Button label={t("导出 .md")} size="sm" onPress={exportNow} variant="soft" style={{ flex: 1 }} />
            </View> :
        null}

          {result.hits.length > 0 ?
        <>
              <Text style={styles.sectionTitle}>{t("相关材料 {0} 条（点开查看原文）", { 0: result.hits.length })}</Text>
              {result.hits.map((hit) =>
          <Pressable
            key={`${hit.kind}-${hit.index}`}
            style={({ pressed }) => [styles.hit, pressed && { backgroundColor: colors.surfaceAlt }]}
            onPress={() => {
              if (hit.kind === 'outline' && hit.documentId) router.push(`/documents/${hit.documentId}`);else
              if (hit.deckId) router.push(`/deck/${hit.deckId}`);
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
                      {hit.kind === 'card' ? t("题目") : hit.kind === 'outline' ? t("提纲") : t("原文")}
                    </Text>
                  </View>
                  <Text style={styles.snippet}>{hit.snippet}</Text>
                </Pressable>
          )}
            </> :
        null}
        </View> :
      null}
    </Screen>);

}

const styles = StyleSheet.create({
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginBottom: spacing.md,
    gap: 3
  },
  segment: { flex: 1, minHeight: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: colors.primarySoft },
  segmentText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  segmentTextActive: { color: colors.primary, fontWeight: '700' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  voiceHint: { marginTop: -spacing.sm, marginBottom: spacing.md, marginHorizontal: spacing.xs, fontSize: fontSize.caption, color: colors.primaryDeep, lineHeight: 18 },
  voiceError: { color: colors.danger },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: fontSize.body,
    color: colors.text
  },
  notice: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.primaryDeep },
  answerCard: { borderColor: colors.primary, backgroundColor: colors.primarySoft, marginBottom: spacing.md },
  answerLabel: { fontSize: 11, fontWeight: '700', color: colors.primaryDeep, marginBottom: spacing.sm, letterSpacing: 0.5 },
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
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04)'
  },
  hitHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.primaryDeep },
  hitLabel: { flex: 1, fontSize: fontSize.caption, fontWeight: '600', color: colors.text },
  hitKind: { fontSize: 10, color: colors.textMuted },
  snippet: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 20 }
});
