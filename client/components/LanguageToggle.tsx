import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from './I18nProvider';
import { Segment } from './ui';
import { colors, fontSize, radius, spacing } from '../theme';

/** 设置页：两种语言的分段切换 */
export function LanguageSegment() {
  const { lang, setLang } = useI18n();
  return (
    <Segment
      options={[
        { key: 'zh' as const, label: '简体中文' },
        { key: 'en' as const, label: 'English' },
      ]}
      value={lang}
      onChange={setLang}
    />
  );
}

/** 登录/注册页右上角的小胶囊：不登录也能切界面语言 */
export function LanguagePill({ style }: { style?: object }) {
  const { lang, setLang } = useI18n();
  return (
    <View style={[styles.pill, style]}>
      {(['zh', 'en'] as const).map((code) => {
        const on = lang === code;
        return (
          <Pressable
            key={code}
            onPress={() => setLang(code)}
            hitSlop={6}
            style={({ pressed }) => [styles.item, on && styles.itemOn, pressed && !on && { opacity: 0.6 }]}
          >
            <Text style={[styles.text, on && styles.textOn]}>{code === 'zh' ? '中' : 'EN'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: 3,
    gap: 2,
  },
  item: { paddingHorizontal: 10, height: 26, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  itemOn: { backgroundColor: colors.primary },
  text: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  textOn: { color: '#FFFFFF' },
});