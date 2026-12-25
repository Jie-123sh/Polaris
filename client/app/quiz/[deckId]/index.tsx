import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, ErrorText, Loading, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import { setLastResult } from '../../../lib/lastResult';
import { shareCardToCommunity } from '../../../lib/shareCard';
import type { AttemptResult, Deck } from '../../../lib/types';
import { colors, fontSize, radius, spacing } from '../../../theme';

export default function QuizScreen() {
  const { deckId, kpId } = useLocalSearchParams<{ deckId: string; kpId?: string }>();
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [sharedMap, setSharedMap] = useState<Record<string, string>>({});
  const [shareBusyId, setShareBusyId] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const suffix = kpId ? `?kpId=${encodeURIComponent(kpId)}` : '';
    api
      .get<{ deck: Deck }>(`/decks/${deckId}${suffix}`)
      .then((res) => setDeck(res.deck))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : '加载失败'));
  }, [deckId, kpId]);

  if (error && !deck) {
    return (
      <Screen>
        <ErrorText message={error} />
      </Screen>
    );
  }

  if (!deck) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (deck.cards.length === 0) {
    return (
      <Screen>
        <ErrorText message={kpId ? '这个知识点下暂时没有题目，先从提纲出一组题吧' : '这个卡组还没有题目'} />
      </Screen>
    );
  }

  const card = deck.cards[index]!;
  const total = deck.cards.length;
  const isLast = index === total - 1;
  const answered = Object.keys(answers).filter((key) => (answers[key] ?? '').trim().length > 0).length;

  const isSkipped = skippedIds.includes(card.id);
  const skipCurrent = () => {
    setSkippedIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]));
    if (!isLast) setIndex(index + 1);
  };
  const unskipCurrent = () => {
    setSkippedIds((prev) => prev.filter((id) => id !== card.id));
  };

  const shareCurrent = async () => {
    if (!card) return;
    setShareBusyId(card.id);
    setError(null);
    setShareNotice(null);
    try {
      const qid = await shareCardToCommunity(card, `卡组「${deck.title}」`);
      setSharedMap((prev) => ({ ...prev, [card.id]: qid }));
      setShareNotice('已一键分享到社区，不带答案方便大家讨论');
    } catch (e) {
      setError(e instanceof Error ? e.message : '分享失败，请稍后再试');
    } finally {
      setShareBusyId(null);
    }
  };

  const submit = async () => {
    const toSubmit = deck.cards.filter((c) => !skippedIds.includes(c.id));
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<AttemptResult>('/attempts', {
        deckId: deck.id,
        answers: toSubmit.map((c) => ({ cardId: c.id, given: answers[c.id] ?? '' })),
        skippedCardIds: skippedIds,
      });
      if (toSubmit.length === 0) {
        // 全部跳过：已登记待补测，直接回首页看自动重排的优先补测计划
        setLastResult(null);
        router.replace('/');
        return;
      }
      setLastResult(result);
      router.replace(`/quiz/${deckId}/result`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '交卷失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${((index + 1) / total) * 100}%` }]} />
      </View>
      <Text style={styles.progressLabel}>
        第 {index + 1} / {total} 题 · 已答 {answered} 题
        {skippedIds.length > 0 ? ` · 已跳过 ${skippedIds.length} 题` : ''}
      </Text>

      <ErrorText message={error} />
      {shareNotice ? (
        <Text style={styles.notice}>
          {shareNotice}{' '}
          <Text
            style={styles.noticeLink}
            onPress={() => router.push(`/community/${sharedMap[card.id]}`)}
          >
            去社区看看 ›
          </Text>
        </Text>
      ) : null}

      <View style={styles.card}>
        <View style={styles.chipRow}>
          <Text style={styles.type}>{card.type === 'mc' ? '选择题' : '填空题'}</Text>
          {isSkipped ? <Text style={styles.skipChip}>已跳过 · 交卷不计本题</Text> : null}
        </View>
        <Text style={styles.prompt}>{card.prompt}</Text>

        {card.type === 'mc' ? (
          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            {card.options.map((option) => {
              const active = answers[card.id] === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => setAnswers((prev) => ({ ...prev, [card.id]: option }))}
                  style={[styles.option, active && styles.optionActive]}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <TextInput
              value={answers[card.id] ?? ''}
              onChangeText={(text) => setAnswers((prev) => ({ ...prev, [card.id]: text }))}
              placeholder="填写被挖掉的词"
              placeholderTextColor={colors.textMuted}
              style={styles.blankInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </KeyboardAvoidingView>
        )}
      </View>

      <View style={styles.subActions}>
        {isSkipped ? (
          <Button label="取消跳过" variant="ghost" onPress={unskipCurrent} style={{ flex: 1 }} />
        ) : (
          <Button label="跳过本题" variant="ghost" onPress={skipCurrent} style={{ flex: 1 }} />
        )}
        <Button
          label={
            shareBusyId === card.id
              ? '分享中…'
              : sharedMap[card.id]
                ? '已分享 · 再看帖子'
                : '分享到社区'
          }
          variant="ghost"
          disabled={shareBusyId !== null}
          onPress={() => (sharedMap[card.id] ? router.push(`/community/${sharedMap[card.id]}`) : shareCurrent())}
          style={{ flex: 1 }}
        />
      </View>

      <View style={styles.actions}>
        <Button
          label="上一题"
          variant="ghost"
          onPress={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          style={{ flex: 1 }}
        />
        {isLast ? (
          <Button
            label={busy ? '判分中…' : skippedIds.length === total ? '全部跳过，回首页看补测' : '交卷'}
            onPress={submit}
            loading={busy}
            style={{ flex: 1.3 }}
          />
        ) : (
          <Button label="下一题" onPress={() => setIndex((i) => Math.min(total - 1, i + 1))} style={{ flex: 1 }} />
        )}
      </View>

      <Pressable onPress={submit} disabled={busy} style={styles.skip}>
        <Text style={styles.skipText}>
          {skippedIds.length > 0
            ? `交卷（跳过 ${skippedIds.length} 题不计分，将排入复习计划优先补测）`
            : '直接交卷（未答的题按错处理）'}
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: colors.primary },
  progressLabel: { marginTop: spacing.sm, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    minHeight: 260,
  },
  type: {
    alignSelf: 'flex-start',
    fontSize: 10,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  prompt: { fontSize: 17, lineHeight: 26, color: colors.text, fontWeight: '500' },
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { fontSize: fontSize.body, color: colors.text },
  optionTextActive: { color: colors.primary, fontWeight: '600' },
  blankInput: {
    marginTop: spacing.lg,
    height: 48,
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
    fontSize: 17,
    color: colors.text,
    paddingHorizontal: spacing.xs,
  },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  subActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  skipChip: {
    fontSize: 10,
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  notice: { marginBottom: spacing.md, fontSize: fontSize.caption, color: colors.success },
  noticeLink: { color: colors.primary, fontWeight: '700' },
  skip: { marginTop: spacing.lg, alignItems: 'center' },
  skipText: { fontSize: fontSize.caption, color: colors.textMuted, textDecorationLine: 'underline' },
});
