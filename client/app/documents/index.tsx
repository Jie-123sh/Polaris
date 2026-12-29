import { t } from "../../lib/i18n";import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import PersonalizeSheet from '../../components/PersonalizeSheet';
import { useCustomization } from '../../components/CustomizationProvider';
import { Empty, ErrorText, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { DocumentSummary } from '../../lib/types';
import { kindMeta } from '../../lib/docKind';
import { PALETTES } from '../../lib/customization';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function DocumentsScreen() {
  const router = useRouter();
  const { docMark, setDocMark, resetDocMark } = useCustomization();
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [docPicker, setDocPicker] = useState<DocumentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{documents: DocumentSummary[];}>('/documents');
      setDocuments(res.documents);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载文档失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>);

  }

  return (
    <Screen>
      <Text style={styles.subtitle}>{t("提纲和检索结果都存在这里，点开能导出 .md、Word、PDF 或纯文本")}</Text>
      {documents.length > 0 ? (
        <Text style={styles.docHint}>{t("长按文档可加星标、置顶或设置标签色")}</Text>
      ) : null}
      <ErrorText message={error} />

      {documents.length === 0 ?
      <Empty title={t("还没有文档")} hint={t("在「我的库」页生成后点保存，或搜索完点「存为文档」")} /> :

      [...documents]
        .sort((a, b) => Number(Boolean(docMark(b.id).pinned)) - Number(Boolean(docMark(a.id).pinned)))
        .map((doc) => {
          const mark = docMark(doc.id);
          const accent = mark.color ? PALETTES[mark.color] : null;
          return (
      <Pressable
        key={doc.id}
        style={({ pressed }) => [
          styles.card,
          accent && { borderLeftWidth: 3, borderLeftColor: accent.main },
          pressed && { backgroundColor: colors.surfaceAlt },
        ]}
        onPress={() => router.push(`/documents/${doc.id}`)}
        onLongPress={() => setDocPicker(doc)}
        delayLongPress={350}
        accessibilityHint={t("长按文档可加星标、置顶或设置标签色")}
      >
            <View style={styles.head}>
              <View style={[styles.tag, { backgroundColor: kindMeta(doc.kind).bg }]}>
                <Text style={[styles.tagText, { color: kindMeta(doc.kind).color }]}>
                  {kindMeta(doc.kind).short}
                </Text>
              </View>
              {mark.starred ? (
                <Ionicons name="star" size={14} color={accent ? accent.ink : PALETTES.butter.ink} />
              ) : null}
              <Text style={styles.cardTitle} numberOfLines={1}>
                {doc.title}
              </Text>
              {mark.pinned ? (
                <View style={styles.pinBadge}>
                  <Text style={styles.pinBadgeText}>{t("置顶")}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.preview} numberOfLines={2}>
              {doc.preview}
            </Text>
            <Text style={styles.meta}>{t("{0}{1} · {2}字", { 0:
            doc.deck ? `${doc.deck.title} · ` : '', 1:
            formatTime(doc.updatedAt), 2: doc.charCount })}
        </Text>
          </Pressable>
          );
        })
      }

      <PersonalizeSheet
        visible={docPicker !== null}
        onClose={() => setDocPicker(null)}
        mode="doc"
        previewTitle={docPicker?.title ?? ''}
        previewSubtitle={docPicker ? kindMeta(docPicker.kind).label : undefined}
        docBadge={
          docPicker
            ? {
                label: kindMeta(docPicker.kind).short,
                bg: kindMeta(docPicker.kind).bg,
                color: kindMeta(docPicker.kind).color,
              }
            : undefined
        }
        docMark={docPicker ? docMark(docPicker.id) : {}}
        onDocMark={(patch) => {
          if (docPicker) setDocMark(docPicker.id, patch);
        }}
        pinned={docPicker ? Boolean(docMark(docPicker.id).pinned) : false}
        onPinnedChange={(pinned) => {
          if (docPicker) setDocMark(docPicker.id, { pinned });
        }}
        onReset={() => {
          if (docPicker) resetDocMark(docPicker.id);
        }}
      />
    </Screen>);

}

function formatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return t("今天 {0}:{1}", { 0: pad(date.getHours()), 1: pad(date.getMinutes()) });
  return t("{0} 月 {1} 日", { 0: date.getMonth() + 1, 1: date.getDate() });
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

const styles = StyleSheet.create({
  subtitle: { marginTop: 0, marginBottom: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  docHint: { marginBottom: spacing.md, fontSize: fontSize.caption, color: colors.textMuted },
  pinBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pinBadgeText: { fontSize: 9, fontWeight: '800', color: colors.primaryDeep },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04)'
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  tagOutline: { backgroundColor: colors.primarySoft },
  tagSearch: { backgroundColor: colors.successSoft },
  tagText: { fontSize: 10, fontWeight: '700' },
  cardTitle: { flex: 1, fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  preview: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  meta: { marginTop: spacing.sm, fontSize: 11, color: colors.textMuted }
});