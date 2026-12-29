import { t } from "../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, CardBox, ErrorText, Segment } from './ui';
import MarkdownBlocks from './MarkdownBlocks';
import { api } from '../lib/api';
import { colors, fontSize, radius, spacing } from '../theme';

export interface DraftCardInput {
  type: 'mc' | 'blank';
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface SolveResult {
  contentType: 'question' | 'multi_question' | 'notes';
  question: string;
  hints: string[];
  steps: {title: string;detail: string;}[];
  answer: string;
  knowledge: string[];
  rawText: string;
  summary?: {title: string;points: string[];};
  suggestedCards: DraftCardInput[];
  candidates: {label: string;text: string;}[];
  provider: 'vision' | 'ocr' | 'text';
  degraded: boolean;
  ocrFallback?: boolean;
  durationMs: number;
}

interface DeckItem {
  id: string;
  title: string;
  cardCount: number;
}

/** 把预览勾选好的卡存进已有卡组或新建卡组，全程页内反馈（Web 上 Alert.alert 无效） */
function SaveCardsPanel({
  cards,
  defaultTitle,
  onClose




}: {cards: DraftCardInput[];defaultTitle: string;onClose: () => void;}) {
  const router = useRouter();
  const [decks, setDecks] = useState<DeckItem[]>([]);
  const [loadingDecks, setLoadingDecks] = useState(true);
  const [decksError, setDecksError] = useState<string | null>(null);
  const [target, setTarget] = useState<string>('new');
  const touchedRef = useRef(false);
  const [newTitle, setNewTitle] = useState(defaultTitle.replace(/\s+/g, ' ').trim().slice(0, 30) || t("拍照自测"));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{id: string;title: string;} | null>(null);

  const loadDecks = async () => {
    setLoadingDecks(true);
    setDecksError(null);
    try {
      const res = await api.get<{decks: DeckItem[];}>('/decks');
      setDecks(res.decks);
      if (res.decks.length > 0 && !touchedRef.current) {
        setTarget(res.decks[0].id);
      }
    } catch (e) {
      setDecksError(e instanceof Error ? e.message : t("卡组读取失败"));
    } finally {
      setLoadingDecks(false);
    }
  };

  useEffect(() => {
    void loadDecks();
  }, []);

  const save = async () => {
    const valid = cards.filter((c) => c.prompt.trim() && c.answer.trim());
    if (valid.length === 0) {
      setError(t("请至少保留一张题干和答案都不为空的卡"));
      return;
    }
    if (valid.some((c) => c.prompt.trim().length < 4)) {
      setError(t("有题干过短（少于 4 个字），点卡片右上角「编辑」补全后再存"));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = valid.map((c) => ({
        type: c.type,
        prompt: c.prompt.trim(),
        options: c.type === 'mc' ? c.options.map((o) => o.trim()).filter(Boolean) : [],
        answer: c.answer.trim(),
        explanation: c.explanation ?? ''
      }));

      if (target === 'new') {
        const title = newTitle.trim() || defaultTitle.trim().slice(0, 20) || t("拍照自测");
        const res = await api.post<{deck: {id: string;title: string;};}>('/decks', {
          title: title.slice(0, 60),
          cards: payload
        });
        setSaved({ id: res.deck.id, title: title.slice(0, 60) });
      } else {
        const res = await api.post<{deck: {id: string;title: string;};}>(`/decks/${target}/cards`, {
          cards: payload
        });
        setSaved({ id: res.deck.id, title: res.deck.title });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("保存失败"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <CardBox style={styles.panelHighlight}>
      <View style={styles.rowBetween}>
        <Text style={styles.panelTitle}>{t("存入卡组（本次 {0} 张）", { 0: cards.length })}</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.linkText}>{t("收起")}</Text>
        </Pressable>
      </View>

      {saved ?
      <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <View style={styles.successBanner}>
            <Text style={styles.successText}>{t("已把卡片存入「{0}」，会自动进入 SM-2 复习队列。", { 0: saved.title })}</Text>
          </View>
          <View style={styles.actionWrap}>
            <Button label={t("打开卡组看看")} onPress={() => router.push(`/deck/${saved.id}`)} style={styles.flexBtn} />
            <Button label={t("继续看结果")} onPress={onClose} variant="soft" style={styles.flexBtn} />
          </View>
        </View> :

      <View style={{ marginTop: spacing.md }}>
          {loadingDecks ? <Text style={styles.mutedText}>{t("正在读取你已有的卡组…")}</Text> : null}
          <ErrorText message={decksError} />
          {decksError ? <Button label={t("重新读取卡组")} onPress={() => void loadDecks()} variant="soft" /> : null}

          {!loadingDecks && !decksError ?
        <>
              <Text style={styles.smallLabel}>{t("选择存到哪里（默认选你最近的卡组，避免每次新建）：")}</Text>
              <View style={styles.chipWrap}>
                {decks.map((d) => {
              const active = target === d.id;
              return (
                <Pressable
                  key={d.id}
                  onPress={() => {
                    touchedRef.current = true;
                    setTarget(d.id);
                  }}
                  style={[styles.selectChip, active && styles.selectChipActive]}
                >
                      <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                        {d.title}（{d.cardCount}）
                      </Text>
                    </Pressable>);

            })}
                <Pressable
              onPress={() => {
                touchedRef.current = true;
                setTarget('new');
              }}
              style={[styles.selectChip, target === 'new' && styles.selectChipActive]}
            >
                  <Text style={[styles.selectChipText, target === 'new' && styles.selectChipTextActive]}>{t("＋ 新建卡组")}</Text>
                </Pressable>
              </View>

              {target === 'new' ?
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            maxLength={60}
            placeholder={t("新卡组名称")}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          /> :
          null}
            </> :
        null}

          <ErrorText message={error} />
          <Button label={t("确认保存（{0} 张）", { 0: cards.length })} onPress={() => void save()} loading={saving} style={{ marginTop: spacing.md }} />
        </View>
      }
    </CardBox>);

}

/** 候选自测卡列表：圆圈勾选、点卡片展开答案、右上角编辑 */
function CardChecklist({
  cards,
  selected,
  onSelectedChange,
  onCardChange,
  defaultReveal = false






}: {cards: DraftCardInput[];selected: boolean[];onSelectedChange: (next: boolean[]) => void;onCardChange: (index: number, card: DraftCardInput) => void;defaultReveal?: boolean;}) {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [editing, setEditing] = useState<number | null>(null);

  const toggleReveal = (i: number) => setRevealed((prev) => ({ ...prev, [i]: !(prev[i] ?? defaultReveal) }));

  return (
    <View style={{ gap: spacing.sm }}>
      {cards.map((card, index) => {
        const isSelected = selected[index] ?? true;
        const isOpen = revealed[index] ?? defaultReveal;
        const isEditing = editing === index;
        return (
          <CardBox key={index} style={!isSelected ? { opacity: 0.55 } : undefined}>
            <View style={styles.cardHeaderRow}>
              <Pressable
                onPress={() => onSelectedChange(selected.map((s, idx) => idx === index ? !s : s))}
                hitSlop={8}
                style={styles.checkbox}
              >
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={isSelected ? colors.primary : colors.textMuted}
                />
              </Pressable>

              <Pressable onPress={() => toggleReveal(index)} style={{ flex: 1 }}>
                <View style={styles.typeBadgeRow}>
                  <Text style={styles.typeBadge}>{card.type === 'mc' ? t("选择题") : t("填空题")}</Text>
                  <Text style={styles.mutedSmall}>{isOpen ? t("收起答案") : t("点这里看答案")}</Text>
                </View>
                <Text style={styles.cardPrompt}>{card.prompt}</Text>
              </Pressable>

              <Pressable onPress={() => setEditing(isEditing ? null : index)} hitSlop={8}>
                <Text style={styles.linkText}>{isEditing ? t("完成") : t("编辑")}</Text>
              </Pressable>
            </View>

            {isEditing ?
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                <Text style={styles.smallLabel}>{t("题干（填空用 ____ 标空）")}</Text>
                <TextInput
                value={card.prompt}
                onChangeText={(text) => onCardChange(index, { ...card, prompt: text })}
                multiline
                style={[styles.input, { minHeight: 64 }]}
              />
                <Text style={styles.smallLabel}>{t("答案（填空题尽量短，方便自动判分）")}</Text>
                <TextInput
                value={card.answer}
                onChangeText={(text) => onCardChange(index, { ...card, answer: text })}
                style={styles.input}
              />
                {card.type === 'mc' ?
              <>
                    <Text style={styles.smallLabel}>{t("选项（用英文逗号隔开）")}</Text>
                    <TextInput
                  value={card.options.join(', ')}
                  onChangeText={(text) =>
                  onCardChange(index, { ...card, options: text.split(',').map((s) => s.trim()).filter(Boolean) })
                  }
                  style={styles.input}
                />
                  </> :
              null}
              </View> :
            isOpen ?
            <View style={styles.answerSoftBox}>
                <Text style={styles.answerLabel}>{t("答案：{0}", { 0: card.answer })}</Text>
                {card.options.some((o) => o !== card.answer) ?
              <Text style={styles.mutedSmall}>{t("其他备选：{0}", { 0: card.options.filter((o) => o !== card.answer).join(' / ') })}</Text> :
              null}
                {card.explanation ? <Text style={styles.explainText}>{card.explanation}</Text> : null}
              </View> :
            null}
          </CardBox>);

      })}
    </View>);

}

export function QuestionResult({
  result,
  question,
  onQuestionChange,
  onSolveText,
  textBusy






}: {result: SolveResult;question: string;onQuestionChange: (value: string) => void;onSolveText: (text: string) => Promise<void>;textBusy: boolean;}) {
  const [editing, setEditing] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const [stepCount, setStepCount] = useState(0);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [myAnswer, setMyAnswer] = useState('');
  const [showMyAnswer, setShowMyAnswer] = useState(false);
  const [cards, setCards] = useState<DraftCardInput[]>(result.suggestedCards);
  const [selected, setSelected] = useState<boolean[]>(result.suggestedCards.map(() => true));
  const [saveOpen, setSaveOpen] = useState(false);

  const hasSolution = result.steps.length > 0 || Boolean(result.answer);
  const chosenCards = cards.filter((_, i) => selected[i]);

  return (
    <View style={{ gap: spacing.md }}>
      {result.degraded ?
      <View style={styles.warnBox}>
          <Text style={styles.warnText}>{t("当前只识别出文字，AI 讲解暂时不可用。确认题干无误后点下方「用文本模型讲解」，即可生成提示、步骤和答案。")}

        </Text>
          <Button label={t("用文本模型讲解")} onPress={() => void onSolveText(question)} loading={textBusy} style={{ marginTop: spacing.sm }} />
        </View> :
      result.ocrFallback ?
      <View style={styles.warnBox}>
          <Text style={styles.warnText}>{t("原图未能直接读取，文字由本地 OCR 识别后交给文本模型讲解，请核对一下题干里的数字和符号。")}</Text>
        </View> :
      null}

      <CardBox>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionLabel}>{t("题目")}</Text>
          <Pressable onPress={() => setEditing((v) => !v)} hitSlop={8} style={styles.rowInline}>
            <Ionicons name={editing ? 'checkmark-outline' : 'create-outline'} size={16} color={colors.primary} />
            <Text style={styles.linkText}>{editing ? t(" 改好了") : t(" 修改题干")}</Text>
          </Pressable>
        </View>

        {editing ?
        <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
            <TextInput
            value={question}
            onChangeText={onQuestionChange}
            multiline
            textAlignVertical="top"
            style={[styles.input, { minHeight: 110, fontSize: fontSize.body, lineHeight: 23 }]}
          />
            <Button
            label={t("按修改后的题干重新讲解")}
            onPress={() => void onSolveText(question)}
            loading={textBusy}
            variant="ghost"
          />
          </View> :

        <Text style={styles.questionText}>{question}</Text>
        }

        <Pressable onPress={() => setShowMyAnswer((v) => !v)} style={{ marginTop: spacing.sm }}>
          <Text style={styles.linkText}>{showMyAnswer ? t("收起我的作答") : t("先自己写个答案（可选）›")}</Text>
        </Pressable>
        {showMyAnswer ?
        <TextInput
          value={myAnswer}
          onChangeText={setMyAnswer}
          multiline
          placeholder={t("写下你的想法或结果，核对答案时对比")}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { minHeight: 54, marginTop: spacing.sm }]}
        /> :
        null}
      </CardBox>

      {hasSolution ?
      <View style={styles.actionWrap}>
          <Button
          label={hintCount >= result.hints.length ? t("提示已看完（{0}）", { 0: result.hints.length }) : t("给点提示{0}", { 0: hintCount > 0 ? `（${hintCount}/${result.hints.length}）` : '' })}
          onPress={() => setHintCount((n) => Math.min(result.hints.length, n + 1))}
          variant="ghost"
          disabled={result.hints.length === 0 || hintCount >= result.hints.length}
          style={styles.flexBtn}
        />
          <Button
          label={stepCount >= result.steps.length ? t("分步已展开（{0}）", { 0: result.steps.length }) : stepCount === 0 ? t("展开第 1 步") : t("下一步（{0}/{1}）", { 0: stepCount, 1: result.steps.length })}
          onPress={() => setStepCount((n) => Math.min(result.steps.length, n + 1))}
          variant="ghost"
          disabled={result.steps.length === 0 || stepCount >= result.steps.length}
          style={styles.flexBtn}
        />
          <Button
          label={answerOpen ? t("答案已显示") : t("核对答案")}
          onPress={() => setAnswerOpen(true)}
          style={styles.flexBtn}
        />
        </View> :
      null}

      {hintCount > 0 ?
      <View style={styles.hintBox}>
          {result.hints.slice(0, hintCount).map((hint, i) =>
        <View key={i} style={i > 0 ? { marginTop: spacing.sm } : undefined}>
              <Text style={styles.hintTitle}>{t("提示 {0}", { 0: i + 1 })}</Text>
              <Text style={styles.hintText}>{hint}</Text>
            </View>
        )}
        </View> :
      null}

      {stepCount > 0 ?
      <View style={{ gap: spacing.sm }}>
          {result.steps.slice(0, stepCount).map((step, i) =>
        <CardBox key={i} style={{ paddingVertical: spacing.md }}>
              <Text style={styles.stepTitle}>{t("第{0} 步 · {1}", { 0:
              i + 1, 1: step.title })}
          </Text>
              <Text style={styles.bodyText}>{step.detail}</Text>
            </CardBox>
        )}
          {stepCount < result.steps.length ?
        <Button
          label={t("继续看下一步（还剩 {0} 步）", { 0: result.steps.length - stepCount })}
          onPress={() => setStepCount((n) => n + 1)}
          variant="ghost"
        /> :
        null}
        </View> :
      null}

      {answerOpen ?
      <View style={styles.answerBox}>
          <Text style={styles.answerHeader}>{t("参考答案")}</Text>
          <Text style={styles.answerValue}>{result.answer || t("这道题暂时没有标准答案文本，请看上方步骤。")}</Text>
          {myAnswer.trim() ?
        <View style={styles.myAnswerCompare}>
              <Text style={styles.mutedSmall}>{t("你写的是：{0}", { 0: myAnswer.trim() })}</Text>
            </View> :
        null}
        </View> :
      null}

      {result.knowledge.length > 0 ?
      <View style={styles.chipWrap}>
          {result.knowledge.map((item) =>
        <View key={item} style={styles.kpChip}>
              <Text style={styles.kpChipText}>{item}</Text>
            </View>
        )}
        </View> :
      null}

      {cards.length > 0 ?
      <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>{t("顺手做成自测卡")}</Text>
            <Text style={styles.mutedSmall}>{t("已选 {0}/{1} 张", { 0: chosenCards.length, 1: cards.length })}</Text>
          </View>
          <Text style={styles.mutedSmall}>{t("已拆成短卡（适合自动判分）。点左边圆圈勾选，点卡片看答案，右上角可改。")}</Text>
          <CardChecklist cards={cards} selected={selected} onSelectedChange={setSelected} onCardChange={(i, c) => setCards(cards.map((old, idx) => idx === i ? c : old))} defaultReveal />
          {saveOpen ?
        <SaveCardsPanel
          cards={chosenCards}
          defaultTitle={t("{0}练习", { 0: (result.summary?.title || question).replace(/\s+/g, ' ').slice(0, 14) })}
          onClose={() => setSaveOpen(false)}
        /> :

        <Button
          label={chosenCards.length > 0 ? t("把选中的 {0} 张存进卡组", { 0: chosenCards.length }) : t("先勾选至少一张卡")}
          onPress={() => chosenCards.length > 0 && setSaveOpen(true)}
          disabled={chosenCards.length === 0}
        />
        }
        </View> :
      null}
    </View>);

}

export function NotesResult({ result }: {result: SolveResult;}) {
  const router = useRouter();
  const rawText = result.rawText || result.question;
  const points = result.summary?.points ?? [];
  const [tab, setTab] = useState<'cards' | 'points' | 'raw'>('cards');
  const [cards, setCards] = useState<DraftCardInput[]>(result.suggestedCards);
  const [selected, setSelected] = useState<boolean[]>(result.suggestedCards.map(() => true));
  const [saveOpen, setSaveOpen] = useState(false);

  const [outlineBusy, setOutlineBusy] = useState(false);
  const [outlineSaving, setOutlineSaving] = useState(false);
  const [outlinePreview, setOutlinePreview] = useState<{title: string;markdown: string;subject?: string;} | null>(null);
  const [outlineError, setOutlineError] = useState<string | null>(null);

  const chosenCards = cards.filter((_, i) => selected[i]);
  const defaultTitle = result.summary?.title || t("笔记自测");

  const makeOutline = async () => {
    if (rawText.trim().length < 50) {
      setOutlineError(t("原文不足 50 字，达不到生成图解提纲的长度下限，可以直接存上面的自测卡。"));
      return;
    }
    setOutlineBusy(true);
    setOutlineError(null);
    try {
      const res = await api.post<{title: string;markdown: string;subject?: string;}>('/outline', {
        text: rawText.trim(),
        title: defaultTitle,
        fileName: defaultTitle
      });
      setOutlinePreview({ title: res.title, markdown: res.markdown, subject: res.subject });
    } catch (e) {
      setOutlineError(e instanceof Error ? e.message : t("生成图解提纲失败"));
    } finally {
      setOutlineBusy(false);
    }
  };

  const saveOutline = async () => {
    if (!outlinePreview) return;
    setOutlineSaving(true);
    setOutlineError(null);
    try {
      const res = await api.post<{document: {id: string;};}>('/documents', {
        title: outlinePreview.title,
        content: outlinePreview.markdown,
        kind: 'outline',
        subject: outlinePreview.subject?.trim() || undefined
      });
      router.push(`/documents/${res.document.id}`);
    } catch (e) {
      setOutlineError(e instanceof Error ? e.message : t("保存提纲失败"));
      setOutlineSaving(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.notesBanner}>
        <Text style={styles.notesBannerTitle}>{t("这页是笔记资料，不是一道题")}</Text>
        <Text style={styles.notesBannerText}>{t("没有再按「题干 + 空答案」处理。已拆成重点和自测卡，勾选后再存，也可以转成图解提纲。")}</Text>
      </View>

      <Segment
        options={[
        { key: 'cards', label: t("自测卡（{0}）", { 0: cards.length }) },
        { key: 'points', label: t("重点速览（{0}）", { 0: points.length }) },
        { key: 'raw', label: t("原文转写") }]
        }
        value={tab}
        onChange={setTab}
      />

      {tab === 'cards' ?
      <>
          <View style={styles.actionWrap}>
            <Button
            label={t("存入选中卡组（{0} 张）", { 0: chosenCards.length })}
            onPress={() => setSaveOpen((v) => !v)}
            disabled={chosenCards.length === 0}
            style={styles.flexBtn}
          />
            <Button
            label={t("整理成图解提纲")}
            onPress={() => void makeOutline()}
            loading={outlineBusy}
            variant="soft"
            style={styles.flexBtn}
          />
          </View>
          <ErrorText message={outlineError} />

          {saveOpen ?
        <SaveCardsPanel cards={chosenCards} defaultTitle={t("{0} · 自测", { 0: defaultTitle })} onClose={() => setSaveOpen(false)} /> :
        null}

          {outlinePreview ?
        <CardBox style={{ borderColor: colors.primary }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>{outlinePreview.title}</Text>
                  {outlinePreview.subject ? <Text style={styles.mutedSmall}>{outlinePreview.subject}</Text> : null}
                </View>
                <Pressable onPress={() => setOutlinePreview(null)} hitSlop={8}>
                  <Text style={styles.linkText}>{t("收起预览")}</Text>
                </Pressable>
              </View>
              <View style={styles.markdownPreview}>
                <MarkdownBlocks markdown={outlinePreview.markdown} />
              </View>
              <Button label={t("保存提纲并打开")} onPress={() => void saveOutline()} loading={outlineSaving} style={{ marginTop: spacing.md }} />
            </CardBox> :
        null}

          {cards.length > 0 ?
        <>
              <View style={styles.rowBetween}>
                <Text style={styles.mutedSmall}>{t("点圆圈勾选，点卡片显示答案，右上角可改")}</Text>
                <View style={styles.rowInline}>
                  <Pressable onPress={() => setSelected(cards.map(() => true))} hitSlop={6}>
                    <Text style={styles.linkText}>{t("全选")}</Text>
                  </Pressable>
                  <Text style={styles.mutedSmall}>  |  </Text>
                  <Pressable onPress={() => setSelected(cards.map(() => false))} hitSlop={6}>
                    <Text style={styles.linkText}>{t("全不选")}</Text>
                  </Pressable>
                </View>
              </View>
              <CardChecklist
            cards={cards}
            selected={selected}
            onSelectedChange={setSelected}
            onCardChange={(i, c) => setCards(cards.map((old, idx) => idx === i ? c : old))}
          />
              {cards.length > 3 ?
          <Button
            label={t("存入选中卡组（{0} 张）", { 0: chosenCards.length })}
            onPress={() => setSaveOpen(true)}
            disabled={chosenCards.length === 0}
          /> :
          null}
            </> :

        <CardBox>
              <Text style={styles.bodyText}>{t("这次没有拆出自测卡，切到「重点速览」看整理后的要点，或点上方「整理成图解提纲」。")}</Text>
            </CardBox>
        }
        </> :
      null}

      {tab === 'points' ?
      <CardBox>
          <Text style={styles.sectionTitle}>{result.summary?.title || defaultTitle}</Text>
          {points.length > 0 ?
        points.map((point, i) =>
        <View key={i} style={styles.pointRow}>
                <Text style={styles.pointIndex}>{i + 1}.</Text>
                <Text style={[styles.bodyText, { flex: 1 }]}>{point}</Text>
              </View>
        ) :

        <Text style={[styles.mutedSmall, { marginTop: spacing.sm }]}>{t("模型这次没给要点摘要，可以看「原文转写」或重新识别。")}</Text>
        }
          <Button
          label={t("把这些重点整理成图解提纲")}
          onPress={() => {
            setTab('cards');
            void makeOutline();
          }}
          loading={outlineBusy}
          variant="soft"
          style={{ marginTop: spacing.md }}
        />
        </CardBox> :
      null}

      {tab === 'raw' ?
      <CardBox>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>{t("图片完整转写")}</Text>
            <Text style={styles.mutedSmall}>{t("仅用于核对，不会直接当卡背")}</Text>
          </View>
          <Text selectable style={[styles.bodyText, { marginTop: spacing.sm }]}>
            {rawText}
          </Text>
        </CardBox> :
      null}
    </View>);

}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rowInline: { flexDirection: 'row', alignItems: 'center' },
  actionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flexBtn: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  checkbox: { paddingTop: 2 },
  panelHighlight: { borderColor: colors.primary, backgroundColor: colors.surface },
  panelTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  sectionLabel: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  sectionTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  questionText: { marginTop: spacing.sm, fontSize: fontSize.body, lineHeight: 24, color: colors.text },
  bodyText: { fontSize: fontSize.body, lineHeight: 23, color: colors.text },
  mutedText: { fontSize: fontSize.body, color: colors.textMuted },
  mutedSmall: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  smallLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginTop: spacing.xs },
  linkText: { fontSize: fontSize.caption, color: colors.primaryDeep, fontWeight: '600' },
  input: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    marginTop: spacing.xs
  },
  warnBox: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md },
  warnText: { fontSize: fontSize.caption, color: colors.warning, lineHeight: 19 },
  hintBox: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md },
  hintTitle: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '700', marginBottom: 2 },
  hintText: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  stepTitle: { fontSize: fontSize.body, color: colors.primary, fontWeight: '700', marginBottom: spacing.xs },
  answerBox: { backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.lg },
  answerHeader: { fontSize: fontSize.caption, color: colors.success, fontWeight: '700', marginBottom: spacing.xs },
  answerValue: { fontSize: fontSize.title, color: colors.text, fontWeight: '600', lineHeight: 26 },
  myAnswerCompare: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  answerSoftBox: { marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.sm, padding: spacing.sm },
  answerLabel: { fontSize: fontSize.body, color: colors.text, fontWeight: '600' },
  explainText: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  typeBadgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  typeBadge: { fontSize: 11, color: colors.primary, fontWeight: '700' },
  cardPrompt: { fontSize: fontSize.body, color: colors.text, fontWeight: '600', lineHeight: 22 },
  kpChip: { paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  kpChipText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
  selectChip: {
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  selectChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  selectChipText: { fontSize: fontSize.caption, color: colors.text },
  selectChipTextActive: { color: colors.primaryDeep, fontWeight: '700' },
  successBanner: { backgroundColor: colors.successSoft, padding: spacing.md, borderRadius: radius.sm },
  successText: { color: colors.text, fontSize: fontSize.body, lineHeight: 22 },
  notesBanner: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md },
  notesBannerTitle: { fontSize: fontSize.body, color: colors.primaryDeep, fontWeight: '700', marginBottom: 4 },
  notesBannerText: { fontSize: fontSize.caption, color: colors.text, lineHeight: 20 },
  segmentRow: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 3, borderWidth: 1, borderColor: colors.border },
  segmentBtn: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: colors.primary },
  segmentText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  segmentTextActive: { color: '#FFFFFF' },
  pointRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  pointIndex: { fontSize: fontSize.body, color: colors.primary, fontWeight: '700', width: 20 },
  markdownPreview: { marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }
});