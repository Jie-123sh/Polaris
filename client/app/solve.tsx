import { t } from "../lib/i18n";import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, ErrorText, PageTitle, Screen } from '../components/ui';
import { ImageCropper } from '../components/ImageCropper';
import { NotesResult, QuestionResult, type SolveResult } from '../components/SolveResultView';
import { api } from '../lib/api';
import { colors, fontSize, radius, spacing } from '../theme';

type SolveMode = 'auto' | 'question' | 'notes';

interface Picked {
  uri: string;
  file: File | null;
  mime: string;
  originalUri: string;
  originalFile: File | null;
  originalMime: string;
  cropped: boolean;
  cropInfo?: string;
}

const MODE_OPTIONS: {value: SolveMode;label: string;}[] = [
{ value: 'auto', get label() { return t("自动判断"); } },
{ value: 'question', get label() { return t("按题目讲解"); } },
{ value: 'notes', get label() { return t("按笔记拆卡"); } }];


export default function SolveScreen() {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [mode, setMode] = useState<SolveMode>('auto');
  const [result, setResult] = useState<SolveResult | null>(null);
  const [question, setQuestion] = useState('');
  const [version, setVersion] = useState(0);
  const [candidates, setCandidates] = useState<{label: string;text: string;}[]>([]);
  const [activeCandidate, setActiveCandidate] = useState('');
  const [showImageEditor, setShowImageEditor] = useState(true);
  const [cropOpen, setCropOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [textBusy, setTextBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState('');
  const [manualKind, setManualKind] = useState<'question' | 'notes'>('question');

  // Web 端支持直接 Ctrl+V 粘贴截图，进同一个四角裁剪框
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (!file) continue;
          e.preventDefault();
          const uri = URL.createObjectURL(file);
          setPicked({
            uri,
            file,
            mime: file.type || 'image/png',
            originalUri: uri,
            originalFile: file,
            originalMime: file.type || 'image/png',
            cropped: false
          });
          setResult(null);
          setQuestion('');
          setCandidates([]);
          setActiveCandidate('');
          setShowImageEditor(true);
          setCropOpen(true);
          setError(null);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const pick = async (fromCamera: boolean) => {
    setError(null);
    try {
      if (fromCamera && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(t("没有相机权限。可以改成从相册选一张已经拍好的照片。"));
          return;
        }
      }

      const res = fromCamera ?
      await ImagePicker.launchCameraAsync({ quality: 0.85 }) :
      await ImagePicker.launchImageLibraryAsync({ quality: 0.85 });

      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const file = (asset as {file?: File | null;}).file ?? null;
      const mime = asset.mimeType ?? 'image/jpeg';
      setPicked({
        uri: asset.uri,
        file,
        mime,
        originalUri: asset.uri,
        originalFile: file,
        originalMime: mime,
        cropped: false
      });
      setResult(null);
      setQuestion('');
      setCandidates([]);
      setActiveCandidate('');
      setShowImageEditor(true);
      setCropOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("打开相机或相册失败"));
    }
  };

  const solveImage = async (override?: Picked) => {
    const target = override ?? picked;
    if (!target || busy) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      if (target.file && !target.cropped) {
        form.append('file', target.file);
      } else if (Platform.OS === 'web') {
        // 裁剪后（或 Web 无原始 File）从 URI 取真实二进制 Blob，不能传 { uri } 对象
        const resp = await fetch(target.uri);
        if (!resp.ok) throw new Error(t("读取裁剪后的图片失败"));
        const blob = await resp.blob();
        form.append('file', blob, 'photo.jpg');
      } else {
        form.append('file', { uri: target.uri, name: 'photo.jpg', type: target.mime } as unknown as Blob);
      }
      form.append('mode', mode);

      const res = await api.upload<SolveResult>('/solve', form);
      applyResult(res);
      setShowImageEditor(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("识别失败"));
    } finally {
      setBusy(false);
    }
  };

  const onCropSolve = async (cropped: {uri: string;width: number;height: number;}) => {
    if (!picked) return;
    const next: Picked = {
      uri: cropped.uri,
      file: null,
      mime: 'image/jpeg',
      originalUri: picked.originalUri,
      originalFile: picked.originalFile,
      originalMime: picked.originalMime,
      cropped: true,
      cropInfo: `${cropped.width} × ${cropped.height} px`
    };
    setPicked(next);
    await solveImage(next);
  };

  const onFullSolve = async () => {
    if (!picked) return;
    const next: Picked = {
      uri: picked.originalUri,
      file: picked.originalFile,
      mime: picked.originalMime,
      originalUri: picked.originalUri,
      originalFile: picked.originalFile,
      originalMime: picked.originalMime,
      cropped: false
    };
    setPicked(next);
    await solveImage(next);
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
      setError(e instanceof Error ? e.message : t("讲解失败"));
    } finally {
      setTextBusy(false);
    }
  };

  const pickCandidate = async (item: {label: string;text: string;}) => {
    if (item.label === activeCandidate && textBusy) return;
    setActiveCandidate(item.label);
    await solveText(item.text, 'question');
  };

  return (
    <Screen>
      <PageTitle
        subtitle={Platform.OS === 'web' ? t("拍题目给提示和分步讲解，拍笔记拆成考点与自测卡（也可 Ctrl+V 粘贴截图）") : t("拍题目给提示和分步讲解，拍笔记拆成考点与自测卡")}
      />

      <View style={styles.pickRow}>
        <Button label={t("拍照")} icon="camera-outline" onPress={() => void pick(true)} style={{ flex: 1 }} />
        <Button label={t("从相册选")} onPress={() => void pick(false)} variant="soft" icon="images-outline" style={{ flex: 1 }} />
      </View>

      <ErrorText message={error} />

      {picked ?
      <View style={styles.captureBox}>
          <View style={[styles.modeRow, { marginTop: 0, marginBottom: spacing.md }]}>
            {MODE_OPTIONS.map((opt) =>
          <Chip
            key={opt.value}
            label={opt.label}
            active={mode === opt.value}
            onPress={() => setMode(opt.value)}
            style={{ flex: 1, justifyContent: 'center', height: 34 }}
          />
          )}
          </View>

          {showImageEditor || !result ?
        cropOpen ?
        <>
                <ImageCropper
            uri={picked.originalUri}
            busy={busy}
            onCropSolve={(c) => void onCropSolve(c)}
            onFullSolve={() => void onFullSolve()}
            onError={setError}
          />
                {result ?
          <Pressable
            onPress={() => setShowImageEditor(false)}
            style={{ marginTop: spacing.xs, alignSelf: 'center' }}
            hitSlop={8}
          >
                    <Text style={styles.linkText}>{t("收起图片编辑")}</Text>
                  </Pressable> :
          null}
              </> :

        <>
                <Image source={{ uri: picked.uri }} style={styles.preview} resizeMode="contain" />
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                  <Button label={t("重新框选区域")} variant="soft" size="sm" onPress={() => setCropOpen(true)} style={{ flex: 1 }} />
                  <Button label={t("识别当前图片")} size="sm" onPress={() => void solveImage()} loading={busy} style={{ flex: 1 }} />
                </View>
                {result ?
          <Pressable onPress={() => setShowImageEditor(false)} style={{ marginTop: spacing.sm, alignSelf: 'center' }}>
                    <Text style={styles.linkText}>{t("收起原图预览")}</Text>
                  </Pressable> :
          null}
              </> :


        <>
              <Pressable
            onPress={() => {
              setShowImageEditor(true);
              setCropOpen(true);
            }}
            style={styles.thumbBar}
          >
                <Image source={{ uri: picked.uri }} style={styles.thumb} resizeMode="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.thumbTitle}>{picked.cropped ? t("已按框选区域识别") : t("已按整张原图识别")}</Text>
                  <Text style={styles.mutedSmall}>{t("{0}点击可重新框选或调整模式", { 0:
                  picked.cropInfo ? `${picked.cropInfo} · ` : '' })}
              </Text>
                </View>
                <Text style={styles.linkText}>{t("调整 ›")}</Text>
              </Pressable>
              <Button
            label={busy ? t("正在按新模式识别…") : t("按当前模式重新识别当前图")}
            onPress={() => void solveImage()}
            loading={busy}
            variant="soft"
            size="sm"
            style={{ marginTop: spacing.sm }}
          />
            </>
        }
          {busy ? <Text style={styles.loadingHint}>{t("正在调用模型读图并生成讲解，图片较大时约需 10–40 秒…")}</Text> : null}
        </View> :
      !result ?
      <Text style={styles.hint}>{t("拍照或选图后会先出现四角框选：多题同框时框住其中一道题最准；整页笔记可直接全框识别。")}</Text> :
      null}

      <View style={styles.manualWrap}>
        <Pressable onPress={() => setManualOpen((v) => !v)} hitSlop={8}>
          <Text style={styles.linkText}>{manualOpen ? t("收起文字输入") : t("识别不准？直接输入或粘贴文字来讲解 ›")}</Text>
        </Pressable>
        {manualOpen ?
        <View style={{ marginTop: spacing.sm, gap: spacing.sm, width: '100%' }}>
            <View style={styles.manualKindRow}>
              {(
            [
            ['question', t("题目讲解")],
            ['notes', t("笔记拆成自测卡")]] as
            const).
            map(([value, label]) =>
            <Chip
              key={value}
              label={label}
              active={manualKind === value}
              onPress={() => setManualKind(value)}
              style={{ flex: 1, justifyContent: 'center', height: 34 }}
            />
            )}
            </View>
            <TextInput
            value={manualText}
            onChangeText={setManualText}
            multiline
            textAlignVertical="top"
            placeholder={manualKind === 'notes' ? t("粘贴课堂笔记、公式清单等文字（至少 50 字可再转图解提纲）") : t("把题目文字粘贴到这里（至少 4 个字）")}
            placeholderTextColor={colors.textMuted}
            style={styles.manualInput}
          />
            <Button
            label={manualKind === 'notes' ? t("整理重点并拆成自测卡") : t("生成提示、分步和答案")}
            onPress={() => void solveText(manualText, manualKind)}
            loading={textBusy}
            disabled={manualText.trim().length < 4}
          />
          </View> :
        null}
      </View>

      {result && candidates.length > 1 && result.contentType !== 'notes' ?
      <View style={styles.candidateBox}>
          <Text style={styles.candidateTitle}>{t("这张图里有多道题，点题号切换：")}</Text>
          <View style={styles.candidateChips}>
            {candidates.map((item) => {
            const active = item.label === activeCandidate;
            return (
              <Chip
                key={item.label}
                label={item.label}
                active={active}
                disabled={textBusy}
                onPress={() => void pickCandidate(item)}
              />);

          })}
          </View>
          {textBusy ? <Text style={styles.mutedSmall}>{t("正在讲解选中的题目…")}</Text> : null}
        </View> :
      null}

      {result ?
      <View style={styles.resultArea}>
          {result.contentType === 'notes' ?
        <NotesResult key={version} result={result} /> :

        <QuestionResult
          key={version}
          result={result}
          question={question}
          onQuestionChange={setQuestion}
          onSolveText={(text) => solveText(text, 'question')}
          textBusy={textBusy}
        />
        }
        </View> :
      null}
    </Screen>);

}

const styles = StyleSheet.create({
  pickRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  captureBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md
  },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: radius.sm,
    backgroundColor: colors.bg
  },
  thumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.bg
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
    backgroundColor: colors.surface
  },
  modeChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  modeText: { fontSize: fontSize.caption, color: colors.textMuted },
  modeTextActive: { color: colors.primaryDeep, fontWeight: '700' },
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
    backgroundColor: colors.surface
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
    lineHeight: 22
  },
  linkText: { fontSize: fontSize.caption, color: colors.primaryDeep, fontWeight: '600' },
  mutedSmall: { fontSize: fontSize.caption, color: colors.textMuted },
  candidateBox: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft
  },
  candidateTitle: { fontSize: fontSize.caption, color: colors.primaryDeep, fontWeight: '700', marginBottom: spacing.sm },
  candidateChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xs },
  candidateChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  candidateChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  candidateText: { fontSize: fontSize.caption, color: colors.text },
  candidateTextActive: { color: '#FFFFFF', fontWeight: '700' },
  resultArea: { marginTop: spacing.lg }
});