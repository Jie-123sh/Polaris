import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, CardBox, ErrorText, PageTitle, Screen } from '../components/ui';
import { api } from '../lib/api';
import { colors, fontSize, radius, spacing } from '../theme';

interface SolveResult {
  question: string;
  steps: string[];
  answer: string;
  knowledge: string[];
  provider: 'vision' | 'ocr';
  degraded: boolean;
  durationMs: number;
}

interface Picked {
  uri: string;
  file: File | null;
  mime: string;
}

export default function SolveScreen() {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [result, setResult] = useState<SolveResult | null>(null);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (fromCamera: boolean) => {
    setError(null);
    try {
      if (fromCamera && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError('没有相机权限。可以改成从相册选一张已经拍好的照片。');
          return;
        }
      }

      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });

      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setPicked({
        uri: asset.uri,
        file: (asset as { file?: File | null }).file ?? null,
        mime: asset.mimeType ?? 'image/jpeg',
      });
      setResult(null);
      setQuestion('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '打开相机或相册失败');
    }
  };

  const solve = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (picked.file) {
        form.append('file', picked.file);
      } else {
        // 原生端没有 File 对象，用 RN 约定的 { uri, name, type } 结构
        form.append('file', { uri: picked.uri, name: 'photo.jpg', type: picked.mime } as unknown as Blob);
      }

      const res = await api.upload<SolveResult>('/solve', form);
      setResult(res);
      setQuestion(res.question);
    } catch (e) {
      setError(e instanceof Error ? e.message : '识别失败');
    } finally {
      setBusy(false);
    }
  };

  const saveAsDeck = async () => {
    const text = [
      question.trim(),
      result?.steps.length ? `讲解：${result.steps.join(' ')}` : '',
      result?.answer ? `答案：${result.answer}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (text.length < 50) {
      setError('内容太短，出不了题。补几句话或换一张更完整的题图。');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await api.post<{ deck: { id: string } }>('/decks', {
        title: (question.trim() || '拍照题目').slice(0, 20),
        sourceText: text,
        count: 5,
      });
      router.push(`/deck/${res.deck.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成卡组失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <PageTitle title="拍一道题" subtitle="识别题干 → 分步讲解 → 顺手存成一张卡" />

      <ErrorText message={error} />

      <View style={styles.pickRow}>
        <Button label="拍照" onPress={() => pick(true)} style={{ flex: 1 }} />
        <Button label="从相册选" onPress={() => pick(false)} variant="ghost" style={{ flex: 1 }} />
      </View>

      {picked ? (
        <>
          <Image source={{ uri: picked.uri }} style={styles.preview} resizeMode="contain" />
          <Button
            label={busy ? '识别中…' : '识别并讲解'}
            onPress={solve}
            loading={busy}
            style={{ marginTop: spacing.md }}
          />
        </>
      ) : (
        <Text style={styles.hint}>一张图只放一道题，画面平、光线足，识别率最高</Text>
      )}

      {result ? (
        <View style={{ marginTop: spacing.xl }}>
          {result.degraded ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                现在走的是本地 OCR，只认出题干，没有讲解。在 server/.env 里配上能读图的模型（AI_VISION_MODEL）后，这里会给出分步思路和答案。
              </Text>
            </View>
          ) : null}

          <Text style={styles.label}>题干（可直接改）</Text>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            multiline
            textAlignVertical="top"
            style={styles.textarea}
            placeholder="识别出的题目"
            placeholderTextColor={colors.textMuted}
          />

          {result.steps.length > 0 ? (
            <>
              <Text style={styles.label}>分步讲解</Text>
              {result.steps.map((step, index) => (
                <CardBox key={index}>
                  <Text style={styles.stepIndex}>第 {index + 1} 步</Text>
                  <Text style={styles.stepText}>{step}</Text>
                </CardBox>
              ))}
            </>
          ) : null}

          {result.answer ? (
            <View style={styles.answerBox}>
              <Text style={styles.answerLabel}>答案</Text>
              <Text style={styles.answerText}>{result.answer}</Text>
            </View>
          ) : null}

          {result.knowledge.length > 0 ? (
            <View style={styles.chipRow}>
              {result.knowledge.map((item) => (
                <View key={item} style={styles.chip}>
                  <Text style={styles.chipText}>{item}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Button
            label={saving ? '正在生成…' : '存成一张卡'}
            onPress={saveAsDeck}
            loading={saving}
            variant="ghost"
            style={{ marginTop: spacing.lg }}
          />
          <Text style={styles.hint}>把题干和讲解当材料，生成 5 道自测题，几天后回来复习</Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pickRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm, marginTop: spacing.md },
  textarea: {
    minHeight: 110,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    lineHeight: 22,
  },
  stepIndex: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '700', marginBottom: spacing.xs },
  stepText: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  answerBox: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  answerLabel: { fontSize: fontSize.caption, color: colors.success, fontWeight: '700', marginBottom: spacing.xs },
  answerText: { fontSize: fontSize.title, color: colors.text, fontWeight: '600', lineHeight: 26 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  chipText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
  notice: {
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  noticeText: { fontSize: fontSize.caption, color: colors.warning, lineHeight: 18 },
  hint: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center' },
});
