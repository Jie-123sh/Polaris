import { t } from "../../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { splitSpoilerBody } from '../../lib/shareCard';
import type { QuestionSummary } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

type Filter = 'all' | 'unsolved' | 'mine';

const FILTERS: {key: Filter;label: string;}[] = [
{ key: 'all', get label() { return t("全部"); } },
{ key: 'unsolved', get label() { return t("待解决"); } },
{ key: 'mine', get label() { return t("我的提问"); } }];


function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return t("刚刚");
  if (min < 60) return t("{0} 分钟前", { 0: min });
  const hour = Math.floor(min / 60);
  if (hour < 24) return t("{0} 小时前", { 0: hour });
  const day = Math.floor(hour / 24);
  if (day < 7) return t("{0} 天前", { 0: day });
  const d = new Date(iso);
  return `${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CommunityScreen() {
  const router = useRouter();
  const [questions, setQuestions] = useState<QuestionSummary[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (f: Filter, kw: string) => {
    try {
      const params = new URLSearchParams({ filter: f });
      if (kw.trim()) params.set('q', kw.trim());
      const res = await api.get<{total: number;questions: QuestionSummary[];}>(
        `/community/questions?${params.toString()}`
      );
      setQuestions(res.questions);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  // 输入时防抖，避免每敲一个字就发一次请求
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => load(filter, keyword), 250);
      return () => clearTimeout(timer);
    }, [load, filter, keyword])
  );

  return (
    <Screen>
      <PageHeader title={t("社区")} subtitle={t("卡住的时候问一句，答主多半刚学过")} />

      <View style={styles.filterRow}>
        {FILTERS.map((item) =>
        <Chip key={item.key} label={item.label} active={filter === item.key} onPress={() => setFilter(item.key)} />
        )}
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            value={keyword}
            onChangeText={setKeyword}
            placeholder={t("搜问题关键词")}
            placeholderTextColor={colors.textMuted}
            style={styles.search}
          />
        </View>
        <Button label={t("提问")} icon="add" onPress={() => router.push('/community/new')} style={{ height: 46 }} />
      </View>

      <ErrorText message={error} />

      {loading ?
      <Loading /> :
      questions.length === 0 ?
      <Empty
        icon="chatbubbles-outline"
        title={keyword.trim() ? t("没有匹配的问题") : t("还没有人提问")}
        hint={keyword.trim() ? t("换个关键词试试") : t("点右上角「提问」发第一条")}
      /> :

      questions.map((item) =>
      <Pressable
        key={item.id}
        style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.surfaceAlt }]}
        onPress={() => router.push(`/community/${item.id}`)}
      >
            <View style={styles.cardTop}>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              {item.resolved ?
          <View style={styles.solvedTag}>
                  <Text style={styles.solvedTagText}>{t("已解决")}</Text>
                </View> :

          <View style={styles.openTag}>
                  <Text style={styles.openTagText}>{t("待解决")}</Text>
                </View>
          }
            </View>
            <Text style={styles.body} numberOfLines={2}>
              {splitSpoilerBody(item.body).main}
            </Text>
            <Text style={styles.meta}>{t("{0} · {1} 条回答 · {2}", { 0:
            item.mine ? t("我") : item.author.nickname, 1: item.answerCount, 2: timeAgo(item.createdAt) })}
        </Text>
          </Pressable>
      )
      }
    </Screen>);

}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '600' },
  chipTextActive: { color: colors.primary },
  searchRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md
  },
  search: {
    flex: 1,
    height: '100%',
    fontSize: fontSize.body,
    color: colors.text,
    outlineStyle: 'none'
  } as never,
  askButton: {
    flexDirection: 'row',
    gap: 2,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 16px rgba(47, 91, 234, 0.24)'
  },
  askText: { color: '#fff', fontSize: fontSize.body, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 6px 18px rgba(92, 78, 52, 0.05)'
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { flex: 1, fontSize: fontSize.body, fontWeight: '700', color: colors.text, lineHeight: 21 },
  solvedTag: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  solvedTagText: { fontSize: 11, color: colors.success, fontWeight: '700' },
  openTag: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  openTagText: { fontSize: 11, color: colors.danger, fontWeight: '700' },
  body: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 18 },
  meta: { marginTop: spacing.sm, fontSize: 11, color: colors.textMuted }
});