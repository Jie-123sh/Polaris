import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { FOLDER_ICON_STYLES, type FolderIconStyle } from '../lib/folderIcons';
import { t } from '../lib/i18n';
import { colors, fontSize, radius, spacing } from '../theme';
import FolderIcon from './FolderIcon';
import { Button } from './ui';

/** 长按文件夹图标后弹出的样式选择面板 */
export default function FolderIconPicker({
  visible,
  subject,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  subject: string;
  value: FolderIconStyle;
  onSelect: (style: FolderIconStyle) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("关闭")} />
        <View style={styles.sheet}>
          <View style={styles.headRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>{t("更换图标")}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {t("选择「{0}」的图标", { 0: subject })}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn} accessibilityLabel={t("关闭")}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {FOLDER_ICON_STYLES.map((item) => {
              const active = item.id === value;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onSelect(item.id)}
                  style={({ pressed }) => [styles.tile, active && styles.tileActive, pressed && { opacity: 0.78 }]}
                  accessibilityLabel={t(item.labelKey)}
                  accessibilityState={{ selected: active }}
                >
                  {active ? (
                    <View style={styles.check}>
                      <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                    </View>
                  ) : null}
                  <FolderIcon size={54} variant={item.id} />
                  <Text style={[styles.tileLabel, active && styles.tileLabelActive]} numberOfLines={1}>
                    {t(item.labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.hint}>{t("点一下即可更换，下次打开仍会保留")}</Text>
          <Button label={t("取消")} variant="soft" size="md" onPress={onClose} style={{ marginTop: spacing.md }} />
        </View>
      </View>
    </Modal>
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
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: spacing.lg,
    boxShadow: '0 12px 40px rgba(50, 45, 35, 0.18)',
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  title: { fontSize: fontSize.title, fontWeight: '800', color: colors.text },
  subtitle: { marginTop: 3, fontSize: fontSize.caption, color: colors.textMuted },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  grid: {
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
    paddingVertical: 12,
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
  hint: {
    marginTop: spacing.md,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
});