import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import FolderIcon from '../../components/FolderIcon';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Library } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

// 我的库：首页只展示「科目文件夹」，点进文件夹才看里面的文件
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
            ? `${summary.subjects} 个科目文件夹 · ${summary.documents} 篇材料${summary.avgAccuracy === null ? '' : ` · 平均正确率 ${summary.avgAccuracy}%`}`
            : '每科一个文件夹，课件和提纲按科目归好'
        }
      />

      <Button
        label="导入材料生成提纲"
        onPress={() => router.push('/library/new')}
        style={{ marginBottom: spacing.lg }}
      />

      <ErrorText message={error} />

      {subjects.length === 0 ? (
        <Empty
          icon="folder-open-outline"
          title="还没有科目文件夹"
          hint="导入第一份课件后会自动识别科目并建好文件夹；也可以先打开一篇文档改「归属科目」建文件夹"
        />
      ) : (
        subjects.map((group) => (
          <Pressable
            key={group.name}
            style={({ pressed }) => [styles.folderCard, pressed && { opacity: 0.85 }]}
            onPress={() =>
              router.push({ pathname: '/library/folder', params: { name: group.name } })
            }
          >
            <FolderIcon size={44} />
            <View style={styles.folderBody}>
              <Text style={styles.folderName} numberOfLines={1}>
                {group.name}
              </Text>
              <Text style={styles.folderMeta}>
                {group.count} 篇文件{group.dueCards > 0 ? ` · ${group.dueCards} 张题到期` : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))
      )}

      {subjects.length > 0 ? (
        <Text style={styles.folderTip}>点文件夹查看里面的文件；在文档详情页改「归属科目」可以把文件移到别的科目文件夹</Text>
      ) : null}

      <Pressable style={({ pressed }) => [styles.allLink, pressed && { opacity: 0.7 }]} onPress={() => router.push('/documents')}>
        <Ionicons name="documents-outline" size={15} color={colors.textMuted} />
        <Text style={styles.allLinkText}>全部文档（含检索记录）</Text>
        <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.md,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  folderBody: { flex: 1 },
  folderName: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  folderMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  folderTip: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19, marginTop: spacing.xs },
  allLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.lg,
  },
  allLinkText: { fontSize: fontSize.caption, color: colors.textMuted },
});
