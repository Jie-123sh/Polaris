import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, ErrorText, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { POINT_TAG_COLORS, exportDocument, splitPointTag } from '../../lib/doc';
import type { ExportFormat } from '../../lib/doc';
import type { DocumentDetail } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

const EXPORT_BUTTONS: { format: ExportFormat; label: string }[] = [
  { format: 'md', label: '导出 .md' },
  { format: 'docx', label: '导出 Word' },
  { format: 'pdf', label: '导出 PDF' },
  { format: 'txt', label: '导出文本' },
];

export default function DocumentDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [subject, setSubject] = useState('');
  const [subjectBusy, setSubjectBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<{ document: DocumentDetail }>(`/documents/${id}`);
      setDoc(res.document);
      setSubject(res.document.subject ?? '');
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

  // 从这篇提纲出题：已经有卡就复用同一个卡组，练习记录不会散落在多处
  const practice = async () => {
    if (!doc) return;
    setPracticeBusy(true);
    setError(null);
    try {
      const res = await api.post<{ deckId: string; created: boolean; cardCount: number }>(
        `/documents/${doc.id}/practice`,
        { count: 10 },
      );
      router.push(`/deck/${res.deckId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '出题失败');
    } finally {
      setPracticeBusy(false);
    }
  };

  const saveSubject = async () => {
    if (!doc) return;
    setSubjectBusy(true);
    setError(null);
    try {
      await api.patch(`/documents/${doc.id}`, { subject: subject.trim() || null });
      setDoc({ ...doc, subject: subject.trim() || null });
      setNotice('科目已更新，库里会按它分组');
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSubjectBusy(false);
    }
  };

  const exportNow = async (format: ExportFormat) => {
    if (!doc) return;
    setExporting(format);
    setError(null);
    setNotice(null);
    try {
      const how = await exportDocument(doc, format);
      setNotice(
        how === 'downloaded'
          ? `已下载 .${format} 文件`
          : format === 'md' || format === 'txt'
            ? '已打开系统分享'
            : '手机端暂以纯文本分享，Word / PDF 文件请在网页版导出',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出失败');
    } finally {
      setExporting(null);
    }
  };

  const remove = async () => {
    if (!doc) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      await api.del(`/documents/${doc.id}`);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败');
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (!doc) {
    return (
      <Screen>
        <ErrorText message={error ?? '文档不存在'} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.head}>
        <View style={[styles.tag, doc.kind === 'search' ? styles.tagSearch : styles.tagOutline]}>
          <Text style={[styles.tagText, { color: doc.kind === 'search' ? colors.success : colors.primary }]}>
            {doc.kind === 'search' ? '检索' : '提纲'}
          </Text>
        </View>
        <Text style={styles.meta}>{doc.deck ? `${doc.deck.title} · ` : ''}{doc.content.length} 字</Text>
      </View>

      <Button
        label={doc.deck ? '继续练这篇' : '从这篇出十道题'}
        onPress={practice}
        loading={practiceBusy}
        style={{ marginBottom: spacing.md }}
      />

      <View style={styles.subjectRow}>
        <TextInput
          value={subject}
          onChangeText={setSubject}
          placeholder="归属科目，如 CS385"
          placeholderTextColor={colors.textMuted}
          style={styles.subjectInput}
        />
        <Button label="保存科目" variant="ghost" onPress={saveSubject} loading={subjectBusy} style={styles.subjectButton} />
      </View>

      <View style={styles.exportRow}>
        {EXPORT_BUTTONS.map((item) => (
          <Button
            key={item.format}
            label={item.label}
            variant="ghost"
            onPress={() => exportNow(item.format)}
            loading={exporting === item.format}
            disabled={exporting !== null}
            style={styles.exportButton}
          />
        ))}
      </View>

      <View style={styles.actionRow}>
        <Button
          label={confirmDelete ? '确认删除' : '删除这篇文档'}
          onPress={remove}
          variant="danger"
          loading={busy}
          style={{ flex: 1 }}
        />
      </View>
      {confirmDelete ? <Text style={styles.warn}>再点一次就删掉，不能恢复</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <ErrorText message={error} />

      <View style={styles.body}>
        {renderMarkdown(doc.content)}
      </View>
    </Screen>
  );
}

/** 只认导出用的那几种标记：# / ## / ### / > / -，够用且不引第三方解析器 */
function renderMarkdown(markdown: string) {
  const lines = markdown.split('\n');
  return lines.map((line, index) => {
    const key = `${index}-${line.slice(0, 8)}`;
    const text = line.trimEnd();

    if (text.startsWith('### ')) {
      return (
        <Text key={key} style={styles.h3}>
          {text.slice(4)}
        </Text>
      );
    }
    if (text.startsWith('## ')) {
      return (
        <Text key={key} style={styles.h2}>
          {text.slice(3)}
        </Text>
      );
    }
    if (text.startsWith('# ')) {
      return (
        <Text key={key} style={styles.h1}>
          {text.slice(2)}
        </Text>
      );
    }
    if (text.startsWith('> ')) {
      return (
        <Text key={key} style={styles.quote}>
          {text.slice(2)}
        </Text>
      );
    }
    if (text.startsWith('- ')) {
      const { tag, rest } = splitPointTag(text.slice(2));
      return (
        <View key={key} style={styles.bulletRow}>
          <View style={styles.dot} />
          <Text style={styles.bulletText}>
            {tag ? (
              <Text style={{ color: POINT_TAG_COLORS[tag], fontWeight: '700' }}>【{tag}】 </Text>
            ) : null}
            {tag ? rest : text.slice(2)}
          </Text>
        </View>
      );
    }
    if (text.trim() === '') return <View key={key} style={{ height: spacing.sm }} />;
    return (
      <Text key={key} style={styles.paragraph}>
        {text}
      </Text>
    );
  });
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  tagOutline: { backgroundColor: colors.primarySoft },
  tagSearch: { backgroundColor: colors.successSoft },
  tagText: { fontSize: 10, fontWeight: '700' },
  meta: { fontSize: fontSize.caption, color: colors.textMuted },
  subjectRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  subjectInput: {
    flex: 1,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: fontSize.caption,
    color: colors.text,
  },
  subjectButton: { height: 40, paddingHorizontal: spacing.lg },
  exportRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md, flexWrap: 'wrap' },
  exportButton: { flex: 1, minWidth: '22%', height: 42, paddingHorizontal: spacing.sm },
  actionRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  warn: { fontSize: fontSize.caption, color: colors.danger, marginBottom: spacing.md },
  notice: { fontSize: fontSize.caption, color: colors.primary, marginBottom: spacing.md },
  body: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  h1: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  h2: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.xs },
  h3: { fontSize: fontSize.caption, fontWeight: '700', color: colors.textMuted, marginTop: spacing.md, marginBottom: spacing.xs },
  quote: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18, fontStyle: 'italic' },
  bulletRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  bulletText: { flex: 1, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 21 },
  paragraph: { fontSize: fontSize.body, color: colors.text, lineHeight: 23 },
});
