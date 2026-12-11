import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, ErrorText, Field, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { outlineToMarkdown } from '../../lib/doc';
import { colors, fontSize, spacing } from '../../theme';

interface Outline {
  title: string;
  sections: { heading: string; points: string[] }[];
  provider: 'ai' | 'fallback';
}

export default function NewOutlineScreen() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [outline, setOutline] = useState<Outline | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markdown = useMemo(() => (outline ? outlineToMarkdown(outline) : ''), [outline]);
  const tooShort = text.trim().length > 0 && text.trim().length < 50;

  const generate = async () => {
    if (text.trim().length < 50) {
      setError('材料至少 50 个字，太短归纳不出结构');
      return;
    }
    setBusy(true);
    setError(null);
    setOutline(null);
    try {
      const res = await api.post<Outline>('/outline', {
        text: text.trim(),
        title: title.trim() || undefined,
      });
      setOutline(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!outline) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post<{ document: { id: string } }>('/documents', {
        title: outline.title,
        content: markdown,
        kind: 'outline',
        subject: subject.trim() || undefined,
      });
      router.replace(`/documents/${res.document.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹ 返回</Text>
      </Pressable>

      <Text style={styles.title}>新建提纲</Text>
      <Text style={styles.subtitle}>贴一段课件、笔记或讲义，归纳成「章节 → 要点」存进你自己的库</Text>

      <Field label="标题（可不填，默认取第一行）" value={title} onChangeText={setTitle} placeholder="例如：React Hooks 基础" />
      <Field label="科目（用于归档）" value={subject} onChangeText={setSubject} placeholder="例如：CS385 移动应用开发" />

      <View style={{ marginBottom: spacing.md }}>
        <Text style={styles.label}>材料原文</Text>
        <Field
          label=""
          value={text}
          onChangeText={setText}
          placeholder="把课件或笔记贴在这里，至少 50 个字"
          multiline
          style={styles.textArea}
        />
        <Text style={styles.counter}>
          {text.trim().length} 字{tooShort ? '（还差一点）' : ''}
        </Text>
      </View>

      <Button label={busy ? '正在归纳…' : '生成提纲'} onPress={generate} loading={busy} />
      <ErrorText message={error} />

      {outline ? (
        <View style={{ marginTop: spacing.xl }}>
          <Text style={styles.outlineTitle}>{outline.title}</Text>
          {outline.provider === 'fallback' ? (
            <Text style={styles.hint}>当前没配模型，这里是按句子顺序抽的要点；配好 key 后会归纳成真正的结构。</Text>
          ) : null}

          <Button
            label={saving ? '正在保存…' : '存进我的库'}
            onPress={save}
            loading={saving}
            style={{ marginBottom: spacing.md }}
          />

          {outline.sections.map((section, index) => (
            <CardBox key={index}>
              <Text style={styles.heading}>{section.heading}</Text>
              {section.points.map((point, i) => (
                <View key={i} style={styles.pointRow}>
                  <View style={styles.dot} />
                  <Text style={styles.pointText}>{point}</Text>
                </View>
              ))}
            </CardBox>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { paddingVertical: spacing.sm, marginBottom: spacing.xs },
  backText: { fontSize: fontSize.caption, color: colors.textMuted },
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: spacing.xs, marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  label: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.xs },
  textArea: { height: 180, textAlignVertical: 'top', paddingTop: spacing.md },
  counter: { fontSize: 11, color: colors.textMuted, textAlign: 'right' },
  outlineTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  hint: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 18 },
  heading: { fontSize: fontSize.body, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  pointRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary, marginTop: 8 },
  pointText: { flex: 1, fontSize: fontSize.body, color: colors.textMuted, lineHeight: 21 },
});
