import { t } from "../../lib/i18n";import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MarkdownBlocks from '../../components/MarkdownBlocks';
import MindMapView from '../../components/MindMapView';
import PodcastPlayer from '../../components/PodcastPlayer';
import ReadAloudBar from '../../components/ReadAloudBar';
import StudyPackPanel from '../../components/StudyPackPanel';
import VideoOverviewPlayer from '../../components/VideoOverviewPlayer';
import { Button, ErrorText, Loading, Screen } from '../../components/ui';
import { useI18n } from '../../components/I18nProvider';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { isSourceDoc, kindMeta } from '../../lib/docKind';
import { exportDocument } from '../../lib/doc';
import type { ExportFormat } from '../../lib/doc';
import type { DocumentDetail } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

const EXPORT_BUTTONS: {format: ExportFormat;label: string;}[] = [
{ format: 'md', get label() { return t("导出 .md"); } },
{ format: 'docx', get label() { return t("导出 Word"); } },
{ format: 'pdf', get label() { return t("导出 PDF"); } },
{ format: 'txt', get label() { return t("导出文本"); } }];


export default function DocumentDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{id: string;}>();
  const { user } = useAuth();
  const { lang } = useI18n();
  const [translating, setTranslating] = useState(false);
  const autoTriedRef = useRef<string | null>(null);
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
      const res = await api.get<{document: DocumentDetail;}>(`/documents/${id}`);
      setDoc(res.document);
      setSubject(res.document.subject ?? '');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载失败"));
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
      const res = await api.post<{deckId: string;created: boolean;cardCount: number;}>(
        `/documents/${doc.id}/practice`,
        { count: 10 }
      );
      router.push(`/deck/${res.deckId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("出题失败"));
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
      setNotice(t("科目已更新，库里会按它分组"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("保存失败"));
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
        how === 'downloaded' ? t("已下载 .{0} 文件", { 0:
          format }) : t("已生成 .{0} 文件，请在系统分享面板选择保存位置或应用", { 0:
          format })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t("导出失败"));
    } finally {
      setExporting(null);
    }
  };

  // 原地语言转换：文档当前语言与界面语言不一致时自动转换，并支持再转回另一种语言
  const translateDoc = async (target: 'zh' | 'en', auto = false) => {
    if (!doc || translating) return;
    setTranslating(true);
    if (!auto) setNotice(null);
    setError(null);
    try {
      await api.post(`/documents/${doc.id}/translate`, { target });
      await load();
      setNotice(t("已转换为{0}", { 0: t(target === 'en' ? '英文' : '中文') }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("生成失败"));
    } finally {
      setTranslating(false);
    }
  };

  const docLang: 'zh' | 'en' = doc?.language === 'en' ? 'en' : 'zh';
  const otherLang: 'zh' | 'en' = docLang === 'en' ? 'zh' : 'en';

  useEffect(() => {
    if (loading || !doc) return;
    if (docLang === lang) return;
    const key = `${doc.id}:${docLang}->${lang}`;
    if (autoTriedRef.current === key) return;
    autoTriedRef.current = key;
    void translateDoc(lang, true);
  }, [doc, docLang, lang, loading, translating]);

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
      setError(e instanceof Error ? e.message : t("删除失败"));
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>);

  }

  if (!doc) {
    return (
      <Screen>
        <ErrorText message={error ?? t("文档不存在")} />
      </Screen>);

  }

  // 文档语言与界面不一致时先显示转换中，避免先闪出另一种语言再自动切换
  if (docLang !== lang && !error) {
    return (
      <Screen>
        <Loading />
        <Text style={styles.notice}>{t("正在自动转换为{0}…", { 0: t(lang === 'en' ? '英文' : '中文') })}</Text>
      </Screen>);
  }

  const meta = kindMeta(doc.kind);

  return (
    <Screen maxWidth={doc.kind === 'mindmap' ? 1080 : 780}>
      <View style={styles.head}>
        <View style={[styles.tag, { backgroundColor: meta.bg }]}>
          <Text style={[styles.tagText, { color: meta.color }]}>{meta.label}</Text>
        </View>
        <Text style={styles.meta}>{t("{0}{1} 字", { 0: doc.deck ? `${doc.deck.title} · ` : '', 1: doc.content.length })}</Text>
        {doc.language && doc.language !== lang ?
        <View style={styles.langBadge}>
            <Text style={styles.langBadgeText}>{t("本文档为{0}文档", { 0: t(doc.language === 'en' ? '英文' : '中文') })}</Text>
          </View> :
        null}
      </View>

      {doc.kind !== 'mindmap' ?
      <Button
        label={doc.deck ? t("继续练这篇") : doc.kind === 'compare' ? t("拿这份对比表出十道题") : t("从这篇出十道题")}
        onPress={practice}
        loading={practiceBusy}
        style={{ marginBottom: spacing.md }}
      /> :
      null}

      {isSourceDoc(doc.kind) ?
      <View style={{ marginBottom: spacing.md }}>
          <StudyPackPanel sourceDoc={{ id: doc.id, title: doc.title, subject: doc.subject }} onGenerated={load} />
        </View> :
      null}

      <View style={styles.subjectRow}>
        <TextInput
          value={subject}
          onChangeText={setSubject}
          placeholder={t("归属科目，如 CS385")}
          placeholderTextColor={colors.textMuted}
          style={styles.subjectInput}
        />
        <Button label={t("保存科目")} variant="soft" size="sm" onPress={saveSubject} loading={subjectBusy} style={styles.subjectButton} />
      </View>

      <View style={styles.exportRow}>
        {EXPORT_BUTTONS.map((item) =>
        <Button
          key={item.format}
          label={item.label}
          variant="soft"
          size="sm"
          onPress={() => exportNow(item.format)}
          loading={exporting === item.format}
          disabled={exporting !== null}
          style={styles.exportButton}
        />
        )}
      </View>

      <View style={styles.actionRow}>
        <Button
          label={translating ? t("正在转换为 {0}…", { 0: t(otherLang === 'en' ? '英文' : '中文') }) : t("转换为{0}", { 0: t(otherLang === 'en' ? '英文' : '中文') })}
          size="sm"
          variant="outline"
          onPress={() => translateDoc(otherLang)}
          loading={translating}
          disabled={busy || exporting !== null || translating}
        />
        <Button
          label={confirmDelete ? t("确认删除") : t("删除这篇文档")}
          size="sm"
          onPress={remove}
          variant={confirmDelete ? 'dangerSolid' : 'dangerText'}
          loading={busy}
          style={{ alignSelf: 'flex-start' }}
        />
      </View>
      {confirmDelete ? <Text style={styles.warn}>{t("再点一次就删掉，不能恢复")}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <ErrorText message={error} />

      {doc.kind === 'mindmap' ?
      <View style={{ marginBottom: spacing.md, gap: spacing.sm }}>
          <View style={styles.modeBar}>
            <Pressable
            onPress={() => {setRecallOn(!recallOn);setModeKey((k) => k + 1);}}
            style={[styles.modeChip, recallOn && styles.modeChipOn]}
          >
              <Text style={[styles.modeChipText, recallOn && { color: colors.primaryDeep }]}>
                {recallOn ? t("✓ 回忆模式：收起细枝（已开）") : t("开启回忆模式（收起细枝）")}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.modeHint}>{t("先看着主分支回想细枝，点节点卡片展开核对；看完把开关关掉就能看全图。")}</Text>
        </View> :
      doc.kind === 'compare' ?
      <View style={styles.modeBar}>
          <Pressable
          onPress={() => {setMaskOn(!maskOn);setModeKey((k) => k + 1);}}
          style={[styles.modeChip, maskOn && styles.modeChipOn]}
        >
            <Text style={[styles.modeChipText, maskOn && { color: colors.primaryDeep }]}>
              {maskOn ? t("✓ 遮盖答案自测：已开启") : t("开启遮盖答案自测")}
            </Text>
          </Pressable>
          {maskOn ? <Text style={styles.modeHintInline}>{t("点击灰块揭晓答案，再点一下可收回")}</Text> : null}
        </View> :
      doc.kind === 'cheatsheet' ?
      <View style={styles.modeBar}>
          <Pressable
          onPress={() => {setHideBoldOn(!hideBoldOn);setModeKey((k) => k + 1);}}
          style={[styles.modeChip, hideBoldOn && styles.modeChipOn]}
        >
            <Text style={[styles.modeChipText, hideBoldOn && { color: colors.primaryDeep }]}>
              {hideBoldOn ? t("✓ 加粗关键词已遮住（默背模式）") : t("隐藏加粗关键词默背")}
            </Text>
          </Pressable>
        </View> :
      null}

      {doc.kind !== 'mindmap' && doc.kind !== 'podcast' ?
      <View style={{ marginBottom: spacing.md }}>
          <ReadAloudBar markdown={doc.content} />
        </View> :
      null}

      {doc.kind === 'mindmap' ?
      <MindMapView key={`mm-${modeKey}`} markdown={doc.content} title={doc.title} initialRecall={recallOn} /> :
      doc.kind === 'podcast' ?
      <PodcastPlayer markdown={doc.content} initialAutoPause={user?.reviewPodcastPause ?? false} /> :
      doc.kind === 'video' ?
      <View style={{ gap: spacing.md }}>
          <VideoOverviewPlayer markdown={doc.content} />
          <View style={styles.body}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.sm }}>{t("讲义文字稿（导出 Word / PDF 同款排版）")}</Text>
            <MarkdownBlocks markdown={doc.content} />
          </View>
        </View> :

      <View style={styles.body}>
          <MarkdownBlocks
          key={`md-${modeKey}`}
          markdown={doc.content}
          maskColumns={doc.kind === 'compare' && maskOn}
          maskBold={doc.kind === 'cheatsheet' && hideBoldOn}
        />
        </View>
      }
    </Screen>);

}

const styles = StyleSheet.create({
  modeBar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  modeChip: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    height: 34,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border
  },
  modeChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5 },
  modeChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  modeHint: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  modeHintInline: { fontSize: 12, color: colors.textMuted },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  tagOutline: { backgroundColor: colors.primarySoft },
  tagSearch: { backgroundColor: colors.successSoft },
  tagText: { fontSize: 10, fontWeight: '700' },
  meta: { fontSize: fontSize.caption, color: colors.textMuted },
  langBadge: { backgroundColor: colors.accentSoft, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2 },
  langBadgeText: { fontSize: 10, fontWeight: '700', color: colors.accentDeep },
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
    color: colors.text
  },
  subjectButton: { height: 40, paddingHorizontal: spacing.lg },
  exportRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md, flexWrap: 'wrap' },
  exportButton: { flex: 1, minWidth: '22%', height: 42, paddingHorizontal: spacing.sm },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  warn: { fontSize: fontSize.caption, color: colors.danger, marginBottom: spacing.md },
  notice: { fontSize: fontSize.caption, color: colors.primaryDeep, marginBottom: spacing.md },
  body: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg
  },
  h1: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  h2: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.xs },
  h3: { fontSize: fontSize.caption, fontWeight: '700', color: colors.textMuted, marginTop: spacing.md, marginBottom: spacing.xs },
  quote: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18, fontStyle: 'italic' },
  bulletRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  bulletText: { flex: 1, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 21 },
  paragraph: { fontSize: fontSize.body, color: colors.text, lineHeight: 23 }
});
