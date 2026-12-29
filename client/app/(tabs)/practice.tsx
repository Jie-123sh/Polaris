import { t } from "../../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { DeckSummary, Stats } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function PracticeScreen() {
  const router = useRouter();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [deckRes, statsRes] = await Promise.all([
      api.get<{decks: DeckSummary[];}>('/decks'),
      api.get<Stats>('/stats')]
      );
      setDecks(deckRes.decks);
      setStats(statsRes);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>);

  }

  const dueToday = stats?.dueToday ?? 0;

  return (
    <Screen>
      <PageHeader title={t("练习")} subtitle={t("要练就练，不会的拍一张")} />
      <ErrorText message={error} />

      <Pressable
        style={({ pressed }) => [styles.solveCard, pressed && { backgroundColor: colors.surfaceAlt }]}
        onPress={() => router.push('/solve')}
      >
        <View style={styles.solveIcon}>
          <Ionicons name="camera-outline" size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.solveTitle}>{t("拍照解题")}</Text>
          <Text style={styles.solveHint}>{t("拍一张题，识别后给分步讲解，能直接存成一张卡")}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>

      <Button
        label={dueToday > 0 ? t("复习今天到期的 {0} 道题", { 0: dueToday }) : t("今天没有被安排复习的题")}
        onPress={() => router.push('/review')}
        disabled={dueToday === 0}
      />

      <Text style={styles.sectionTitle}>{t("按卡组练")}</Text>

      {decks.length === 0 ?
      <Empty title={t("还没有卡组")} hint={t("回首页粘贴一段笔记，生成第一套自测题")} /> :

      decks.map((deck) =>
      <Pressable
        key={deck.id}
        style={({ pressed }) => [styles.deckRow, pressed && { backgroundColor: colors.surfaceAlt }]}
        onPress={() => router.push(`/quiz/${deck.id}`)}
      >
            <View style={{ flex: 1 }}>
              <Text style={styles.deckTitle} numberOfLines={1}>
                {deck.title}
              </Text>
              <Text style={styles.deckMeta}>{t("{0} 道题{1}", { 0:
              deck.cardCount, 1: deck.dueCount > 0 ? t(" · {0} 道待复习", { 0: deck.dueCount }) : '' })}
          </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
      )
      }
    </Screen>);

}

const styles = StyleSheet.create({
  solveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 6px 18px rgba(92, 78, 52, 0.05)'
  },
  solveIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  solveTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  solveHint: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  arrow: { fontSize: 24, color: colors.textMuted, fontWeight: '300' },
  sectionTitle: { marginTop: spacing.xl, fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  deckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04)'
  },
  deckTitle: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  deckMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted }
});