import { t } from "../../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import FolderIcon from '../../components/FolderIcon';
import PersonalizeSheet from '../../components/PersonalizeSheet';
import { useCustomization } from '../../components/CustomizationProvider';
import { Button, Empty, ErrorText, Loading, PageTitle, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { kindMeta } from '../../lib/docKind';
import { PALETTES } from '../../lib/customization';
import type { Library, LibraryDoc, LibrarySubject } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

export default function SubjectFolderScreen() {
  const router = useRouter();
  const { name } = useLocalSearchParams<{name: string;}>();
  const folderName = (name || '').trim();
  const {
    folderStyle,
    folderPinned,
    setFolderIcon,
    setFolderPinned,
    resetFolder,
    docMark,
    setDocMark,
    resetDocMark,
  } = useCustomization();
  const [group, setGroup] = useState<LibrarySubject | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [docPicker, setDocPicker] = useState<LibraryDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<Library>('/library');
      setGroup(res.subjects.find((s) => s.name === folderName) ?? null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载文件夹失败"));
    } finally {
      setLoading(false);
    }
  }, [folderName]);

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

  return (
    <Screen>
      <View style={styles.folderHead}>
        <Pressable
          onLongPress={() => setPickerOpen(true)}
          delayLongPress={350}
          accessibilityLabel={t("更换图标")}
          accessibilityHint={t("长按图标更换样式")}
          style={({ pressed }) => [styles.folderIconBtn, pressed && { opacity: 0.78 }]}
        >
          <FolderIcon size={54} variant={folderStyle(folderName)} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <PageTitle
            title={folderName || t("科目文件夹")}
            subtitle={
            group ? t("{0} 份学习资料 · {1} 组题目{2}", { 0:
              group.documents.length, 1: (group.decks ?? []).length, 2: group.dueCards > 0 ? t(" · {0} 张题到期", { 0: group.dueCards }) : '' }) : t("这个文件夹里还没有内容")

            }
          />
        </View>
      </View>

      <Pressable onPress={() => setPickerOpen(true)} hitSlop={8} style={styles.iconHintRow}>
        <Ionicons name="color-palette-outline" size={12} color={colors.textMuted} />
        <Text style={styles.iconHintText}>{folderPinned(folderName) ? t("已置顶 · 长按可换样式或置顶") : t("长按图标可换样式或置顶")}</Text>
      </Pressable>

      <Button
        label={folderName && folderName !== t("未分类") ? t("往「{0}」里导入材料", { 0: folderName }) : t("导入材料生成提纲")}
        onPress={() =>
        router.push({
          pathname: '/library/new',
          params: folderName && folderName !== t("未分类") ? { subject: folderName } : {}
        })
        }
        style={{ marginBottom: spacing.lg }}
      />

      <ErrorText message={error} />

      {!group || group.documents.length === 0 && (group.decks ?? []).length === 0 ?
      <Empty title={t("文件夹还是空的")} hint={t("导入材料生成提纲后，点进提纲即可一键生成思维导图、对比表、速记单、播客和讲解概览，题目也会自动归入本文件夹")} /> :

      <>
          <DocSection
          title={t("思维导图")}
          docs={group.documents.filter((d) => d.kind === 'mindmap')}
          empty={t("还没有思维导图，点进提纲在「AI 学习包工坊」一键生成")}
          onOpen={(id) => router.push(`/documents/${id}`)}
          onLongPressDoc={setDocPicker}
        />
          <DocSection
          title={t("学习提纲")}
          docs={group.documents.filter((d) => d.kind === 'outline' || d.kind === 'search')}
          empty={t("这个文件夹还没有提纲")}
          onOpen={(id) => router.push(`/documents/${id}`)}
          onLongPressDoc={setDocPicker}
        />
          <DocSection
          title={t("对比表与速记单")}
          docs={group.documents.filter((d) => d.kind === 'compare' || d.kind === 'cheatsheet')}
          empty={t("还没有对比表或速记单，点进源提纲即可生成并导出 Word/PDF")}
          onOpen={(id) => router.push(`/documents/${id}`)}
          onLongPressDoc={setDocPicker}
        />
          <DocSection
          title={t("音频与视频概览")}
          docs={group.documents.filter((d) => d.kind === 'podcast' || d.kind === 'video')}
          empty={t("还没有音频播客或讲解视频概览，点进源提纲生成后即可直接收听/播放")}
          onOpen={(id) => router.push(`/documents/${id}`)}
          onLongPressDoc={setDocPicker}
        />

          <Text style={styles.sectionTitle}>{t("题目（{0}）", { 0: (group.decks ?? []).length })}</Text>
          {(group.decks ?? []).length === 0 ?
        <Text style={styles.sectionEmpty}>{t("还没有从本文件夹提纲生成题目，点进一篇提纲选「从这篇出十道题」即可")}</Text> :

        (group.decks ?? []).map((deck) =>
        <Pressable
          key={deck.id}
          style={({ pressed }) => [styles.docCard, pressed && { backgroundColor: colors.surfaceAlt }]}
          onPress={() => router.push(`/deck/${deck.id}`)}
        >
                <View style={{ flex: 1 }}>
                  <View style={styles.deckTitleRow}>
                    <View style={styles.deckBadge}>
                      <Text style={styles.deckBadgeText}>{t("题目")}</Text>
                    </View>
                    <Text style={styles.deckTitle} numberOfLines={1}>{deck.title}</Text>
                  </View>
                  <Text style={styles.docMeta}>{t("{0}道题{1}{2}", { 0:
                deck.cardCount, 1:
                deck.accuracy !== null ? t(" · 正确率 {0}%", { 0: deck.accuracy }) : '', 2:
                deck.dueCards > 0 ? t(" · {0} 张到期", { 0: deck.dueCards }) : '' })}
            </Text>
                </View>
                <Text style={styles.docArrow}>›</Text>
              </Pressable>
        )
        }
        </>
      }

      <PersonalizeSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        mode="folder"
        previewTitle={folderName}
        previewSubtitle={t("科目文件夹")}
        folderStyle={folderStyle(folderName)}
        onFolderIcon={(style) => setFolderIcon(folderName, style)}
        pinned={folderPinned(folderName)}
        onPinnedChange={(v) => setFolderPinned(folderName, v)}
        onReset={() => resetFolder(folderName)}
      />

      <PersonalizeSheet
        visible={docPicker !== null}
        onClose={() => setDocPicker(null)}
        mode="doc"
        previewTitle={docPicker?.title ?? ''}
        previewSubtitle={docPicker ? kindMeta(docPicker.kind).label : undefined}
        docBadge={
          docPicker
            ? {
                label: kindMeta(docPicker.kind).short,
                bg: kindMeta(docPicker.kind).bg,
                color: kindMeta(docPicker.kind).color,
              }
            : undefined
        }
        docMark={docPicker ? docMark(docPicker.id) : {}}
        onDocMark={(patch) => {
          if (docPicker) setDocMark(docPicker.id, patch);
        }}
        pinned={docPicker ? Boolean(docMark(docPicker.id).pinned) : false}
        onPinnedChange={(v) => {
          if (docPicker) setDocMark(docPicker.id, { pinned: v });
        }}
        onReset={() => {
          if (docPicker) resetDocMark(docPicker.id);
        }}
      />
    </Screen>);

}

function DocSection({
  title,
  docs,
  empty,
  onOpen,
  onLongPressDoc,
}: {title: string;docs: LibraryDoc[];empty: string;onOpen: (id: string) => void;onLongPressDoc: (doc: LibraryDoc) => void;}) {
  const { docMark } = useCustomization();
  const sorted = [...docs].sort((a, b) => Number(Boolean(docMark(b.id).pinned)) - Number(Boolean(docMark(a.id).pinned)));
  return (
    <>
      <Text style={styles.sectionTitle}>
        {title}（{docs.length}）
      </Text>
      {docs.length === 0 ?
      <Text style={styles.sectionEmpty}>{empty}</Text> :

      sorted.map((doc) => <DocRow key={doc.id} doc={doc} onPress={() => onOpen(doc.id)} onLongPress={() => onLongPressDoc(doc)} />)
      }
    </>);

}

function DocRow({ doc, onPress, onLongPress }: {doc: LibraryDoc;onPress: () => void;onLongPress: () => void;}) {
  const mastery = doc.mastery;
  const meta = kindMeta(doc.kind);
  const isSource = doc.kind === 'outline' || doc.kind === 'search';
  const { docMark } = useCustomization();
  const mark = docMark(doc.id);
  const accent = mark.color ? PALETTES[mark.color] : null;
  return (
    <Pressable
      style={({ pressed }) => [
        styles.docCard,
        accent && { borderLeftWidth: 3, borderLeftColor: accent.main },
        pressed && { backgroundColor: colors.surfaceAlt },
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
    >
      <View style={[styles.kindBadge, { backgroundColor: meta.bg }]}>
        <Text style={[styles.kindBadgeText, { color: meta.color }]}>{meta.short}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.docTitleRow}>
          {mark.starred ? (
            <Ionicons name="star" size={13} color={accent ? accent.ink : PALETTES.butter.ink} />
          ) : null}
          <Text style={styles.docTitle} numberOfLines={2}>
            {doc.title}
          </Text>
          {mark.pinned ? (
            <View style={styles.pinMini}>
              <Text style={styles.pinMiniText}>{t("置顶")}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.docMeta}>{t("{0} 字 · {1}{2}{3}", { 0:
            doc.charCount, 1: isSource ? doc.cardCount > 0 ? t("{0} 道题", { 0: doc.cardCount }) : t("未出题") : meta.label, 2:
            doc.accuracy !== null ? t(" · 正确率 {0}%", { 0: doc.accuracy }) : '', 3:
            doc.dueCards > 0 ? t(" · {0} 张到期", { 0: doc.dueCards }) : '' })}
        </Text>
        {mastery !== null && isSource ?
        <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${mastery}%` }]} />
          </View> :
        null}
      </View>
      <Text style={styles.docArrow}>›</Text>
    </Pressable>);

}

const styles = StyleSheet.create({
    folderHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  folderIconBtn: { paddingVertical: 2 },
  iconHintRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: spacing.md, alignSelf: 'flex-start' },
  iconHintText: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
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
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04)'
  },
  sectionTitle: { fontSize: fontSize.title, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
  sectionEmpty: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 19 },
  deckTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  deckBadge: { backgroundColor: colors.successSoft, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  deckBadgeText: { fontSize: 10, fontWeight: '700', color: colors.success },
  deckTitle: { flex: 1, fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  kindBadge: { width: 40, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kindBadgeText: { fontSize: 11, fontWeight: '700' },
  docTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  docTitle: { flex: 1, fontSize: fontSize.body, fontWeight: '600', color: colors.text },
  pinMini: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 1,
  },
  pinMiniText: { fontSize: 9, fontWeight: '800', color: colors.primaryDeep },
  docMeta: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.primarySoft, marginTop: spacing.sm, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
  docArrow: { color: colors.textMuted, fontSize: 22, fontWeight: '300', marginLeft: spacing.sm }
});