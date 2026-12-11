import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Library, LibraryDoc } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

// 我的库：按科目归档的提纲集合。每篇带自己的练习数据，才叫「专门」
export default function LibraryScreen() {
  const router = useRouter();
  const [library, setLibrary] = useState<Library | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<Library>('/library');
      setLibrary(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载库失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loading) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const summary = library?.summary;
  const subjects = library?.subjects ?? [];

  return (
    <Screen>
      <PageHeader
        title="我的库"
        subtitle={
          summary && summary.documents > 0
            ? `${summary.documents} 篇提纲 · ${summary.subjects} 个科目${summary.avgAccuracy === null ? '' : ` · 平均 ${summary.avgAccuracy}%`}`
            : '你自己的提纲都存在这里，复习方向从这里算'
        }
      />

      <Button label="新建提纲" onPress={() => router.push('/library/new')} style={{ marginBottom: spacing.lg }} />

      <ErrorText message={error} />

      {subjects.length === 0 ? (
        <Empty title="库还是空的" hint="贴一段课件或笔记，生成第一篇提纲，之后每次打开都会告诉你该复习哪一节" />
      ) : (
        subjects.map((group) => (
          <View key={group.name} style={styles.group}>
            <View style={styles.groupHead}>
              <Text style={styles.groupName}>{group.name}</Text>
              <Text style={styles.groupMeta}>
                {group.count} 篇{group.dueCards > 0 ? ` · ${group.dueCards} 张到期` : ''}
              </Text>
            </View>
            {group.documents.map((doc) => (
              <DocRow key={doc.id} doc={doc} onPress={() => router.push(`/documents/${doc.id}`)} />
            ))}
          </View>
        ))
      )}

      <Pressable style={styles.allLink} onPress={() => router.push('/documents')}>
        <Text style={styles.allLinkText}>全部文档（含检索记录）›</Text>
      </Pressable>
    </Screen>
  );
}

function DocRow({ doc, onPress }: { doc: LibraryDoc; onPress: () => void }) {
  const mastery = doc.mastery;
  return (
    <Pressable style={({ pressed }) => [styles.docCard, pressed && { opacity: 0.85 }]} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.docTitle} numberOfLines={1}>
          {doc.title}
        </Text>
        <Text style={styles.docMeta}>
          {doc.charCount} 字 · {doc.cardCount > 0 ? `${doc.cardCount} 道题` : '未出题'}
          {doc.accuracy !== null ? ` · 正确率 ${doc.accuracy}%` : ''}
          {doc.dueCards > 0 ? ` · ${doc.dueCards} 张到期` : ''}
        </Text>
        {mastery !== null ? (
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${mastery}%` }]} />
          </View>
        ) : null}
      </View>
      <Text style={styles.docArrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { marginBottom: spacing.xl },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing.sm },
  groupName: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  groupMeta: { fontSize: fontSize.caption, color: colors.textMuted },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  docTitle: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  docMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.primarySoft, marginTop: spacing.sm, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
  docArrow: { color: colors.textMuted, fontSize: 22, fontWeight: '300', marginLeft: spacing.sm },
  allLink: { alignItems: 'center', paddingVertical: spacing.lg },
  allLinkText: { fontSize: fontSize.caption, color: colors.textMuted },
});
