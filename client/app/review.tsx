import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, Screen } from '../components/ui';
import { api } from '../lib/api';
import type { AttemptResult, ReviewCard } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

interface Feedback {
  correct: boolean;
  answer: string;
  explanation: string;
  nextIntervalDays: number;
}

export default function ReviewScreen() {
  const [queue, setQueue] = useState<ReviewCard[]>([]);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ total: number; cards: ReviewCard[] }>('/review/queue?limit=30')
      .then((res) => setQueue(res.cards))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : '加载失败'))
      .finally(() => setLoading(false));
  }, []);

  const card = queue[index];

  const check = async () => {
    if (!card) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<AttemptResult>('/attempts', {
        deckId: card.deckId,
        answers: [{ cardId: card.id, given: draft, usedExplanation: false }],
      });
      const item = res.items[0];
      setFeedback({
        correct: item?.correct ?? false,
        answer: item?.answer ?? card.answer,
        explanation: item?.explanation ?? card.explanation,
        nextIntervalDays: item?.intervalDays ?? 1,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交失败');
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    setFeedback(null);
    setDraft('');
    setIndex((i) => i + 1);
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (queue.length === 0) {
    return (
      <Screen>
        <Empty title="今天没有到期题目" hint="间隔重复会在合适的时间把题推回给你" />
      </Screen>
    );
  }

  if (!card) {
    return (
      <Screen>
        <Empty title={`这一轮复习完成`} hint="答对的间隔会变长，答错的明天再来" />
        <Button label="返回首页" onPress={() => setIndex(0)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.counter}>
        第 {index + 1} / {queue.length} 张 · 来自「{card.deckTitle}」
      </Text>

      <ErrorText message={error} />

      <View style={styles.card}>
        <Text style={styles.prompt}>{card.prompt}</Text>

        {card.type === 'mc' ? (
          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            {card.options.map((option) => {
              const active = draft === option;
              const state = feedback
                ? option === feedback.answer
                  ? styles.optionRight
                  : active
                    ? styles.optionWrong
                    : undefined
                : active
                  ? styles.optionActive
                  : undefined;
              return (
                <Pressable
                  key={option}
                  disabled={Boolean(feedback)}
                  onPress={() => setDraft(option)}
                  style={[styles.option, state]}
                >
                  <Text style={styles.optionText}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <TextInput
            value={draft}
            onChangeText={setDraft}
            editable={!feedback}
            placeholder="填写答案"
            placeholderTextColor={colors.textMuted}
            style={styles.blankInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
        )}

        {feedback ? (
          <View style={[styles.feedback, feedback.correct ? styles.feedbackRight : styles.feedbackWrong]}>
            <Text style={[styles.feedbackTitle, { color: feedback.correct ? colors.success : colors.danger }]}>
              {feedback.correct ? '答对了' : `答错了，正确答案：${feedback.answer}`}
            </Text>
            {feedback.explanation ? <Text style={styles.feedbackBody}>{feedback.explanation}</Text> : null}
            <Text style={styles.feedbackBody}>下次出现：{feedback.nextIntervalDays} 天后</Text>
          </View>
        ) : null}
      </View>

      {feedback ? (
        <Button label="下一题" onPress={next} style={{ marginTop: spacing.lg }} />
      ) : (
        <Button
          label={busy ? '判分中…' : '提交'}
          onPress={check}
          loading={busy}
          disabled={!draft.trim() && card.type === 'blank'}
          style={{ marginTop: spacing.lg }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  counter: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  prompt: { fontSize: 17, lineHeight: 26, color: colors.text, fontWeight: '500' },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionRight: { borderColor: colors.success, backgroundColor: colors.successSoft },
  optionWrong: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  optionText: { fontSize: fontSize.body, color: colors.text },
  blankInput: {
    marginTop: spacing.lg,
    height: 48,
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
    fontSize: 17,
    color: colors.text,
  },
  feedback: { marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md },
  feedbackRight: { backgroundColor: colors.successSoft },
  feedbackWrong: { backgroundColor: colors.dangerSoft },
  feedbackTitle: { fontSize: fontSize.body, fontWeight: '700' },
  feedbackBody: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
});
