import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, ErrorText, Field, PageTitle, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { CardType, Deck } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

const COUNT_OPTIONS = [5, 10, 15, 20];

export default function NewDeckScreen() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [count, setCount] = useState(10);
  const [types, setTypes] = useState<CardType[]>(['mc', 'blank']);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleType = (type: CardType) => {
    setTypes((prev) => {
      const next = prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type];
      return next.length === 0 ? prev : next; // 至少保留一种题型
    });
  };

  const submit = async () => {
    if (!title.trim()) {
      setError('先给卡组起个名字');
      return;
    }
    if (sourceText.trim().length < 50) {
      setError('文本至少 50 个字符，否则出不了题');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ deck: Deck; meta: { provider: string } }>('/decks', {
        title: title.trim(),
        sourceText: sourceText.trim(),
        count,
        types,
      });
      router.replace(`/deck/${res.deck.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageTitle title="粘贴一段笔记" subtitle="课件、讲义、书摘都行。生成后可以逐题修改或删掉重出。" />

      <ErrorText message={error} />

      <Field label="卡组名称" value={title} onChangeText={setTitle} placeholder="例如：CS385 Lecture 3 网络与协议" maxLength={60} />

      <View style={{ marginBottom: spacing.md }}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>原文</Text>
          <Text style={styles.counter}>{sourceText.length} / 20000</Text>
        </View>
        <TextInput
          value={sourceText}
          onChangeText={setSourceText}
          placeholder="把笔记粘到这里……"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          style={styles.textarea}
        />
      </View>

      <Text style={styles.label}>题目数量</Text>
      <View style={styles.chips}>
        {COUNT_OPTIONS.map((option) => (
          <Chip key={option} label={`${option} 题`} active={count === option} onPress={() => setCount(option)} />
        ))}
      </View>

      <Text style={styles.label}>题型</Text>
      <View style={styles.chips}>
        <Chip label="选择题" active={types.includes('mc')} onPress={() => toggleType('mc')} />
        <Chip label="填空题" active={types.includes('blank')} onPress={() => toggleType('blank')} />
      </View>

      <Button
        label={busy ? '正在出题…' : `生成 ${count} 道题`}
        onPress={submit}
        loading={busy}
        style={{ marginTop: spacing.lg }}
      />
      {busy ? <Text style={styles.hint}>大模型出题通常需要 10–20 秒，别退出页面</Text> : null}
    </Screen>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  label: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  counter: { fontSize: fontSize.caption, color: colors.textMuted },
  textarea: {
    minHeight: 180,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: fontSize.body,
    color: colors.text,
    lineHeight: 22,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: colors.primary },
  hint: { marginTop: spacing.md, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center' },
});
