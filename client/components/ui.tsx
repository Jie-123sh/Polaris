import Ionicons from '@expo/vector-icons/Ionicons';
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
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import { usePreviewMode } from '../lib/previewMode';
import { colors, fontSize, radius, spacing } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** 页面最大宽度：手机端占满，电脑浏览器居中显示，不把卡片拉成一条 */
const CONTENT_MAX_WIDTH = 560;

export function Screen({ children, scroll = true, maxWidth }: { children: ReactNode; scroll?: boolean; maxWidth?: number }) {
  const { mobilePreview } = usePreviewMode();
  const body = (
    <View
      style={[
        styles.screenInner,
        maxWidth !== undefined && { maxWidth },
        mobilePreview && styles.phoneFrame,
      ]}
    >
      {children}
    </View>
  );
  return (
    <SafeAreaView style={[styles.screen, mobilePreview && { backgroundColor: '#E2E8F0' }]} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

export function Button({ label, onPress, variant = 'primary', loading, disabled, style }: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'danger' && styles.buttonDanger,
        isDisabled && { opacity: 0.5 },
        pressed && !isDisabled && { opacity: 0.86, transform: [{ scale: 0.99 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#fff' : colors.primary} />
      ) : (
        <Text
          style={[
            styles.buttonLabel,
            variant === 'primary' && { color: '#fff' },
            variant === 'ghost' && { color: colors.primary },
            variant === 'danger' && { color: colors.danger },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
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
        placeholderTextColor="#9AA1B1"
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
    </View>
  );
}

/** 卡片：白底 + 1px 细边 + 很淡的投影，统一所有列表项 */
export function CardBox({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Empty({
  title,
  hint,
  icon = 'sparkles-outline',
}: {
  title: string;
  hint?: string;
  icon?: IconName;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
    </View>
  );
}

export function Loading({ label = '加载中…' }: { label?: string }) {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={colors.primary} />
      <Text style={[styles.emptyHint, { marginTop: spacing.sm }]}>{label}</Text>
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.errorBox}>
      <Ionicons name="alert-circle-outline" size={16} color={colors.danger} style={{ marginTop: 1 }} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

/** 左上角个人头像，点开个人信息 */
export function Avatar({ size = 40 }: { size?: number }) {
  const router = useRouter();
  const { user } = useAuth();
  const initial = (user?.nickname ?? '?').trim().slice(0, 1).toUpperCase() || '?';
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      hitSlop={8}
      style={({ pressed }) => [
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.42) }]}>{initial}</Text>
    </Pressable>
  );
}

/** 右上角只留设置（齿轮图标按钮） */
export function TopActions() {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push('/settings')}
      hitSlop={8}
      accessibilityLabel="设置"
      style={({ pressed }) => [styles.topAction, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name="settings-outline" size={19} color={colors.text} />
    </Pressable>
  );
}

/** 页头：左上头像 → 个人信息，右侧设置 */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.pageHeader}>
      <Avatar />
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <TopActions />
    </View>
  );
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
    paddingTop: spacing.lg,
  },
  phoneFrame: {
    maxWidth: 430,
    backgroundColor: colors.bg,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#CBD5E1',
  },
  title: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text, letterSpacing: -0.3, lineHeight: 28 },
  subtitle: { marginTop: 3, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  button: {
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
    boxShadow: '0 6px 16px rgba(47, 91, 234, 0.24)',
  },
  buttonGhost: { backgroundColor: colors.primarySoft },
  buttonDanger: { backgroundColor: colors.dangerSoft },
  buttonLabel: { fontSize: fontSize.body, fontWeight: '700', letterSpacing: 0.2 },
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
    color: colors.text,
  },
  inputMultiline: { minHeight: 120, textAlignVertical: 'top' },
  inputFocused: {
    borderColor: colors.primary,
    boxShadow: '0 0 0 3px rgba(47, 91, 234, 0.12)',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    boxShadow: '0 1px 2px rgba(18, 23, 42, 0.04), 0 6px 18px rgba(18, 23, 42, 0.04)',
  },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  emptyHint: {
    marginTop: 6,
    fontSize: fontSize.caption,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 300,
  },
  errorBox: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    alignItems: 'flex-start',
  },
  errorText: { flex: 1, color: colors.danger, fontSize: fontSize.caption, lineHeight: 18 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  avatar: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 10px rgba(47, 91, 234, 0.28)',
  },
  avatarText: { color: '#fff', fontWeight: '800' },
  topAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
