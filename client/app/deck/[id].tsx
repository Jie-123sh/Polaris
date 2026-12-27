import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, ErrorText, Field, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Card, Deck } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function DeckDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrompt, setEditPrompt] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [editExplanation, setEditExplanation] = useState('');
  const [editOptions, setEditOptions] = useState('');
  const [deleteCardId, setDeleteCardId] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState<string | null>(null);

  const startEdit = (card: Card) => {
    setEditingId(card.id);
    setDeleteCardId(null);
    setOpenCardId(card.id);
    setEditPrompt(card.prompt);
    setEditAnswer(card.answer);
    setEditExplanation(card.explanation);
    setEditOptions(card.options.join('\n'));
  };

  const saveCard = async (card: Card) => {
    if (cardBusy) return;
    setCardBusy(card.id);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        prompt: editPrompt.trim(),
        answer: editAnswer.trim(),
        explanation: editExplanation.trim(),
      };
      if (card.type === 'mc') {
        body.options = editOptions.split('\n').map((s) => s.trim()).filter(Boolean);
      }
      await api.patch(`/cards/${card.id}`, body);
      setEditingId(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setCardBusy(null);
    }
  };

  const removeCard = async (cardId: string) => {
    if (cardBusy) return;
    setCardBusy(cardId);
    setError(null);
    try {
      await api.del(`/cards/${cardId}`);
      setDeleteCardId(null);
      if (editingId === cardId) setEditingId(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除题目失败');
    } finally {
      setCardBusy(null);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ deck: Deck }>(`/decks/${id}`);
      setDeck(res.deck);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const addCards = async () => {
    setBusy(true);
    try {
      await api.post(`/decks/${id}/generate`, { count: 5, types: ['mc', 'blank'] });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '追加失败');
    } finally {
      setBusy(false);
    }
  };

  const removeDeck = async () => {
    if (busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.del(`/decks/${id}`);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败');
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (!deck) {
    return (
      <Screen>
        <ErrorText message={error ?? '卡组不存在'} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.title}>{deck.title}</Text>
      <Text style={styles.meta}>
        {deck.cardCount} 道题 · {deck.dueCount} 道待复习
      </Text>

      <ErrorText message={error} />

      <Button
        label="开始练习"
        onPress={() => router.push(`/quiz/${deck.id}`)}
        disabled={deck.cardCount === 0}
        style={{ marginTop: spacing.md }}
      />
      <Button
        label={busy ? '正在追加…' : '再生成 5 道题'}
        variant="ghost"
        onPress={addCards}
        loading={busy}
        style={{ marginTop: spacing.sm }}
      />

      <Text style={styles.sectionTitle}>题目</Text>
      {deck.cards.length === 0 ? (
        <Empty title="这个卡组还没有题" hint="点上面的「再生成」补几道" />
      ) : (
        deck.cards.map((card, index) => (
          <View key={card.id} style={styles.card}>
            <Pressable
              onPress={() => {
                if (editingId !== card.id) setOpenCardId((cur) => (cur === card.id ? null : card.id));
              }}
            >
              <View style={styles.cardHead}>
                <Text style={styles.index}>{index + 1}</Text>
                <Text style={styles.type}>{card.type === 'mc' ? '选择题' : '填空题'}</Text>
                <Text style={styles.answerToggle}>{openCardId === card.id ? '收起答案' : '查看答案'}</Text>
              </View>
              <Text style={styles.prompt}>{card.prompt}</Text>
              {card.options.length > 0 && editingId !== card.id ? (
                <Text style={styles.options}>{card.options.join(' / ')}</Text>
              ) : null}
              {openCardId === card.id && editingId !== card.id ? (
                <View style={styles.answerBox}>
                  <Text style={styles.answerText}>答案：{card.answer}</Text>
                  {card.explanation ? <Text style={styles.answerExplain}>{card.explanation}</Text> : null}
                </View>
              ) : null}
            </Pressable>

            {editingId === card.id ? (
              <View style={styles.editBox}>
                <Field label="题干" value={editPrompt} onChangeText={setEditPrompt} multiline />
                {card.type === 'mc' ? (
                  <Field
                    label="选项（每行一个）"
                    value={editOptions}
                    onChangeText={setEditOptions}
                    multiline
                  />
                ) : null}
                <Field label="答案" value={editAnswer} onChangeText={setEditAnswer} />
                <Field label="解析（可不填）" value={editExplanation} onChangeText={setEditExplanation} multiline />
                <View style={styles.actionRow}>
                  <Button
                    label="保存修改"
                    onPress={() => saveCard(card)}
                    loading={cardBusy === card.id}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="取消"
                    variant="ghost"
                    onPress={() => setEditingId(null)}
                    disabled={cardBusy === card.id}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.cardFooter}>
                <Pressable
                  onPress={() => startEdit(card)}
                  disabled={cardBusy !== null}
                  hitSlop={6}
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnText}>修改这道题</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setDeleteCardId(card.id);
                    setEditingId(null);
                  }}
                  disabled={cardBusy !== null}
                  hitSlop={6}
                  style={styles.smallBtn}
                >
                  <Text style={[styles.smallBtnText, { color: colors.danger }]}>删除这道题</Text>
                </Pressable>
              </View>
            )}

            {deleteCardId === card.id ? (
              <View style={styles.confirmBox}>
                <Text style={styles.deleteHint}>删除后这道题不可恢复，已答记录也会一并清掉。确认删除？</Text>
                <View style={styles.actionRow}>
                  <Button
                    label="确认删除"
                    variant="danger"
                    onPress={() => removeCard(card.id)}
                    loading={cardBusy === card.id}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="取消"
                    variant="ghost"
                    onPress={() => setDeleteCardId(null)}
                    disabled={cardBusy === card.id}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        ))
      )}

      {confirmDelete ? (
        <View style={{ marginTop: spacing.lg }}>
          <Text style={styles.deleteHint}>题目和作答记录会一起删掉，不能恢复。确认删除？</Text>
          <View style={styles.deleteRow}>
            <Button
              label={busy ? '正在删除…' : '确认删除'}
              variant="danger"
              onPress={removeDeck}
              loading={busy}
              style={{ flex: 1 }}
            />
            <Button
              label="取消"
              variant="ghost"
              onPress={() => setConfirmDelete(false)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : (
        <Button label="删除这个卡组" variant="danger" onPress={removeDeck} style={{ marginTop: spacing.lg }} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  meta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.md, fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  index: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '700' },
  type: {
    fontSize: 10,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  prompt: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  options: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  answerToggle: { marginLeft: 'auto', fontSize: fontSize.caption, color: colors.primary },
  answerBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
  },
  answerText: { fontSize: fontSize.body, color: colors.text, fontWeight: '600', lineHeight: 20 },
  answerExplain: { marginTop: 4, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  deleteHint: { fontSize: fontSize.caption, color: colors.danger, marginBottom: spacing.sm, lineHeight: 18 },
  deleteRow: { flexDirection: 'row', gap: spacing.sm },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.lg,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  smallBtn: { paddingVertical: 2 },
  smallBtnText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
  editBox: { marginTop: spacing.md },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  confirmBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
