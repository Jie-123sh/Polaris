import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, ErrorText, Loading, Screen } from '../../../components/ui';
import { api } from '../../../lib/api';
import { setLastResult } from '../../../lib/lastResult';
import type { AttemptResult, Deck } from '../../../lib/types';
import { colors, fontSize, radius, spacing } from '../../../theme';

export default function QuizScreen() {
  const { deckId } = useLocalSearchParams<{ deckId: string }>();
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<{ deck: Deck }>(`/decks/${deckId}`)
      .then((res) => setDeck(res.deck))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : '加载失败'));
  }, [deckId]);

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
        <ErrorText message="这个卡组还没有题目" />
      </Screen>
    );
  }

  const card = deck.cards[index]!;
  const total = deck.cards.length;
  const isLast = index === total - 1;
  const answered = Object.keys(answers).filter((key) => (answers[key] ?? '').trim().length > 0).length;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<AttemptResult>('/attempts', {
        deckId: deck.id,
        answers: deck.cards.map((c) => ({ cardId: c.id, given: answers[c.id] ?? '' })),
      });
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
      </Text>

      <ErrorText message={error} />

      <View style={styles.card}>
        <Text style={styles.type}>{card.type === 'mc' ? '选择题' : '填空题'}</Text>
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

      <View style={styles.actions}>
        <Button
          label="上一题"
          variant="ghost"
          onPress={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          style={{ flex: 1 }}
        />
        {isLast ? (
          <Button label={busy ? '判分中…' : '交卷'} onPress={submit} loading={busy} style={{ flex: 1 }} />
        ) : (
          <Button label="下一题" onPress={() => setIndex((i) => Math.min(total - 1, i + 1))} style={{ flex: 1 }} />
        )}
      </View>

      <Pressable onPress={submit} disabled={busy} style={styles.skip}>
        <Text style={styles.skipText}>直接交卷（未答的题按错处理）</Text>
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
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  skip: { marginTop: spacing.lg, alignItems: 'center' },
  skipText: { fontSize: fontSize.caption, color: colors.textMuted, textDecorationLine: 'underline' },
});
