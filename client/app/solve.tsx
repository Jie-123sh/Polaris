import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, ErrorText, PageTitle, Screen } from '../components/ui';
import { NotesResult, QuestionResult, type SolveResult } from '../components/SolveResultView';
import { api } from '../lib/api';
import { colors, fontSize, radius, spacing } from '../theme';

type SolveMode = 'auto' | 'question' | 'notes';

interface Picked {
  uri: string;
  file: File | null;
  mime: string;
}

const MODE_OPTIONS: { value: SolveMode; label: string }[] = [
  { value: 'auto', label: '自动判断' },
  { value: 'question', label: '按题目讲解' },
  { value: 'notes', label: '按笔记拆卡' },
];

export default function SolveScreen() {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [mode, setMode] = useState<SolveMode>('auto');
  const [result, setResult] = useState<SolveResult | null>(null);
  const [question, setQuestion] = useState('');
  const [version, setVersion] = useState(0);
  const [candidates, setCandidates] = useState<{ label: string; text: string }[]>([]);
  const [activeCandidate, setActiveCandidate] = useState('');
  const [showImageEditor, setShowImageEditor] = useState(true);
  const [busy, setBusy] = useState(false);
  const [textBusy, setTextBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState('');
  const [manualKind, setManualKind] = useState<'question' | 'notes'>('question');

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
        ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.85 });

      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setPicked({
        uri: asset.uri,
        file: (asset as { file?: File | null }).file ?? null,
        mime: asset.mimeType ?? 'image/jpeg',
      });
      setResult(null);
      setQuestion('');
      setCandidates([]);
      setActiveCandidate('');
      setShowImageEditor(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '打开相机或相册失败');
    }
  };

  const solveImage = async () => {
    if (!picked || busy) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (picked.file) {
        form.append('file', picked.file);
      } else {
        form.append('file', { uri: picked.uri, name: 'photo.jpg', type: picked.mime } as unknown as Blob);
      }
      form.append('mode', mode);

      const res = await api.upload<SolveResult>('/solve', form);
      applyResult(res);
      setShowImageEditor(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : '识别失败');
    } finally {
      setBusy(false);
    }
  };

  const applyResult = (res: SolveResult) => {
    setResult(res);
    setQuestion(res.question);
    setVersion((v) => v + 1);
    if (res.contentType === 'multi_question' && res.candidates.length > 1) {
      setCandidates(res.candidates);
      setActiveCandidate(res.candidates[0]?.label ?? '');
    } else {
      setCandidates([]);
      setActiveCandidate('');
    }
  };

  const solveText = async (text: string, overrideMode?: SolveMode): Promise<void> => {
    if (text.trim().length < 4 || textBusy) return;
    setTextBusy(true);
    setError(null);
    try {
      const chosenMode: SolveMode = overrideMode ?? (mode === 'auto' ? 'question' : mode);
      const res = await api.post<SolveResult>('/solve/text', { text: text.trim(), mode: chosenMode });
      setResult(res);
      setQuestion(res.contentType === 'notes' ? res.question : text.trim());
      setVersion((v) => v + 1);
      setShowImageEditor(false);
      setManualOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : '讲解失败');
    } finally {
      setTextBusy(false);
    }
  };

  const pickCandidate = async (item: { label: string; text: string }) => {
    if (item.label === activeCandidate && textBusy) return;
    setActiveCandidate(item.label);
    await solveText(item.text, 'question');
  };

  return (
    <Screen>
      <PageTitle title="拍照学习" subtitle="拍题目给提示和分步讲解，拍笔记拆成考点与自测卡" />

      <View style={styles.pickRow}>
        <Button label="拍照" onPress={() => void pick(true)} style={{ flex: 1 }} />
        <Button label="从相册选" onPress={() => void pick(false)} variant="ghost" style={{ flex: 1 }} />
      </View>

      <ErrorText message={error} />

      {picked ? (
        <View style={styles.captureBox}>
          {showImageEditor || !result ? (
            <>
              <Image source={{ uri: picked.uri }} style={styles.preview} resizeMode="contain" />
              {result ? (
                <Pressable onPress={() => setShowImageEditor(false)} style={{ marginTop: spacing.xs, alignSelf: 'flex-end' }}>
                  <Text style={styles.linkText}>收起原图预览</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <Pressable onPress={() => setShowImageEditor(true)} style={styles.thumbBar}>
              <Image source={{ uri: picked.uri }} style={styles.thumb} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.thumbTitle}>原图已收起</Text>
                <Text style={styles.mutedSmall}>点击可放大核对或调整模式</Text>
              </View>
              <Text style={styles.linkText}>查看原图 ›</Text>
            </Pressable>
          )}

          <View style={styles.modeRow}>
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setMode(opt.value)}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                >
                  <Text style={[styles.modeText, active && styles.modeTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {result ? (
            <Button
              label={busy ? '正在按新模式识别…' : '按当前模式重新识别原图'}
              onPress={() => void solveImage()}
              loading={busy}
              variant="ghost"
              style={{ marginTop: spacing.sm }}
            />
          ) : (
            <Button
              label={busy ? '识别并生成讲解…' : mode === 'notes' ? '识别并拆成自测卡' : '识别并讲解'}
              onPress={() => void solveImage()}
              loading={busy}
              style={{ marginTop: spacing.md }}
            />
          )}
          {busy ? <Text style={styles.loadingHint}>正在调用模型读图并生成讲解，图片较大时约需 10–40 秒…</Text> : null}
        </View>
      ) : !result ? (
        <Text style={styles.hint}>单题尽量拍完整（含题干和选项）；一页多题或笔记也可以直接拍，识别后会帮你选。</Text>
      ) : null}

      <View style={styles.manualWrap}>
        <Pressable onPress={() => setManualOpen((v) => !v)} hitSlop={8}>
          <Text style={styles.linkText}>{manualOpen ? '收起文字输入' : '识别不准？直接输入或粘贴文字来讲解 ›'}</Text>
        </Pressable>
        {manualOpen ? (
          <View style={{ marginTop: spacing.sm, gap: spacing.sm, width: '100%' }}>
            <View style={styles.manualKindRow}>
              {(
                [
                  ['question', '题目讲解'],
                  ['notes', '笔记拆成自测卡'],
                ] as const
              ).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => setManualKind(value)}
                  style={[styles.manualKindChip, manualKind === value && styles.manualKindChipActive]}
                >
                  <Text style={[styles.modeText, manualKind === value && styles.modeTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={manualText}
              onChangeText={setManualText}
              multiline
              textAlignVertical="top"
              placeholder={manualKind === 'notes' ? '粘贴课堂笔记、公式清单等文字（至少 50 字可再转图解提纲）' : '把题目文字粘贴到这里（至少 4 个字）'}
              placeholderTextColor={colors.textMuted}
              style={styles.manualInput}
            />
            <Button
              label={manualKind === 'notes' ? '整理重点并拆成自测卡' : '生成提示、分步和答案'}
              onPress={() => void solveText(manualText, manualKind)}
              loading={textBusy}
              disabled={manualText.trim().length < 4}
            />
          </View>
        ) : null}
      </View>

      {result && candidates.length > 1 && result.contentType !== 'notes' ? (
        <View style={styles.candidateBox}>
          <Text style={styles.candidateTitle}>这张图里有多道题，点题号切换：</Text>
          <View style={styles.candidateChips}>
            {candidates.map((item) => {
              const active = item.label === activeCandidate;
              return (
                <Pressable
                  key={item.label}
                  onPress={() => void pickCandidate(item)}
                  disabled={textBusy}
                  style={[styles.candidateChip, active && styles.candidateChipActive, textBusy && { opacity: 0.6 }]}
                >
                  <Text style={[styles.candidateText, active && styles.candidateTextActive]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {textBusy ? <Text style={styles.mutedSmall}>正在讲解选中的题目…</Text> : null}
        </View>
      ) : null}

      {result ? (
        <View style={styles.resultArea}>
          {result.contentType === 'notes' ? (
            <NotesResult key={version} result={result} />
          ) : (
            <QuestionResult
              key={version}
              result={result}
              question={question}
              onQuestionChange={setQuestion}
              onSolveText={(text) => solveText(text, 'question')}
              textBusy={textBusy}
            />
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pickRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  captureBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
  },
  thumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
  },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.border },
  thumbTitle: { fontSize: fontSize.caption, color: colors.text, fontWeight: '700' },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  modeChip: {
    flex: 1,
    minWidth: 92,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  modeText: { fontSize: fontSize.caption, color: colors.textMuted },
  modeTextActive: { color: colors.primary, fontWeight: '700' },
  loadingHint: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center' },
  hint: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  manualWrap: { marginTop: spacing.md, alignItems: 'center' },
  manualKindRow: { flexDirection: 'row', gap: spacing.sm, width: '100%' },
  manualKindChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  manualKindChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  manualInput: {
    minHeight: 100,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    lineHeight: 22,
  },
  linkText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
  mutedSmall: { fontSize: fontSize.caption, color: colors.textMuted },
  candidateBox: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  candidateTitle: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '700', marginBottom: spacing.sm },
  candidateChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xs },
  candidateChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  candidateChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  candidateText: { fontSize: fontSize.caption, color: colors.text },
  candidateTextActive: { color: '#FFFFFF', fontWeight: '700' },
  resultArea: { marginTop: spacing.lg },
});
