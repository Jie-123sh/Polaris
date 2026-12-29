import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import {
  AVATAR_PRESETS,
  DECK_ICON_STYLES,
  PALETTES,
  PALETTE_IDS,
  type AvatarPresetId,
  type DeckIconStyle,
  type DocMark,
  type PaletteId,
} from '../lib/customization';
import { t } from '../lib/i18n';
import { FOLDER_ICON_STYLES, type FolderIconStyle } from '../lib/folderIcons';
import { colors, fontSize, radius, spacing } from '../theme';
import Avatar from './Avatar';
import DeckIcon from './DeckIcon';
import FolderIcon from './FolderIcon';
import { Button } from './ui';

export type PersonalizeMode = 'folder' | 'deck' | 'doc' | 'avatar';

interface PersonalizeSheetProps {
  visible: boolean;
  onClose: () => void;
  mode: PersonalizeMode;
  previewTitle: string;
  previewSubtitle?: string;
  // folder
  folderStyle?: FolderIconStyle;
  onFolderIcon?: (style: FolderIconStyle) => void;
  // deck
  deckIcon?: DeckIconStyle;
  deckColor?: PaletteId;
  onDeckIcon?: (icon: DeckIconStyle) => void;
  onDeckColor?: (color: PaletteId) => void;
  renameValue?: string;
  onRename?: (next: string) => Promise<void> | void;
  // doc
  docBadge?: { label: string; bg: string; color: string };
  docMark?: DocMark;
  onDocMark?: (patch: Partial<DocMark>) => void;
  // avatar
  avatarPreset?: AvatarPresetId;
  avatarName?: string;
  onAvatar?: (preset: AvatarPresetId) => void;
  // common
  pinned?: boolean;
  onPinnedChange?: (pinned: boolean) => void;
  onReset?: () => void;
}

/** 全站长按个性化面板：图标 / 主题色 / 星标置顶 / 头像 / 重命名，点选即保存 */
export default function PersonalizeSheet({
  visible,
  onClose,
  mode,
  previewTitle,
  previewSubtitle,
  folderStyle,
  onFolderIcon,
  deckIcon,
  deckColor,
  onDeckIcon,
  onDeckColor,
  renameValue,
  onRename,
  docBadge,
  docMark,
  onDocMark,
  avatarPreset,
  avatarName,
  onAvatar,
  pinned = false,
  onPinnedChange,
  onReset,
}: PersonalizeSheetProps) {
  const [draftName, setDraftName] = useState(renameValue ?? previewTitle);
  const [renameBusy, setRenameBusy] = useState(false);

  useEffect(() => {
    if (visible) setDraftName(renameValue ?? previewTitle);
  }, [visible, renameValue, previewTitle]);

  const submitRename = async () => {
    if (!onRename || renameBusy) return;
    const next = draftName.trim();
    if (!next || next === previewTitle) return;
    setRenameBusy(true);
    try {
      await onRename(next);
    } finally {
      setRenameBusy(false);
    }
  };

  const mark = docMark ?? {};
  const selectedPalette = mark.color ? PALETTES[mark.color] : null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("关闭")} />
        <View style={styles.sheet}>
          <View style={styles.headRow}>
            <View style={styles.previewBox}>
              {mode === 'folder' ? <FolderIcon size={56} variant={folderStyle ?? 'oat'} /> : null}
              {mode === 'deck' ? <DeckIcon size={50} icon={deckIcon ?? 'stack'} color={deckColor ?? 'oat'} /> : null}
              {mode === 'doc' ? (
                <View
                  style={[
                    styles.docPreview,
                    {
                      backgroundColor: selectedPalette ? selectedPalette.soft : docBadge?.bg ?? colors.primarySoft,
                      borderColor: selectedPalette ? selectedPalette.main : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.docPreviewText,
                      { color: selectedPalette ? selectedPalette.ink : docBadge?.color ?? colors.primaryDeep },
                    ]}
                  >
                    {docBadge?.label ?? t("文档")}
                  </Text>
                </View>
              ) : null}
              {mode === 'avatar' ? (
                <Avatar size={56} preset={avatarPreset ?? 'initial'} name={avatarName ?? ''} />
              ) : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>{t("个性化")}</Text>
              <Text style={styles.previewTitle} numberOfLines={1}>
                {previewTitle}
              </Text>
              {previewSubtitle ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {previewSubtitle}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn} accessibilityLabel={t("关闭")}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {mode === 'folder' ? (
              <>
                <Text style={styles.sectionLabel}>{t("图标")}</Text>
                <View style={styles.iconGrid}>
                  {FOLDER_ICON_STYLES.map((item) => {
                    const active = (folderStyle ?? 'oat') === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => onFolderIcon?.(item.id)}
                        style={({ pressed }) => [styles.tile, active && styles.tileActive, pressed && { opacity: 0.78 }]}
                        accessibilityLabel={t(item.labelKey)}
                        accessibilityState={{ selected: active }}
                      >
                        {active ? (
                          <View style={styles.check}>
                            <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                          </View>
                        ) : null}
                        <FolderIcon size={50} variant={item.id} />
                        <Text style={[styles.tileLabel, active && styles.tileLabelActive]} numberOfLines={1}>
                          {t(item.labelKey)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            {mode === 'deck' ? (
              <>
                <Text style={styles.sectionLabel}>{t("图标")}</Text>
                <View style={styles.iconGrid}>
                  {DECK_ICON_STYLES.map((item) => {
                    const active = (deckIcon ?? 'stack') === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => onDeckIcon?.(item.id)}
                        style={({ pressed }) => [styles.tile, active && styles.tileActive, pressed && { opacity: 0.78 }]}
                        accessibilityLabel={t(item.labelKey)}
                        accessibilityState={{ selected: active }}
                      >
                        {active ? (
                          <View style={styles.check}>
                            <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                          </View>
                        ) : null}
                        <DeckIcon size={42} icon={item.id} color={deckColor ?? 'oat'} />
                        <Text style={[styles.tileLabel, active && styles.tileLabelActive]} numberOfLines={1}>
                          {t(item.labelKey)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>{t("主题色")}</Text>
                <ColorSwatches value={deckColor ?? 'oat'} onSelect={(c) => onDeckColor?.(c)} />
              </>
            ) : null}

            {mode === 'doc' ? (
              <>
                <Text style={styles.sectionLabel}>{t("标签色")}</Text>
                <ColorSwatches value={mark.color} onSelect={(c) => onDocMark?.({ color: c })} />
              </>
            ) : null}

            {mode === 'avatar' ? (
              <>
                <Text style={styles.sectionLabel}>{t("头像")}</Text>
                <View style={styles.avatarGrid}>
                  {AVATAR_PRESETS.map((item) => {
                    const active = (avatarPreset ?? 'initial') === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => onAvatar?.(item.id)}
                        style={({ pressed }) => [styles.avatarTile, active && styles.tileActive, pressed && { opacity: 0.78 }]}
                        accessibilityLabel={t(item.labelKey)}
                        accessibilityState={{ selected: active }}
                      >
                        {active ? (
                          <View style={styles.avatarCheck}>
                            <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                          </View>
                        ) : null}
                        <Avatar size={44} preset={item.id} name={avatarName ?? ''} />
                        <Text style={[styles.tileLabel, active && styles.tileLabelActive]} numberOfLines={1}>
                          {t(item.labelKey)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            {mode === 'deck' && onRename ? (
              <>
                <Text style={styles.sectionLabel}>{t("卡组名称")}</Text>
                <View style={styles.renameRow}>
                  <TextInput
                    value={draftName}
                    onChangeText={setDraftName}
                    placeholder={t("卡组名称")}
                    placeholderTextColor={colors.textMuted}
                    maxLength={120}
                    style={styles.renameInput}
                    onSubmitEditing={submitRename}
                    returnKeyType="done"
                  />
                  <Button
                    label={t("保存名称")}
                    size="sm"
                    variant="soft"
                    loading={renameBusy}
                    onPress={submitRename}
                  />
                </View>
              </>
            ) : null}

            {onPinnedChange || (mode === 'doc' && onDocMark) ? (
              <View style={styles.toggles}>
                {mode === 'doc' && onDocMark ? (
                  <View style={styles.toggleRow}>
                    <View style={styles.toggleInfo}>
                      <View style={styles.toggleLabelRow}>
                        <Ionicons name="star" size={15} color={PALETTES.butter.ink} />
                        <Text style={styles.toggleLabel}>{t("星标收藏")}</Text>
                      </View>
                      <Text style={styles.toggleDesc}>{t("点亮星标，方便快速找到")}</Text>
                    </View>
                    <Switch
                      value={Boolean(mark.starred)}
                      onValueChange={(v) => onDocMark({ starred: v })}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ) : null}
                {onPinnedChange ? (
                  <View style={styles.toggleRow}>
                    <View style={styles.toggleInfo}>
                      <View style={styles.toggleLabelRow}>
                        <Ionicons name="pin" size={15} color={colors.primaryDeep} />
                        <Text style={styles.toggleLabel}>{t("置顶显示")}</Text>
                      </View>
                      <Text style={styles.toggleDesc}>{t("排在列表最前面")}</Text>
                    </View>
                    <Switch
                      value={pinned}
                      onValueChange={onPinnedChange}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            <Text style={styles.syncHint}>{t("点一下立即生效，并同步到你的账号")}</Text>
          </ScrollView>

          <View style={styles.footer}>
            {onReset ? (
              <Button label={t("恢复默认")} variant="soft" onPress={onReset} style={{ flex: 1 }} />
            ) : null}
            <Button label={t("完成")} onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ColorSwatches({
  value,
  onSelect,
}: {
  value?: PaletteId;
  onSelect: (color: PaletteId) => void;
}) {
  return (
    <View style={styles.swatchRow}>
      {PALETTE_IDS.map((id) => {
        const p = PALETTES[id];
        const active = value === id;
        return (
          <Pressable
            key={id}
            onPress={() => onSelect(id)}
            style={({ pressed }) => [styles.swatchItem, pressed && { opacity: 0.75 }]}
            accessibilityLabel={t(p.shortKey)}
            accessibilityState={{ selected: active }}
          >
            <View
              style={[
                styles.swatchCircle,
                { backgroundColor: p.main, borderColor: active ? p.ink : p.border },
                active && styles.swatchCircleActive,
              ]}
            >
              {active ? <Ionicons name="checkmark" size={15} color={p.ink} /> : null}
            </View>
            <Text style={[styles.swatchLabel, active && { color: p.ink, fontWeight: '800' }]} numberOfLines={1}>
              {t(p.shortKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(40, 38, 34, 0.38)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: spacing.lg,
    boxShadow: '0 12px 40px rgba(50, 45, 35, 0.18)',
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  previewBox: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docPreview: {
    width: 52,
    height: 52,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docPreviewText: { fontSize: 12, fontWeight: '800' },
  title: { fontSize: fontSize.caption, color: colors.textMuted, fontWeight: '700' },
  previewTitle: { marginTop: 2, fontSize: fontSize.title, fontWeight: '800', color: colors.text },
  subtitle: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  body: { marginTop: spacing.xs, flexShrink: 1 },
  sectionLabel: {
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    fontSize: fontSize.caption,
    fontWeight: '800',
    color: colors.textMuted,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  tile: {
    width: '31%',
    minWidth: 92,
    alignItems: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.bg,
  },
  tileActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  tileLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  tileLabelActive: { color: colors.primaryDeep, fontWeight: '800' },
  swatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: spacing.xs,
  },
  swatchItem: { flex: 1, alignItems: 'center', gap: 5 },
  swatchCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchCircleActive: { borderWidth: 2.5 },
  swatchLabel: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  avatarTile: {
    width: '22%',
    minWidth: 70,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.bg,
  },
  avatarCheck: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  renameInput: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.text,
  },
  toggles: {
    marginTop: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 11,
  },
  toggleInfo: { flex: 1, minWidth: 0 },
  toggleLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toggleLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  toggleDesc: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  syncHint: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  footer: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
});