import { t } from "../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, useSegments } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { api } from '../lib/api';
import type { Card, Deck, ReviewStep } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';
import { Button } from './ui';

interface FlowState {
  name: string;
  steps: ReviewStep[];
  index: number;
  done: number;
}

interface ReviewSessionValue {
  startFlow: (presetName: string, steps: ReviewStep[]) => void;
  openSingle: (step: ReviewStep) => void;
}

const ReviewSessionContext = createContext<ReviewSessionValue | null>(null);

export function useReviewSession(): ReviewSessionValue {
  const v = useContext(ReviewSessionContext);
  if (!v) throw new Error(t("useReviewSession 必须在 ReviewSessionProvider 内使用"));
  return v;
}

export function ReviewSessionProvider({ children }: {children: ReactNode;}) {
  const router = useRouter();
  const segments = useSegments();
  const { width } = useWindowDimensions();
  const inTabs = segments.includes('(tabs)');

  const [flow, setFlow] = useState<FlowState | null>(null);
  const [feynman, setFeynman] = useState<{step: ReviewStep;inFlow: boolean;} | null>(null);
  const [summary, setSummary] = useState<{name: string;done: number;total: number;} | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const runStep = useCallback(
    async (step: ReviewStep, currentFlow: FlowState | null) => {
      setBusy(true);
      try {
        if (step.type === 'feynman') {
          setFeynman({ step, inFlow: Boolean(currentFlow) });
          return;
        }
        if (step.type === 'quiz') {
          let deckId = step.deckId;
          if (!deckId) {
            const created = await api.post<{deckId: string;}>(`/documents/${step.documentId}/practice`, {
              count: step.count || 8
            });
            deckId = created.deckId;
          }
          router.push(`/quiz/${deckId}` as never);
          return;
        }
        let docId = step.targetDocId;
        if (!docId) {
          const res = await api.post<{document: {id: string;};}>(`/documents/${step.documentId}/derive`, {
            type: step.type,
            force: false
          });
          docId = res.document.id;
          setFlow((prev) =>
          prev ?
          { ...prev, steps: prev.steps.map((s) => s.key === step.key ? { ...s, targetDocId: docId } : s) } :
          prev
          );
        }
        router.push(`/documents/${docId}` as never);
      } catch (e) {
        showToast(e instanceof Error ? e.message : t("这一步暂时打不开，请稍后再试"));
      } finally {
        setBusy(false);
      }
    },
    [router, showToast]
  );

  const startFlow = useCallback(
    (presetName: string, steps: ReviewStep[]) => {
      if (steps.length === 0) {
        showToast(t("请先至少勾选 1 个复习步骤"));
        return;
      }
      const initial: FlowState = { name: presetName, steps, index: 0, done: 0 };
      setFlow(initial);
      void runStep(steps[0]!, initial);
    },
    [runStep, showToast]
  );

  const openSingle = useCallback(
    (step: ReviewStep) => {
      void runStep(step, null);
    },
    [runStep]
  );

  const advance = useCallback(
    (completed: boolean) => {
      setFlow((current) => {
        if (!current) return null;
        const nextDone = current.done + (completed ? 1 : 0);
        if (current.index + 1 < current.steps.length) {
          const next: FlowState = { ...current, index: current.index + 1, done: nextDone };
          const nextStep = next.steps[next.index]!;
          void runStep(nextStep, next);
          return next;
        }
        setSummary({ name: current.name, done: nextDone, total: current.steps.length });
        return null;
      });
      setFeynman(null);
    },
    [runStep]
  );

  const value = useMemo<ReviewSessionValue>(() => ({ startFlow, openSingle }), [startFlow, openSingle]);
  const currentStep = flow?.steps[flow.index] ?? null;

  return (
    <ReviewSessionContext.Provider value={value}>
      {children}

      {toast ?
      <View pointerEvents="none" style={[styles.toastWrap, { bottom: flow ? inTabs ? 168 : 88 : inTabs ? 96 : 32 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View> :
      null}

      {flow && currentStep ?
      <View pointerEvents="box-none" style={[styles.barOuter, { bottom: inTabs ? 80 : 16 }]}>
          <View style={[styles.bar, { width: '100%', maxWidth: Math.min(width - 28, 396) }]}>
            <View style={styles.barTop}>
              <View style={styles.flowTag}>
                <Text style={styles.flowTagText}>{flow.index + 1}/{flow.steps.length}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.barTitle} numberOfLines={1}>
                  {currentStep.typeLabel} · {currentStep.documentTitle}
                </Text>
              </View>
              <Pressable onPress={() => advance(false)} disabled={busy} hitSlop={6} style={styles.skipBtn}>
                <Text style={styles.skipText}>{t("跳过")}</Text>
              </Pressable>
              <Button
              size="sm"
              variant={currentStep.type === 'feynman' && !feynman ? 'accent' : 'primary'}
              disabled={busy}
              label={
              currentStep.type === 'feynman' && !feynman ? t("复述题") :

              busy ? t("准备中") :

              flow.index + 1 < flow.steps.length ? t("下一步 ›") : t("完成 ✓")


              }
              onPress={() => {
                if (currentStep.type === 'feynman' && !feynman) setFeynman({ step: currentStep, inFlow: true });else
                advance(true);
              }}
            />
              <Pressable onPress={() => setFlow(null)} hitSlop={8} accessibilityLabel={t("退出复习流程")}>
                <Ionicons name="close" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
            <View style={styles.progressRow}>
              {flow.steps.map((s, i) =>
            <View
              key={`${s.key}-${i}`}
              style={[
              styles.seg,
              i < flow.index ? styles.segDone : i === flow.index ? styles.segCurrent : null]
              }
            />
            )}
            </View>
          </View>
        </View> :
      null}

      {feynman ?
      <FeynmanModal
        step={feynman.step}
        onClose={() => setFeynman(null)}
        onFinish={(completed) => {
          if (feynman.inFlow) advance(completed);else
          {
            setFeynman(null);
            if (completed) showToast(t("本次费曼复述已完成，继续加油！"));
          }
        }}
        onPractice={(deckId) => {
          setFeynman(null);
          if (feynman.inFlow) {
            setFlow(null);
            showToast(t("已退出串联流程，去刷题巩固薄弱点"));
          }
          router.push(`/quiz/${deckId}` as never);
        }}
      /> :
      null}

      <Modal visible={Boolean(summary)} transparent animationType="fade" onRequestClose={() => setSummary(null)}>
        <View style={styles.modalMask}>
          <View style={styles.summaryBox}>
            <View style={styles.summaryIcon}>
              <Ionicons name="trophy-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.summaryTitle}>{t("这套「{0}」走完啦！", { 0: summary?.name })}</Text>
            <Text style={styles.summaryMeta}>{t("完成{0} / {1}步", { 0:
                summary?.done ?? 0, 1: summary?.total ?? 0 })}
            </Text>
            <Text style={styles.summaryBody}>{t("看导图、听播客记录的是复习投入；真正提升学习状态画像的还是刷题检验。明天再来接着巩固！")}

            </Text>
            <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
              <Button label={t("回首页")} onPress={() => {setSummary(null);router.push('/' as never);}} />
              <Button label={t("继续逛逛")} variant="text" onPress={() => setSummary(null)} />
            </View>
          </View>
        </View>
      </Modal>
    </ReviewSessionContext.Provider>);

}

type Verdict = 'good' | 'partial' | 'bad';

function FeynmanModal({
  step,
  onClose,
  onFinish,
  onPractice





}: {step: ReviewStep;onClose: () => void;onFinish: (completed: boolean) => void;onPractice: (deckId: string) => void;}) {
  const { width } = useWindowDimensions();
  const [cards, setCards] = useState<Card[]>([]);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [draft, setDraft] = useState('');
  const [results, setResults] = useState<Record<number, Verdict>>({});
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        let id = step.deckId;
        if (!id) {
          const created = await api.post<{deckId: string;}>(`/documents/${step.documentId}/practice`, {
            count: Math.max(8, step.count || 3)
          });
          id = created.deckId;
        }
        const res = await api.get<{deck: Deck;}>(`/decks/${id}`);
        const pool = [...(res.deck.cards ?? [])].filter((c) => c.prompt.trim().length > 0);
        for (let i = pool.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i]!;
          pool[i] = pool[j]!;
          pool[j] = tmp;
        }
        if (!cancelled) {
          setDeckId(res.deck.id);
          setCards(pool.slice(0, Math.max(1, step.count || 3)));
          setIdx(0);
          setResults({});
          setFinished(false);
          setRevealed(false);
          setDraft('');
        }
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : t("加载复述题失败"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step]);

  const card = cards[idx];
  const total = cards.length;

  const judge = (verdict: Verdict) => {
    setResults((prev) => ({ ...prev, [idx]: verdict }));
    if (idx + 1 < total) {
      setIdx(idx + 1);
      setRevealed(false);
      setDraft('');
    } else {
      setFinished(true);
    }
  };

  const goodCount = Object.values(results).filter((v) => v === 'good').length;
  const partialCount = Object.values(results).filter((v) => v === 'partial').length;
  const badCount = Object.values(results).filter((v) => v === 'bad').length;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalMask}>
        <View style={[styles.feynmanBox, { maxWidth: Math.min(600, width - 28) }]}>
          <View style={styles.feynmanHead}>
            <View style={[styles.feynmanBadge, { backgroundColor: colors.primarySoft }]}>
              <Text style={[styles.feynmanBadgeText, { color: colors.primaryDeep }]}>{t("费曼复述 · 讲出来才算会")}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 540 }} contentContainerStyle={{ paddingBottom: spacing.sm }}>
            {loading ?
            <Text style={styles.feynmanMeta}>{t("正在从这篇提纲中抽取复述题目…")}</Text> :
            err ?
            <Text style={[styles.feynmanMeta, { color: colors.danger }]}>{err}</Text> :
            total === 0 ?
            <View style={{ gap: spacing.md }}>
                <Text style={styles.feynmanMeta}>{t("这篇提纲下暂时还没有题目卡，先刷一组题后再来复述效果更好。")}</Text>
                <Button label={t("关闭")} variant="soft" onPress={onClose} />
              </View> :
            finished ?
            <View style={{ gap: spacing.md, paddingVertical: spacing.sm }}>
                <Text style={styles.feynmanPrompt}>{t("本轮复述完成！")}</Text>
                <View style={styles.statRow}>
                  <View style={[styles.statCard, { backgroundColor: colors.successSoft }]}>
                    <Text style={[styles.statNum, { color: colors.success }]}>{goodCount}</Text>
                    <Text style={styles.statLabel}>{t("讲清楚了")}</Text>
                  </View>
                  <View style={[styles.statCard, { backgroundColor: colors.warningSoft }]}>
                    <Text style={[styles.statNum, { color: colors.warning }]}>{partialCount}</Text>
                    <Text style={styles.statLabel}>{t("漏了要点")}</Text>
                  </View>
                  <View style={[styles.statCard, { backgroundColor: colors.dangerSoft }]}>
                    <Text style={[styles.statNum, { color: colors.danger }]}>{badCount}</Text>
                    <Text style={styles.statLabel}>{t("没讲出来")}</Text>
                  </View>
                </View>
                <Text style={styles.feynmanMeta}>
                  {badCount + partialCount > 0 ? t("对没讲全的知识点，强烈建议现在去做几道对应的题检验一下。") : t("全部都能讲明白，理解很扎实！")

                }
                </Text>
                {partialCount + badCount > 0 && deckId ?
              <Button label={t("去练这篇的题")} variant="soft" onPress={() => onPractice(deckId)} /> :
              null}
              </View> :
            card ?
            <View style={{ gap: spacing.md }}>
                <Text style={styles.feynmanMeta}>{t("第{0} / {1} 题 · 来源《{2}》（只给题干，不给选项）", { 0:
                  idx + 1, 1: total, 2: step.documentTitle })}
              </Text>
                <View style={styles.promptCard}>
                  <Text style={styles.feynmanPrompt}>{card.prompt}</Text>
                </View>

                <View>
                  <Text style={styles.inputLabel}>{t("你的复述（可打字记录，也可直接在心里讲）")}</Text>
                  <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  placeholder={t("用自己的话解释原因、步骤或区别…")}
                  placeholderTextColor={colors.textMuted}
                  style={styles.draftInput}
                />
                </View>

                {revealed ?
              <View style={styles.answerBox}>
                    <Text style={styles.answerTitle}>{t("参考要点")}</Text>
                    <Text style={styles.answerText}>{card.answer}</Text>
                    {card.explanation ? <Text style={styles.answerExp}>{card.explanation}</Text> : null}
                  </View> :
              null}
              </View> :
            null}
          </ScrollView>

          {!loading && !err && total > 0 ?
          <View style={{ marginTop: spacing.md }}>
              {finished ?
            <Button label={t("完成本步")} onPress={() => onFinish(true)} /> :
            revealed ?
            <View style={{ gap: spacing.sm }}>
                  <Text style={[styles.feynmanMeta, { textAlign: 'center' }]}>{t("对照要点后，诚实评一下自己讲得怎么样：")}</Text>
                  <View style={styles.verdictRow}>
                    <Pressable onPress={() => judge('good')} style={[styles.verdictBtn, { backgroundColor: colors.primarySoft }]}>
                      <Text style={[styles.verdictText, { color: colors.primaryDeep }]}>{t("✓ 讲清了")}</Text>
                    </Pressable>
                    <Pressable onPress={() => judge('partial')} style={[styles.verdictBtn, { backgroundColor: colors.warningSoft }]}>
                      <Text style={[styles.verdictText, { color: colors.warning }]}>{t("~ 漏了要点")}</Text>
                    </Pressable>
                    <Pressable onPress={() => judge('bad')} style={[styles.verdictBtn, { backgroundColor: colors.dangerSoft }]}>
                      <Text style={[styles.verdictText, { color: colors.danger }]}>{t("✗ 不会")}</Text>
                    </Pressable>
                  </View>
                </View> :

            <Button label={t("我想好了，对照参考要点")} onPress={() => setRevealed(true)} />
            }
            </View> :
          null}
        </View>
      </View>
    </Modal>);

}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center', zIndex: 2000 },
  toastText: {
    backgroundColor: '#2E2B24',
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    overflow: 'hidden',
    boxShadow: '0 6px 18px rgba(46, 43, 36, 0.28)'
  },
  barOuter: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1500 },
  bar: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 6,
    boxShadow: '0 8px 24px rgba(92, 78, 52, 0.18)',
    elevation: 20
  },
  barTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flowTag: { backgroundColor: colors.primaryDeep, borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 3 },
  flowTagText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  barTitle: { fontSize: 12, fontWeight: '700', color: colors.text },
  progressRow: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border },
  segDone: { backgroundColor: colors.success },
  segCurrent: { backgroundColor: colors.primary },
  barActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12, marginTop: -2 },
  skipBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  skipText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  nextBtn: { backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 6 },
  nextText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  modalMask: { flex: 1, backgroundColor: 'rgba(46, 43, 36, 0.45)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  summaryBox: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center'
  },
  summaryIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  summaryTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: spacing.md, textAlign: 'center' },
  summaryMeta: { fontSize: fontSize.body, fontWeight: '700', color: colors.primaryDeep, marginTop: 6 },
  summaryBody: { fontSize: 13, color: colors.textMuted, lineHeight: 20, textAlign: 'center', marginTop: spacing.md },
  feynmanBox: { width: '100%', backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg },
  feynmanHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  feynmanBadge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  feynmanBadgeText: { fontSize: 12, fontWeight: '700' },
  feynmanMeta: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  promptCard: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  feynmanPrompt: { fontSize: 16, fontWeight: '700', color: colors.text, lineHeight: 24 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  draftInput: {
    minHeight: 76,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.sm,
    fontSize: 13,
    color: colors.text,
    textAlignVertical: 'top'
  },
  answerBox: { backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md, gap: 6 },
  answerTitle: { fontSize: 12, fontWeight: '700', color: colors.success },
  answerText: { fontSize: 14, fontWeight: '700', color: colors.text, lineHeight: 21 },
  answerExp: { fontSize: 12.5, color: colors.textMuted, lineHeight: 19 },
  verdictRow: { flexDirection: 'row', gap: spacing.sm },
  verdictBtn: { flex: 1, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  verdictText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  statRow: { flexDirection: 'row', gap: spacing.sm },
  statCard: { flex: 1, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  statNum: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 11, color: colors.textMuted, marginTop: 2 }
});