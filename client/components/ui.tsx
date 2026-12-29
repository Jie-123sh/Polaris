import { t } from "../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle } from
'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import AvatarFace from './Avatar';
import { useCustomization } from './CustomizationProvider';
import { usePreviewMode } from '../lib/previewMode';
import { colors, fontSize, radius, spacing } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** 页面最大宽度：手机端占满，电脑浏览器居中显示，不把卡片拉成一条 */
const CONTENT_MAX_WIDTH = 560;

export function Screen({ children, scroll = true, maxWidth, backdrop }: {children: ReactNode;scroll?: boolean;maxWidth?: number;backdrop?: ReactNode;}) {
  const { mobilePreview } = usePreviewMode();
  const body =
  <View
    style={[
    styles.screenInner,
    maxWidth !== undefined && { maxWidth },
    mobilePreview && styles.phoneFrame]
    }
  >
      {children}
    </View>;

  return (
    <SafeAreaView style={[styles.screen, mobilePreview && { backgroundColor: '#EDEBE4' }]} edges={['top', 'left', 'right']}>
      {backdrop}
      {scroll ?
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
          {body}
        </ScrollView> :

      body
      }
    </SafeAreaView>);

}

export function PageTitle({ title, subtitle }: {title?: string;subtitle?: string;}) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={!title ? { marginTop: 0, fontSize: 13, color: colors.textMuted, lineHeight: 19 } : styles.subtitle}>{subtitle}</Text> : null}
    </View>);

}

/* ------------------------------------------------------------------ */
/* Button：6 变体 × 4 尺寸，全站唯一按钮组件                           */
/* ------------------------------------------------------------------ */

export type ButtonVariant = 'primary' | 'soft' | 'outline' | 'text' | 'accent' | 'danger' | 'dangerSolid' | 'dangerText' | 'ghost';
export type ButtonSize = 'lg' | 'md' | 'sm' | 'xs';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}

const BUTTON_SIZES: Record<ButtonSize, {height: number;radius: number;fontSize: number;paddingH: number;icon: number;gap: number;}> = {
  lg: { height: 52, radius: radius.md, fontSize: 15, paddingH: 20, icon: 18, gap: 6 },
  md: { height: 48, radius: radius.md, fontSize: 15, paddingH: 18, icon: 17, gap: 6 },
  sm: { height: 36, radius: 12, fontSize: 13, paddingH: 12, icon: 15, gap: 5 },
  xs: { height: 30, radius: radius.sm, fontSize: 12, paddingH: 10, icon: 13, gap: 4 }
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading,
  disabled,
  icon,
  style
}: ButtonProps) {
  // ghost 是旧命名，等价于 soft
  const v = variant === 'ghost' ? 'soft' : variant;
  const isDisabled = disabled || loading;
  const sz = BUTTON_SIZES[size];
  const lightText = v === 'primary' || v === 'accent' || v === 'dangerSolid';
  const labelColor =
  v === 'primary' ?
  '#FFFFFF' :
  v === 'accent' ?
  '#FFFFFF' :
  v === 'dangerSolid' ?
  '#FFFFFF' :
  v === 'danger' || v === 'dangerText' ?
  colors.danger :
  v === 'soft' ?
  colors.primaryDeep :
  v === 'outline' || v === 'text' ?
  colors.primaryDeep :
  colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
      styles.button,
      {
        height: sz.height,
        borderRadius: sz.radius,
        paddingHorizontal: sz.paddingH
      },
      v === 'primary' && styles.buttonPrimary,
      v === 'soft' && { backgroundColor: colors.primarySoft },
      v === 'outline' && { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: 'transparent' },
      v === 'text' && { backgroundColor: 'transparent' },
      v === 'dangerText' && { backgroundColor: 'transparent' },
      v === 'accent' && styles.buttonAccent,
      v === 'danger' && { backgroundColor: colors.dangerSoft },
      v === 'dangerSolid' && { backgroundColor: colors.danger },
      pressed &&
      !isDisabled && {
        backgroundColor:
        v === 'primary' ?
        colors.primaryDeep :
        v === 'soft' ?
        colors.primaryPressed :
        v === 'outline' ?
        '#EFF4EB' :
        v === 'accent' ?
        colors.accentDeep :
        v === 'danger' ?
        '#F0D9D3' :
        v === 'dangerSolid' ?
        colors.dangerDeep :
        undefined,
        opacity: v === 'text' || v === 'dangerText' ? 0.55 : 1,
        transform: v === 'text' || v === 'dangerText' ? undefined : [{ scale: 0.985 }]
      },
      isDisabled && { opacity: 0.45, boxShadow: 'none' },
      style]
      }
    >
      {loading ?
      <ActivityIndicator color={lightText ? '#FFFFFF' : colors.primaryDeep} /> :

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sz.gap }}>
          {icon ? <Ionicons name={icon} size={sz.icon} color={labelColor} /> : null}
          <Text style={[{ fontSize: sz.fontSize, fontWeight: '700', color: labelColor, letterSpacing: 0.2 }]}>
            {label}
          </Text>
        </View>
      }
    </Pressable>);

}

/* ------------------------------------------------------------------ */
/* IconButton：暖白圆底细边图标按钮                                      */
/* ------------------------------------------------------------------ */

export function IconButton({
  icon,
  onPress,
  size = 38,
  tone = 'default',
  accessibilityLabel,
  style,
  iconColor








}: {icon: IconName;onPress: () => void;size?: number;tone?: 'default' | 'primary' | 'soft' | 'plain';accessibilityLabel?: string;style?: StyleProp<ViewStyle>;iconColor?: string;}) {
  const bg = tone === 'primary' ? colors.primary : tone === 'soft' ? colors.primarySoft : tone === 'plain' ? 'transparent' : colors.surface;
  const color = iconColor ?? (tone === 'primary' ? '#FFFFFF' : tone === 'soft' ? colors.primaryDeep : colors.text);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
      {
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: tone === 'default' ? 1 : 0,
        borderColor: colors.border
      },
      tone === 'primary' && { boxShadow: '0 4px 12px rgba(126, 155, 121, 0.30)' },
      pressed && { opacity: 0.72, transform: [{ scale: 0.96 }] },
      style]
      }
    >
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={color} />
    </Pressable>);

}

/* ------------------------------------------------------------------ */
/* Chip：单选/多选/过滤标签，选中态全站统一浅绿底 + 绿边 + 深绿字        */
/* ------------------------------------------------------------------ */

export function Chip({
  label,
  active,
  onPress,
  icon,
  style,
  textStyle,
  disabled








}: {label: string;active?: boolean;onPress?: () => void;icon?: IconName;style?: StyleProp<ViewStyle>;textStyle?: StyleProp<TextStyle>;disabled?: boolean;}) {
  const content =
  <>
      {icon ? <Ionicons name={icon} size={13} color={active ? colors.primaryDeep : colors.textMuted} /> : null}
      <Text
      style={[
      styles.chipText,
      active && { color: colors.primaryDeep, fontWeight: '700' },
      textStyle]
      }
      numberOfLines={1}
    >
        {label}
      </Text>
    </>;

  const base: StyleProp<ViewStyle> = [
  styles.chip,
  active && styles.chipActive,
  style];

  if (!onPress) {
    return <View style={base}>{content}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
      base,
      pressed && { backgroundColor: active ? colors.primaryPressed : colors.surfaceAlt },
      disabled && { opacity: 0.45 }]
      }
    >
      {content}
    </Pressable>);

}

/* ------------------------------------------------------------------ */
/* Segment：分段切换器（米白槽 + 白色激活块）                             */
/* ------------------------------------------------------------------ */

export function Segment<T extends string>({
  options,
  value,
  onChange,
  style





}: {options: {key: T;label: string;}[];value: T;onChange: (key: T) => void;style?: StyleProp<ViewStyle>;}) {
  return (
    <View style={[styles.segment, style]}>
      {options.map((opt) => {
        const on = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={({ pressed }) => [
            styles.segmentItem,
            on && styles.segmentItemOn,
            pressed && !on && { opacity: 0.7 }]
            }
          >
            <Text style={[styles.segmentText, on && { color: colors.primaryDeep, fontWeight: '700' }]} numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>);

      })}
    </View>);

}

/* ------------------------------------------------------------------ */
/* Fab：圆形鼠尾草绿悬浮主按钮                                          */
/* ------------------------------------------------------------------ */

export function Fab({
  icon,
  onPress,
  accessibilityLabel,
  style





}: {icon: IconName;onPress: () => void;accessibilityLabel?: string;style?: StyleProp<ViewStyle>;}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
      styles.fab,
      pressed && { backgroundColor: colors.primaryDeep, transform: [{ scale: 0.96 }] },
      style]
      }
    >
      <Ionicons name={icon} size={24} color="#FFFFFF" />
    </Pressable>);

}

/* ------------------------------------------------------------------ */
/* LinkButton：文字 + › 的行内链接按钮                                   */
/* ------------------------------------------------------------------ */

export function LinkButton({
  label,
  onPress,
  style,
  color = colors.primaryDeep,
  showArrow = true






}: {label: string;onPress: () => void;style?: StyleProp<ViewStyle>;color?: string;showArrow?: boolean;}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
      { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
      pressed && { opacity: 0.6 },
      style]
      }
    >
      <Text style={{ fontSize: 14, fontWeight: '600', color }}>{label}</Text>
      {showArrow ? <Ionicons name="chevron-forward" size={14} color={color} /> : null}
    </Pressable>);

}

/* ------------------------------------------------------------------ */
/* PressableCard：整卡可点，按压变暖底                                    */
/* ------------------------------------------------------------------ */

export function PressableCard({
  children,
  onPress,
  style




}: {children: ReactNode;onPress: () => void;style?: StyleProp<ViewStyle>;}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
      styles.card,
      pressed && { backgroundColor: colors.surfaceAlt, transform: [{ scale: 0.995 }] },
      style]
      }
    >
      {children}
    </Pressable>);

}

interface FieldProps extends TextInputProps {
  label: string;
}

export function Field({ label, style, multiline, onFocus, onBlur, ...props }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        {...props}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, multiline && styles.inputMultiline, focused && styles.inputFocused, style]}
      />
    </View>);

}

/** 卡片：暖白底 + 1px 细边 + 很淡的暖棕投影，统一所有列表项 */
export function CardBox({ children, style }: {children: ReactNode;style?: ViewStyle;}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Empty({
  title,
  hint,
  icon = 'sparkles-outline'




}: {title: string;hint?: string;icon?: IconName;}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
    </View>);

}

export function Loading({ label = t("加载中…") }: {label?: string;}) {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={colors.primary} />
      <Text style={[styles.emptyHint, { marginTop: spacing.sm }]}>{label}</Text>
    </View>);

}

export function ErrorText({ message }: {message: string | null;}) {
  if (!message) return null;
  return (
    <View style={styles.errorBox}>
      <Ionicons name="alert-circle-outline" size={16} color={colors.danger} style={{ marginTop: 1 }} />
      <Text style={styles.errorText}>{message}</Text>
    </View>);

}

/** 左上角个人头像，点开个人信息 */
export function Avatar({ size = 40 }: {size?: number;}) {
  const router = useRouter();
  const { user } = useAuth();
  const { avatarPreset } = useCustomization();
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      hitSlop={8}
      accessibilityLabel={t("个人信息")}
      style={({ pressed }) => [
      styles.avatar,
      { width: size, height: size, borderRadius: size / 2 },
      pressed && { opacity: 0.8 }]
      }
    >
      <AvatarFace size={size} preset={avatarPreset} name={user?.nickname ?? ''} />
    </Pressable>);

}

/** 右上角只留设置（齿轮图标按钮） */
export function TopActions() {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push('/settings')}
      hitSlop={8}
      accessibilityLabel={t("设置")}
      style={({ pressed }) => [styles.topAction, pressed && { backgroundColor: colors.surfaceAlt }]}
    >
      <Ionicons name="settings-outline" size={19} color={colors.text} />
    </Pressable>);

}

/** 页头：左上头像 → 个人信息，右侧设置 */
export function PageHeader({ title, subtitle }: {title: string;subtitle?: string;}) {
  return (
    <View style={styles.pageHeader}>
      <Avatar />
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ?
        <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text> :
        null}
      </View>
      <TopActions />
    </View>);

}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, paddingBottom: 96, alignItems: 'center' },
  screenInner: {
    flex: 1,
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg
  },
  phoneFrame: {
    maxWidth: 430,
    backgroundColor: colors.bg,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border
  },
  title: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text, letterSpacing: -0.3, lineHeight: 28 },
  subtitle: { marginTop: 3, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  button: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
    boxShadow: '0 6px 16px rgba(126, 155, 121, 0.28)'
  },
  buttonAccent: {
    backgroundColor: colors.accent,
    boxShadow: '0 4px 12px rgba(184, 165, 138, 0.26)'
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1.5,
    borderColor: colors.primary
  },
  chipText: { fontSize: 13, color: colors.text, fontWeight: '500' },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 3,
    gap: 3
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  segmentItemOn: {
    backgroundColor: colors.surface,
    boxShadow: '0 1px 3px rgba(92, 78, 52, 0.10)'
  },
  segmentText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 16px rgba(126, 155, 121, 0.36)'
  },
  fieldLabel: { fontSize: fontSize.caption, color: colors.text, fontWeight: '600', marginBottom: 6 },
  input: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    fontSize: fontSize.body,
    color: colors.text
  },
  inputMultiline: { minHeight: 120, textAlignVertical: 'top' },
  inputFocused: {
    borderColor: colors.primary,
    boxShadow: '0 0 0 3px rgba(126, 155, 121, 0.16)'
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 6px 18px rgba(92, 78, 52, 0.05)'
  },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md
  },
  emptyTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  emptyHint: {
    marginTop: 6,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 300
  },
  errorBox: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    alignItems: 'flex-start'
  },
  errorText: { flex: 1, color: colors.danger, fontSize: fontSize.caption, lineHeight: 18 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  avatar: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 10px rgba(126, 155, 121, 0.30)'
  },
  avatarText: { color: '#FFFFFF', fontWeight: '800' },
  topAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  }
});