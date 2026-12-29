import { t } from "../../../lib/i18n";import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Empty, Screen } from '../../../components/ui';
import { getLastResult } from '../../../lib/lastResult';
import { colors, fontSize, radius, spacing } from '../../../theme';

export default function ResultScreen() {
  const { deckId } = useLocalSearchParams<{deckId: string;}>();
  const router = useRouter();
  const result = getLastResult();

  if (!result) {
    return (
      <Screen>
        <Empty title={t("没有成绩数据")} hint={t("可能是直接打开了这个页面，回卡组重新练一次")} />
        <Button label={t("返回卡组")} onPress={() => router.replace(`/deck/${deckId}`)} />
      </Screen>);

  }

  const { attempt, items } = result;
  const wrongItems = items.filter((item) => !item.correct);

  return (
    <Screen>
      <View style={styles.scoreCard}>
        <Text style={styles.score}>{attempt.accuracy}%</Text>
        <Text style={styles.scoreLabel}>{t("答对{0} / {1}", { 0:
            attempt.score, 1: attempt.total })}
        </Text>
      </View>

      {result.skippedCount ?
      <Text style={styles.skipNote}>{t("另有{0}题跳过未判分（未计入成绩与错题本），已自动排入复习计划优先补测", { 0:
          result.skippedCount })}
      </Text> :
      null}

      <View style={styles.actions}>
        <Button label={t("再练一次")} onPress={() => router.replace(`/quiz/${deckId}`)} style={{ flex: 1 }} />
        <Button
          label={t("回卡组")}
          variant="soft"
          onPress={() => router.replace(`/deck/${deckId}`)}
          style={{ flex: 1 }}
        />
      </View>

      <Text style={styles.sectionTitle}>{wrongItems.length > 0 ? t("错题回顾（{0}）", { 0: wrongItems.length }) : t("全部答对")}</Text>

      {wrongItems.length === 0 ?
      <Empty title={t("这轮没有错题")} hint={t("错题本里也不需要新增记录")} /> :

      wrongItems.map((item) =>
      <View key={item.cardId} style={styles.reviewCard}>
            <Text style={styles.prompt}>{item.prompt}</Text>
            <Text style={styles.wrong}>{t("你的答案：{0}", { 0: item.given.trim() || t("（未作答）") })}</Text>
            <Text style={styles.right}>{t("正确答案：{0}", { 0: item.answer })}</Text>
            {item.explanation ? <Text style={styles.explanation}>{item.explanation}</Text> : null}
            <Text style={styles.schedule}>{t("下次出现：{0} 天后", { 0: item.intervalDays })}</Text>
          </View>
      )
      }
    </Screen>);

}

const styles = StyleSheet.create({
  skipNote: {
    marginTop: spacing.md,
    fontSize: fontSize.caption,
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    padding: spacing.md,
    borderRadius: radius.md,
    lineHeight: 19
  },
  scoreCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xxl,
    alignItems: 'center'
  },
  score: { fontSize: 48, fontWeight: '800', color: colors.primaryDeep },
  scoreLabel: { marginTop: spacing.xs, fontSize: fontSize.body, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.md, fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md
  },
  prompt: { fontSize: fontSize.body, color: colors.text, lineHeight: 22 },
  wrong: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.danger },
  right: { marginTop: 2, fontSize: fontSize.caption, color: colors.success, fontWeight: '600' },
  explanation: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  schedule: { marginTop: spacing.sm, fontSize: 11, color: colors.textMuted }
});