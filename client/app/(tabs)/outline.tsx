import { t } from "../../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import FolderIcon from '../../components/FolderIcon';
import PersonalizeSheet from '../../components/PersonalizeSheet';
import { useCustomization } from '../../components/CustomizationProvider';
import { Button, Empty, ErrorText, Loading, PageHeader, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Library } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

// 我的库：首页只展示「科目文件夹」，点进文件夹才看里面的文件
export default function LibraryScreen() {
  const router = useRouter();
  const { folderStyle, folderPinned, setFolderIcon, setFolderPinned, resetFolder } = useCustomization();
  const [library, setLibrary] = useState<Library | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<Library>('/library');
      setLibrary(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载库失败"));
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

  const summary = library?.summary;
  const subjects = library?.subjects ?? [];
  const sortedSubjects = [...subjects].sort(
    (a, b) => Number(folderPinned(b.name)) - Number(folderPinned(a.name)),
  );

  return (
    <Screen>
      <PageHeader
        title={t("我的库")}
        subtitle={
        summary && summary.documents > 0 ? t("{0} 个科目文件夹 · {1} 篇材料{2}", { 0:
          summary.subjects, 1: summary.documents, 2: summary.avgAccuracy === null ? '' : t(" · 平均正确率 {0}%", { 0: summary.avgAccuracy }) }) : t("每科一个文件夹，课件和提纲按科目归好")

        }
      />

      <Button
        label={t("导入材料生成提纲")}
        icon="add-circle-outline"
        onPress={() => router.push('/library/new')}
        style={{ marginBottom: spacing.lg }}
      />

      <ErrorText message={error} />

      {subjects.length === 0 ?
      <Empty
        icon="folder-open-outline"
        title={t("还没有科目文件夹")}
        hint={t("导入第一份课件后会自动识别科目并建好文件夹；也可以先打开一篇文档改「归属科目」建文件夹")}
      /> :

      sortedSubjects.map((group) =>
      <Pressable
        key={group.name}
        style={({ pressed }) => [styles.folderCard, pressed && { backgroundColor: colors.surfaceAlt }]}
        onPress={() =>
        router.push({ pathname: '/library/folder', params: { name: group.name } })
        }
        onLongPress={() => setPickerFor(group.name)}
        delayLongPress={350}
        accessibilityHint={t("长按图标可换样式或置顶")}
      >
            <FolderIcon size={48} variant={folderStyle(group.name)} />
            <View style={styles.folderBody}>
              <View style={styles.folderNameRow}>
                <Text style={styles.folderName} numberOfLines={1}>
                  {group.name}
                </Text>
                {folderPinned(group.name) ? (
                  <View style={styles.pinBadge}>
                    <Text style={styles.pinBadgeText}>{t("置顶")}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.folderMeta}>{t("{0} 篇文件{1}", { 0:
              group.count, 1: group.dueCards > 0 ? t(" · {0} 张题到期", { 0: group.dueCards }) : '' })}
          </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
      )
      }

      {subjects.length > 0 ?
      <Text style={styles.folderTip}>{t("点文件夹查看里面文件；长按可换图标或置顶；在文档详情页改「归属科目」可移动文件")}</Text> :
      null}

      <Pressable style={({ pressed }) => [styles.allLink, pressed && { opacity: 0.7 }]} onPress={() => router.push('/documents')}>
        <Ionicons name="documents-outline" size={15} color={colors.textMuted} />
        <Text style={styles.allLinkText}>{t("全部文档（含检索记录）")}</Text>
        <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
      </Pressable>

      <PersonalizeSheet
        visible={pickerFor !== null}
        onClose={() => setPickerFor(null)}
        mode="folder"
        previewTitle={pickerFor ?? ''}
        previewSubtitle={t("科目文件夹")}
        folderStyle={pickerFor ? folderStyle(pickerFor) : 'oat'}
        onFolderIcon={(style) => {
          if (pickerFor) setFolderIcon(pickerFor, style);
        }}
        pinned={pickerFor ? folderPinned(pickerFor) : false}
        onPinnedChange={(v) => {
          if (pickerFor) setFolderPinned(pickerFor, v);
        }}
        onReset={() => {
          if (pickerFor) resetFolder(pickerFor);
        }}
      />
    </Screen>);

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
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 6px 18px rgba(92, 78, 52, 0.05)'
  },
  folderBody: { flex: 1 },
  folderNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  folderName: { flexShrink: 1, fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  pinBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  pinBadgeText: { fontSize: 10, fontWeight: '800', color: colors.primaryDeep },
  folderMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  folderTip: { fontSize: fontSize.caption, color: colors.textMuted, lineHeight: 19, marginTop: spacing.xs },
  allLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.lg
  },
  allLinkText: { fontSize: fontSize.caption, color: colors.textMuted }
});