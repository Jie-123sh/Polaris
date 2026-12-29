import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MarkdownBlocks from '../../components/MarkdownBlocks';
import MindMapView from '../../components/MindMapView';
import PodcastPlayer from '../../components/PodcastPlayer';
import StudyPackPanel from '../../components/StudyPackPanel';
import VideoOverviewPlayer from '../../components/VideoOverviewPlayer';
import { Button, ErrorText, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { isSourceDoc, kindMeta } from '../../lib/docKind';
import { exportDocument } from '../../lib/doc';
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
  const { user } = useAuth();
  const [maskOn, setMaskOn] = useState(user?.reviewCompareMask ?? true);
  const [hideBoldOn, setHideBoldOn] = useState(user?.reviewCheatsheetMask ?? true);
  const [recallOn, setRecallOn] = useState(user?.reviewMindmapRecall ?? true);
  const [modeKey, setModeKey] = useState(0);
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
          : `已生成 .${format} 文件，请在系统分享面板选择保存位置或应用`,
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

  const meta = kindMeta(doc.kind);

  return (
    <Screen maxWidth={doc.kind === 'mindmap' ? 1080 : 780}>
      <View style={styles.head}>
        <View style={[styles.tag, { backgroundColor: meta.bg }]}>
          <Text style={[styles.tagText, { color: meta.color }]}>{meta.label}</Text>
        </View>
        <Text style={styles.meta}>{doc.deck ? `${doc.deck.title} · ` : ''}{doc.content.length} 字</Text>
      </View>

      {doc.kind !== 'mindmap' ? (
        <Button
          label={doc.deck ? '继续练这篇' : doc.kind === 'compare' ? '拿这份对比表出十道题' : '从这篇出十道题'}
          onPress={practice}
          loading={practiceBusy}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      {isSourceDoc(doc.kind) ? (
        <View style={{ marginBottom: spacing.md }}>
          <StudyPackPanel sourceDoc={{ id: doc.id, title: doc.title, subject: doc.subject }} onGenerated={load} />
        </View>
      ) : null}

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

      {doc.kind === 'mindmap' ? (
        <View style={{ marginBottom: spacing.md, gap: spacing.sm }}>
          <View style={styles.modeBar}>
            <Pressable
              onPress={() => { setRecallOn(!recallOn); setModeKey((k) => k + 1); }}
              style={[styles.modeChip, recallOn && styles.modeChipOn]}
            >
              <Text style={[styles.modeChipText, recallOn && { color: '#fff' }]}>
                {recallOn ? '✓ 回忆模式：收起细枝（已开）' : '开启回忆模式（收起细枝）'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.modeHint}>先看着主分支回想细枝，点节点卡片展开核对；看完把开关关掉就能看全图。</Text>
        </View>
      ) : doc.kind === 'compare' ? (
        <View style={styles.modeBar}>
          <Pressable
            onPress={() => { setMaskOn(!maskOn); setModeKey((k) => k + 1); }}
            style={[styles.modeChip, maskOn && styles.modeChipOn]}
          >
            <Text style={[styles.modeChipText, maskOn && { color: '#fff' }]}>
              {maskOn ? '✓ 遮盖答案自测：已开启' : '开启遮盖答案自测'}
            </Text>
          </Pressable>
          {maskOn ? <Text style={styles.modeHintInline}>点击灰块揭晓答案，再点一下可收回</Text> : null}
        </View>
      ) : doc.kind === 'cheatsheet' ? (
        <View style={styles.modeBar}>
          <Pressable
            onPress={() => { setHideBoldOn(!hideBoldOn); setModeKey((k) => k + 1); }}
            style={[styles.modeChip, hideBoldOn && styles.modeChipOn]}
          >
            <Text style={[styles.modeChipText, hideBoldOn && { color: '#fff' }]}>
              {hideBoldOn ? '✓ 加粗关键词已遮住（默背模式）' : '隐藏加粗关键词默背'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {doc.kind === 'mindmap' ? (
        <MindMapView key={`mm-${modeKey}`} markdown={doc.content} title={doc.title} initialRecall={recallOn} />
      ) : doc.kind === 'podcast' ? (
        <PodcastPlayer markdown={doc.content} initialAutoPause={user?.reviewPodcastPause ?? false} />
      ) : doc.kind === 'video' ? (
        <View style={{ gap: spacing.md }}>
          <VideoOverviewPlayer markdown={doc.content} />
          <View style={styles.body}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.sm }}>讲义文字稿（导出 Word / PDF 同款排版）</Text>
            <MarkdownBlocks markdown={doc.content} />
          </View>
        </View>
      ) : (
        <View style={styles.body}>
          <MarkdownBlocks
            key={`md-${modeKey}`}
            markdown={doc.content}
            maskColumns={doc.kind === 'compare' && maskOn}
            maskBold={doc.kind === 'cheatsheet' && hideBoldOn}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  modeBar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  modeChip: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  modeChipOn: { backgroundColor: colors.primary },
  modeChipText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  modeHint: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  modeHintInline: { fontSize: 12, color: colors.textMuted },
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
