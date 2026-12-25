import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, ErrorText, Field, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { POINT_TAG_COLORS, outlineToMarkdown, splitPointTag } from '../../lib/doc';
import { colors, fontSize, radius, spacing } from '../../theme';

interface Outline {
  title: string;
  subject?: string;
  sections: { heading: string; points: string[] }[];
  provider: 'ai' | 'fallback';
}

export default function NewOutlineScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const sourceNameRef = useRef<string>('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [outline, setOutline] = useState<Outline | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markdown = useMemo(() => (outline ? outlineToMarkdown(outline) : ''), [outline]);

  // 拿到材料文字后直接生成标题、科目和提纲，不用手填也不用多点按钮
  const generateFrom = async (raw: string, fileName?: string) => {
    const clean = raw.trim();
    if (clean.length < 50) {
      setError('材料至少 50 个字，太短归纳不出结构');
      return;
    }
    if (fileName) sourceNameRef.current = fileName;
    setBusy(true);
    setError(null);
    setOutline(null);
    try {
      const res = await api.post<Outline>('/outline', {
        text: clean,
        fileName: sourceNameRef.current || undefined,
      });
      setOutline(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败');
    } finally {
      setBusy(false);
    }
  };

  // 拍一页课件转成原文，接地气；识别只转写，不归纳
  const importFromImage = async (fromCamera: boolean) => {
    setError(null);
    try {
      if (fromCamera && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError('没有相机权限，可以改成从相册选图');
          return;
        }
      }

      const picked = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
      if (picked.canceled || !picked.assets?.[0]) return;

      const asset = picked.assets[0];
      const form = new FormData();
      const file = (asset as { file?: File | null }).file;
      if (file) {
        form.append('file', file);
      } else {
        form.append('file', { uri: asset.uri, name: 'page.jpg', type: asset.mimeType ?? 'image/jpeg' } as unknown as Blob);
      }

      setPhotoBusy(true);
      const res = await api.upload<{ text: string; provider: 'vision' | 'ocr' }>('/outline/extract', form);
      // 多页讲义可以连着拍，已有内容就往后接，接完自动重新生成
      const merged = text.trim() ? `${text.trim()}\n${res.text}` : res.text;
      setText(merged);
      await generateFrom(merged, sourceNameRef.current || '课堂拍照讲义');
    } catch (e) {
      setError(e instanceof Error ? e.message : '识别失败');
    } finally {
      setPhotoBusy(false);
    }
  };

  // PDF / Word / PPT 走本地抽文，比视觉模型快，也不额外花钱
  const importFromFile = async () => {
    setError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) return;

      const asset = picked.assets[0];
      const name = asset.name || 'document.pdf';
      if (asset.size && asset.size > 20 * 1024 * 1024) {
        setError('文件超过 20 MB，换个小一点的，或只截取要用的章节');
        return;
      }

      const form = new FormData();
      const file = (asset as { file?: File | null }).file;
      if (file) {
        form.append('file', file);
      } else {
        form.append('file', { uri: asset.uri, name, type: asset.mimeType ?? 'application/octet-stream' } as unknown as Blob);
      }

      setPhotoBusy(true);
      const res = await api.upload<{ text: string; provider: string; kind?: string }>('/outline/extract', form);
      const merged = text.trim() ? `${text.trim()}\n\n${res.text}` : res.text;
      setText(merged);
      await generateFrom(merged, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败');
    } finally {
      setPhotoBusy(false);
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
        subject: outline.subject?.trim() || undefined,
      });
      router.replace(`/documents/${res.document.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
      setSaving(false);
    }
  };

  const status = photoBusy
    ? '正在读取材料…'
    : busy
      ? '正在按考点块生成提纲…'
      : text.trim()
        ? `已读取 ${text.trim().length} 字`
        : '';

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹ 返回</Text>
      </Pressable>

      <Text style={styles.title}>新建提纲</Text>
      <Text style={styles.subtitle}>选文件（PDF / Word / PPT）、拍照或粘贴文字，标题、科目和考点提纲全部自动生成并归档</Text>

      <View style={styles.importRow}>
        <Pressable style={styles.importBtn} onPress={() => importFromImage(true)} disabled={photoBusy || busy}>
          <Text style={styles.importIcon}>📷</Text>
          <Text style={styles.importTitle}>{photoBusy ? '处理中…' : '拍照'}</Text>
          <Text style={styles.importHint}>拍课件 / 题目</Text>
        </Pressable>
        <Pressable style={styles.importBtn} onPress={() => importFromImage(false)} disabled={photoBusy || busy}>
          <Text style={styles.importIcon}>🖼️</Text>
          <Text style={styles.importTitle}>相册</Text>
          <Text style={styles.importHint}>选已存的截图</Text>
        </Pressable>
        <Pressable style={styles.importBtn} onPress={importFromFile} disabled={photoBusy || busy}>
          <Text style={styles.importIcon}>📄</Text>
          <Text style={styles.importTitle}>文件</Text>
          <Text style={styles.importHint}>PDF · Word · PPT</Text>
        </Pressable>
      </View>

      {status ? <Text style={styles.status}>{status}</Text> : null}

      <Pressable onPress={() => setPasteOpen((open) => !open)} style={styles.pasteToggle}>
        <Text style={styles.pasteToggleText}>{pasteOpen ? '收起文字输入' : '没有文件？直接粘贴文字'}</Text>
      </Pressable>

      {pasteOpen ? (
        <View style={{ marginBottom: spacing.md }}>
          <Field
            label="材料原文"
            value={text}
            onChangeText={setText}
            placeholder="把笔记、讲义原文粘到这里，再点下面的按钮"
            multiline
            style={styles.textArea}
          />
          <Button
            label={busy ? '正在归纳…' : '生成提纲'}
            onPress={() => generateFrom(text)}
            loading={busy}
            disabled={photoBusy || text.trim().length < 50}
          />
        </View>
      ) : null}

      <ErrorText message={error} />

      {outline ? (
        <View style={{ marginTop: spacing.xl }}>
          <Text style={styles.sectionLabel}>提纲预览</Text>
          <Text style={styles.outlineTitle}>{outline.title}</Text>
          {outline.subject ? (
            <View style={styles.subjectRow}>
              <Text style={styles.subjectBadge}>{outline.subject}</Text>
              <Text style={styles.subjectHint}>科目已自动识别，保存后按此归档</Text>
            </View>
          ) : null}
          {outline.provider === 'fallback' ? (
            <Text style={styles.hint}>模型这次没返回结果，暂时退回按句子抽要点；可重试一次。</Text>
          ) : (
            <View style={styles.legendRow}>
              {Object.entries(POINT_TAG_COLORS).map(([tag, color]) => (
                <Text key={tag} style={[styles.legendTag, { color }]}>
                  【{tag}】
                </Text>
              ))}
            </View>
          )}

          <Button
            label={saving ? '正在保存…' : '存进我的库'}
            onPress={save}
            loading={saving}
            style={{ marginBottom: spacing.md }}
          />

          {outline.sections.map((section, index) => (
            <CardBox key={index}>
              <Text style={styles.heading}>
                {index + 1}. {section.heading}
              </Text>
              {section.points.map((point, i) => {
                const { tag, rest } = splitPointTag(point);
                return (
                  <View key={i} style={styles.pointRow}>
                    <View style={styles.dot} />
                    <Text style={styles.pointText}>
                      {tag ? (
                        <Text style={{ color: POINT_TAG_COLORS[tag], fontWeight: '700' }}>【{tag}】 </Text>
                      ) : null}
                      {tag ? rest : point}
                    </Text>
                  </View>
                );
              })}
            </CardBox>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { paddingVertical: spacing.sm, marginBottom: spacing.xs },
  backText: { fontSize: fontSize.caption, color: colors.textMuted },
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  importRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  importBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
  },
  importIcon: { fontSize: 20, lineHeight: 26 },
  importTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.primary, marginTop: 2 },
  importHint: { fontSize: 10, color: colors.textMuted, marginTop: 2, textAlign: 'center' },
  status: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.xs },
  pasteToggle: { paddingVertical: spacing.sm, marginBottom: spacing.xs },
  pasteToggleText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
  textArea: { height: 150, textAlignVertical: 'top', paddingTop: spacing.md },
  sectionLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.xs },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: -spacing.sm, marginBottom: spacing.md },
  legendTag: { fontSize: fontSize.caption, fontWeight: '700', marginRight: spacing.sm },
  outlineTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  subjectRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  subjectBadge: {
    fontSize: fontSize.caption,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  subjectHint: { fontSize: fontSize.caption, color: colors.textMuted },
  hint: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 18 },
  heading: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  pointRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  pointText: { flex: 1, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 21 },
});
