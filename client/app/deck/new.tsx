import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, ErrorText, Field, PageTitle, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { CardType, Deck } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

const COUNT_OPTIONS = [5, 10, 15, 20];

export default function NewDeckScreen() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [count, setCount] = useState(10);
  const [types, setTypes] = useState<CardType[]>(['mc', 'blank']);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  // 拍一页讲义直接变成原文，省得手打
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
      const res = await api.upload<{ text: string }>('/outline/extract', form);
      setSourceText(res.text);
      if (!title.trim()) setTitle('图片材料');
    } catch (e) {
      setError(e instanceof Error ? e.message : '识别失败');
    } finally {
      setPhotoBusy(false);
    }
  };

  // PDF / Word / PPT 由后端本地抽文，跟拍照走同一个接口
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
      const res = await api.upload<{ text: string }>('/outline/extract', form);
      setSourceText(res.text);
      if (!title.trim()) setTitle(name.replace(/\.[^.]+$/, ''));
      if (res.text.length > 20000) {
        setError(`已导入 ${res.text.length} 字，超过 20000 字上限，出题前请删掉用不上的部分`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败');
    } finally {
      setPhotoBusy(false);
    }
  };

  const toggleType = (type: CardType) => {
    setTypes((prev) => {
      const next = prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type];
      return next.length === 0 ? prev : next; // 至少保留一种题型
    });
  };

  const submit = async () => {
    if (!title.trim()) {
      setError('先给卡组起个名字');
      return;
    }
    if (sourceText.trim().length < 50) {
      setError('文本至少 50 个字符，否则出不了题');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ deck: Deck; meta: { provider: string } }>('/decks', {
        title: title.trim(),
        sourceText: sourceText.trim(),
        count,
        types,
      });
      router.replace(`/deck/${res.deck.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageTitle title="粘贴一段笔记" subtitle="课件、讲义、书摘都行。生成后可以逐题修改或删掉重出。" />

      <ErrorText message={error} />

      <Field label="卡组名称" value={title} onChangeText={setTitle} placeholder="例如：CS385 Lecture 3 网络与协议" maxLength={60} />

      <View style={{ marginBottom: spacing.md }}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>原文</Text>
          <Text style={styles.counter}>{sourceText.length} / 20000</Text>
        </View>
        <TextInput
          value={sourceText}
          onChangeText={setSourceText}
          placeholder="把笔记粘到这里……"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          style={styles.textarea}
        />
      </View>

      <View style={styles.photoRow}>
        <Pressable style={styles.smallBtn} onPress={() => importFromImage(true)} disabled={photoBusy}>
          <Text style={styles.smallBtnText}>{photoBusy ? '识别中…' : '拍照导入'}</Text>
        </Pressable>
        <Pressable style={styles.smallBtn} onPress={() => importFromImage(false)} disabled={photoBusy}>
          <Text style={styles.smallBtnText}>从相册导入</Text>
        </Pressable>
        <Pressable style={styles.smallBtn} onPress={importFromFile} disabled={photoBusy}>
          <Text style={styles.smallBtnText}>选 PDF / Word</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>题目数量</Text>
      <View style={styles.chips}>
        {COUNT_OPTIONS.map((option) => (
          <Chip key={option} label={`${option} 题`} active={count === option} onPress={() => setCount(option)} />
        ))}
      </View>

      <Text style={styles.label}>题型</Text>
      <View style={styles.chips}>
        <Chip label="选择题" active={types.includes('mc')} onPress={() => toggleType('mc')} />
        <Chip label="填空题" active={types.includes('blank')} onPress={() => toggleType('blank')} />
      </View>

      <Button
        label={busy ? '正在出题…' : `生成 ${count} 道题`}
        onPress={submit}
        loading={busy}
        style={{ marginTop: spacing.lg }}
      />
      {busy ? <Text style={styles.hint}>大模型出题通常需要 10–20 秒，别退出页面</Text> : null}
    </Screen>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  label: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  counter: { fontSize: fontSize.caption, color: colors.textMuted },
  textarea: {
    minHeight: 180,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    lineHeight: 22,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  photoRow: { flexDirection: 'row', gap: spacing.sm, marginTop: -spacing.xs, marginBottom: spacing.md },
  smallBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  smallBtnText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  chip: {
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
  hint: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center' },
});
