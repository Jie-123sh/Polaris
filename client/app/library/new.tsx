import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, ErrorText, Field, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { outlineToMarkdown } from '../../lib/doc';
import { colors, fontSize, radius, spacing } from '../../theme';

interface Outline {
  title: string;
  sections: { heading: string; points: string[] }[];
  provider: 'ai' | 'fallback';
}

export default function NewOutlineScreen() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [outline, setOutline] = useState<Outline | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markdown = useMemo(() => (outline ? outlineToMarkdown(outline) : ''), [outline]);
  const tooShort = text.trim().length > 0 && text.trim().length < 50;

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
      // 多页讲义可以连着拍，已有内容就往后接
      setText((prev) => (prev.trim() ? `${prev.trim()}\n${res.text}` : res.text));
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
      setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.text}` : res.text));
      if (res.text.length > 20000) {
        setError(`已导入 ${res.text.length} 字，超过 20000 字上限，生成前请删掉用不上的部分`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败');
    } finally {
      setPhotoBusy(false);
    }
  };

  const generate = async () => {
    if (text.trim().length < 50) {
      setError('材料至少 50 个字，太短归纳不出结构');
      return;
    }
    setBusy(true);
    setError(null);
    setOutline(null);
    try {
      const res = await api.post<Outline>('/outline', {
        text: text.trim(),
        title: title.trim() || undefined,
      });
      setOutline(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败');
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
        subject: subject.trim() || undefined,
      });
      router.replace(`/documents/${res.document.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹ 返回</Text>
      </Pressable>

      <Text style={styles.title}>新建提纲</Text>
      <Text style={styles.subtitle}>拍课件、选文件（PDF / Word / PPT）或直接粘贴，识别出文字后归纳成「章节 → 要点」</Text>

      <View style={styles.importRow}>
        <Pressable style={styles.importBtn} onPress={() => importFromImage(true)} disabled={photoBusy}>
          <Text style={styles.importIcon}>📷</Text>
          <Text style={styles.importTitle}>{photoBusy ? '处理中…' : '拍照'}</Text>
          <Text style={styles.importHint}>拍课件 / 题目</Text>
        </Pressable>
        <Pressable style={styles.importBtn} onPress={() => importFromImage(false)} disabled={photoBusy}>
          <Text style={styles.importIcon}>🖼️</Text>
          <Text style={styles.importTitle}>相册</Text>
          <Text style={styles.importHint}>选已存的截图</Text>
        </Pressable>
        <Pressable style={styles.importBtn} onPress={importFromFile} disabled={photoBusy}>
          <Text style={styles.importIcon}>📄</Text>
          <Text style={styles.importTitle}>文件</Text>
          <Text style={styles.importHint}>PDF · Word · PPT</Text>
        </Pressable>
      </View>

      <View style={{ marginBottom: spacing.md }}>
        <Text style={styles.label}>材料原文（导入后可以直接改）</Text>
        <Field
          label=""
          value={text}
          onChangeText={setText}
          placeholder="点上面三个按钮之一：拍照、选相册截图，或直接选 PDF / Word / PPT；识别出的文字会出现在这里，不想导入就直接贴"
          multiline
          style={styles.textArea}
        />
        <Text style={styles.counter}>
          {text.trim().length} 字{tooShort ? '（还差一点）' : ''}
        </Text>
      </View>

      <Field label="标题（可不填，默认取第一行）" value={title} onChangeText={setTitle} placeholder="例如：React Hooks 基础" />
      <Field label="科目（用于归档）" value={subject} onChangeText={setSubject} placeholder="例如：CS385 移动应用开发" />

      <Button label={busy ? '正在归纳…' : '生成提纲'} onPress={generate} loading={busy} />
      <ErrorText message={error} />

      {outline ? (
        <View style={{ marginTop: spacing.xl }}>
          <Text style={styles.outlineTitle}>{outline.title}</Text>
          {outline.provider === 'fallback' ? (
            <Text style={styles.hint}>当前没配模型，这里是按句子顺序抽的要点；配好 key 后会归纳成真正的结构。</Text>
          ) : null}

          <Button
            label={saving ? '正在保存…' : '存进我的库'}
            onPress={save}
            loading={saving}
            style={{ marginBottom: spacing.md }}
          />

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
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { paddingVertical: spacing.sm, marginBottom: spacing.xs },
  backText: { fontSize: fontSize.caption, color: colors.textMuted },
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  label: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.xs },
  importRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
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
  textArea: { height: 180, textAlignVertical: 'top', paddingTop: spacing.md },
  counter: { fontSize: 11, color: colors.textMuted, textAlign: 'right' },
  outlineTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  hint: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 18 },
  heading: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  pointRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  pointText: { flex: 1, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 21 },
});
