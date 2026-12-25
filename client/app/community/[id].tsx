import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Empty, ErrorText, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { splitSpoilerBody } from '../../lib/shareCard';
import type { QuestionDetail } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function QuestionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<QuestionDetail | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [showSpoiler, setShowSpoiler] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<QuestionDetail>(`/community/questions/${id}`);
      setData(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const reply = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setReplyError(null);
    try {
      await api.post(`/community/questions/${id}/answers`, { body: draft.trim() });
      setDraft('');
      await load();
    } catch (e) {
      setReplyError(e instanceof Error ? e.message : '回答失败');
    } finally {
      setBusy(false);
    }
  };

  const accept = async (answerId: string) => {
    setError(null);
    try {
      await api.post(`/community/questions/${id}/accept`, { answerId });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '采纳失败');
    }
  };

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen>
        <ErrorText message={error ?? '问题不存在'} />
        <Empty title="找不到这个问题" hint="可能已被作者删除" />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.questionCard}>
        <View style={styles.tagRow}>
          <Text style={data.resolved ? styles.solvedTag : styles.openTag}>{data.resolved ? '已解决' : '待解决'}</Text>
          <Text style={styles.meta}>
            {data.mine ? '我' : data.author.nickname} · {new Date(data.createdAt).toLocaleDateString()}
          </Text>
        </View>
        <Text style={styles.title}>{data.title}</Text>
        <Text style={styles.body}>{splitSpoilerBody(data.body).main}</Text>
        {splitSpoilerBody(data.body).spoiler ? (
          <View style={styles.spoilerBox}>
            <Pressable
              onPress={() => setShowSpoiler((v) => !v)}
              style={({ pressed }) => [styles.spoilerBtn, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.spoilerBtnText}>
                {showSpoiler ? '收起参考答案' : '参考答案（点击展开 · 剧透提醒）'}
              </Text>
            </Pressable>
            {showSpoiler ? (
              <Text style={styles.spoilerBody}>{splitSpoilerBody(data.body).spoiler}</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <ErrorText message={error} />

      <Text style={styles.sectionTitle}>
        {data.answers.length > 0 ? `${data.answers.length} 条回答` : '还没有人回答'}
      </Text>

      {data.answers.map((answer) => (
        <View key={answer.id} style={[styles.answerCard, answer.accepted && styles.answerAccepted]}>
          <View style={styles.answerTop}>
            <Text style={styles.author}>
              {answer.mine ? '我' : answer.author.nickname}
              {answer.accepted ? ' · 被采纳' : ''}
            </Text>
            {data.mine && !answer.accepted ? (
              <Pressable onPress={() => accept(answer.id)} hitSlop={6} style={styles.acceptButton}>
                <Text style={styles.acceptText}>采纳</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.answerBody}>{answer.body}</Text>
        </View>
      ))}

      <View style={styles.replyBox}>
        <Text style={styles.replyLabel}>写回答</Text>
        <ErrorText message={replyError} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="说说你的思路或踩过的坑…"
          placeholderTextColor={colors.textMuted}
          multiline
          style={styles.replyInput}
        />
        <Pressable
          onPress={reply}
          disabled={busy || !draft.trim()}
          style={[styles.replyButton, (busy || !draft.trim()) && { opacity: 0.5 }]}
        >
          <Text style={styles.replyButtonText}>{busy ? '发送中…' : '发送回答'}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  questionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  solvedTag: { fontSize: 11, color: colors.success, fontWeight: '700' },
  openTag: { fontSize: 11, color: colors.danger, fontWeight: '700' },
  meta: { fontSize: 11, color: colors.textMuted },
  title: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, lineHeight: 24 },
  body: { marginTop: spacing.sm, fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  spoilerBox: {
    marginTop: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  spoilerBtn: { padding: spacing.md, alignItems: 'center' },
  spoilerBtnText: { fontSize: fontSize.caption, fontWeight: '700', color: colors.primary },
  spoilerBody: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    lineHeight: 22,
  },
  sectionTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    fontSize: fontSize.body,
    fontWeight: '700',
    color: colors.text,
  },
  answerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  answerAccepted: { borderColor: colors.success, backgroundColor: colors.successSoft },
  answerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  author: { fontSize: fontSize.caption, fontWeight: '600', color: colors.textMuted },
  acceptButton: {
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  acceptText: { fontSize: 11, fontWeight: '700', color: colors.primary },
  answerBody: { marginTop: spacing.sm, fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  replyBox: { marginTop: spacing.lg },
  replyLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.xs },
  replyInput: {
    minHeight: 96,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    textAlignVertical: 'top',
  },
  replyButton: {
    marginTop: spacing.md,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replyButtonText: { color: '#fff', fontSize: fontSize.body, fontWeight: '600' },
});
