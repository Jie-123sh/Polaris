import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { exportMarkdown, outlineToMarkdown } from '../../lib/doc';
import type { DeckSummary } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

interface Outline {
  title: string;
  sections: { heading: string; points: string[] }[];
  provider: 'ai' | 'fallback';
}

export default function OutlineScreen() {
  const router = useRouter();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [outline, setOutline] = useState<Outline | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ decks: DeckSummary[] }>('/decks');
      setDecks(res.decks);
      setDeckId((current) => current ?? res.decks[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载卡组失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const selectedDeck = decks.find((d) => d.id === deckId) ?? null;

  const markdown = useMemo(
    () =>
      outline
        ? outlineToMarkdown(outline, { deckTitle: selectedDeck?.title })
        : '',
    [outline, selectedDeck?.title],
  );

  const generate = async () => {
    if (!deckId) return;
    setBusy(true);
    setError(null);
    setOutline(null);
    setSavedId(null);
    setNotice(null);
    try {
      const res = await api.post<Outline>('/outline', { deckId });
      setOutline(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成提纲失败');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!outline) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post<{ document: { id: string } }>('/documents', {
        title: outline.title,
        content: markdown,
        kind: 'outline',
        deckId: deckId ?? undefined,
      });
      setSavedId(res.document.id);
      setNotice('已存进「文档」，可以随时回看或导出');
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const exportNow = async () => {
    if (!outline) return;
    try {
      const how = await exportMarkdown(outline.title, markdown);
      setNotice(how === 'downloaded' ? '已下载 .md 文件' : '已打开系统分享');
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出失败');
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
      <PageHeader title="提纲" subtitle="挑一个卡组，把材料捋成「章节 → 要点」" />
      <ErrorText message={error} />

      {decks.length === 0 ? (
        <Empty title="还没有材料" hint="先在首页建一个卡组，提纲要基于卡组的原文生成" />
      ) : (
        <>
          <View style={styles.toolRow}>
            <Pressable style={styles.docLink} onPress={() => router.push('/documents')}>
              <Text style={styles.docLinkText}>我的文档</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>选卡组</Text>
          <View style={styles.chips}>
            {decks.map((deck) => (
              <Pressable
                key={deck.id}
                onPress={() => {
                  setDeckId(deck.id);
                  setOutline(null);
                  setSavedId(null);
                  setNotice(null);
                }}
                style={[styles.chip, deckId === deck.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, deckId === deck.id && styles.chipTextActive]} numberOfLines={1}>
                  {deck.title}
                </Text>
              </Pressable>
            ))}
          </View>

          <Button label={busy ? '正在归纳…' : '生成提纲'} onPress={generate} loading={busy} />

          {outline ? (
            <View style={{ marginTop: spacing.xl }}>
              <Text style={styles.outlineTitle}>{outline.title}</Text>
              {outline.provider === 'fallback' ? (
                <Text style={styles.hint}>当前没有配 AI，这里按句子顺序抽的要点。配好 key 后会归纳成真正的结构。</Text>
              ) : null}

              <View style={styles.actionRow}>
                <Button
                  label={savedId ? '已保存' : '保存为文档'}
                  onPress={savedId ? () => router.push(`/documents/${savedId}`) : save}
                  variant={savedId ? 'ghost' : 'primary'}
                  loading={saving}
                  disabled={Boolean(savedId)}
                  style={{ flex: 1 }}
                />
                <Button label="导出 .md" onPress={exportNow} variant="ghost" style={{ flex: 1 }} />
              </View>

              {notice ? <Text style={styles.notice}>{notice}</Text> : null}

              {outline.sections.map((section, index) => (
                <CardBox key={index}>
                  <Text style={styles.heading}>{section.heading}</Text>
                  {section.points.map((point, i) => (
                    <View key={i} style={styles.pointRow}>
                      <View style={styles.dot} />
                      <Text style={styles.pointText}>{point}</Text>
                    </View>
                  ))}
                </CardBox>
              ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  toolRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: spacing.sm },
  docLink: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  docLinkText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.textMuted },
  label: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  chip: {
    maxWidth: '100%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: colors.primary },
  outlineTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  actionRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  notice: { fontSize: fontSize.caption, color: colors.primary, marginBottom: spacing.md },
  heading: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  pointRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  pointText: { flex: 1, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 21 },
  hint: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 18 },
});
