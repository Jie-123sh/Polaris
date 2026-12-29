import { t } from "../../lib/i18n";import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button, ErrorText, Field, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { colors, fontSize, spacing } from '../../theme';

export default function NewQuestionScreen() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (title.trim().length < 4) {
      setError(t("标题至少 4 个字，写清卡在哪"));
      return;
    }
    if (!body.trim()) {
      setError(t("正文别空着，把题目或代码贴上来"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{question: {id: string;};}>('/community/questions', {
        title: title.trim(),
        body: body.trim()
      });
      router.replace(`/community/${res.question.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("发布失败"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Text style={styles.hint}>{t("写清楚你卡在哪一步、已经试过什么，回答会快很多。")}</Text>
      <Field
        label={t("标题")}
        value={title}
        onChangeText={setTitle}
        placeholder={t("例：useEffect 为什么会执行两次？")}
        maxLength={80}
      />
      <Field
        label={t("正文")}
        value={body}
        onChangeText={setBody}
        placeholder={t("贴题目原文、报错信息或相关代码…")}
        multiline
        style={styles.bodyInput}
      />
      <ErrorText message={error} />
      <Button label={t("发布")} onPress={submit} loading={busy} />
    </Screen>);

}

const styles = StyleSheet.create({
  hint: { marginBottom: spacing.lg, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19 },
  bodyInput: { minHeight: 140, textAlignVertical: 'top' }
});