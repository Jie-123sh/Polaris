import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import FolderIcon from '../../components/FolderIcon';
import { Button, Empty, ErrorText, Loading, PageTitle, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Library, LibraryDoc, LibrarySubject } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function SubjectFolderScreen() {
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name: string }>();
  const folderName = (name || '').trim();
  const [group, setGroup] = useState<LibrarySubject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<Library>('/library');
      setGroup(res.subjects.find((s) => s.name === folderName) ?? null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载文件夹失败');
    } finally {
      setLoading(false);
    }
  }, [folderName]);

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

  return (
    <Screen>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/outline'))}>
        <Text style={styles.backLink}>‹ 返回我的库</Text>
      </Pressable>

      <View style={styles.folderHead}>
        <FolderIcon size={46} />
        <View style={{ flex: 1 }}>
          <PageTitle
            title={folderName || '科目文件夹'}
            subtitle={
              group
                ? `${group.count} 篇文件${group.dueCards > 0 ? ` · ${group.dueCards} 张题到期` : ''}`
                : '这个科目下还没有文件'
            }
          />
        </View>
      </View>

      <Button
        label={folderName && folderName !== '未分类' ? `往「${folderName}」里导入材料` : '导入材料生成提纲'}
        onPress={() =>
          router.push({
            pathname: '/library/new',
            params: folderName && folderName !== '未分类' ? { subject: folderName } : {},
          })
        }
        style={{ marginBottom: spacing.lg }}
      />

      <ErrorText message={error} />

      {!group || group.documents.length === 0 ? (
        <Empty title="文件夹还是空的" hint="点上面的按钮导入课件，会自动存进这个科目文件夹" />
      ) : (
        group.documents.map((doc) => (
          <DocRow key={doc.id} doc={doc} onPress={() => router.push(`/documents/${doc.id}`)} />
        ))
      )}
    </Screen>
  );
}

function DocRow({ doc, onPress }: { doc: LibraryDoc; onPress: () => void }) {
  const mastery = doc.mastery;
  return (
    <Pressable style={({ pressed }) => [styles.docCard, pressed && { opacity: 0.85 }]} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.docTitle} numberOfLines={2}>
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
  backLink: { fontSize: fontSize.body, color: colors.primary, fontWeight: '600', marginBottom: spacing.md },
  folderHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  docTitle: { fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  docMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.primarySoft, marginTop: spacing.sm, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
  docArrow: { color: colors.textMuted, fontSize: 22, fontWeight: '300', marginLeft: spacing.sm },
});
