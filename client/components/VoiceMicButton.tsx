import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { t } from '../lib/i18n';
import type { VoicePhase } from '../lib/voiceInput';
import { colors } from '../theme';

/** 麦克风按钮：待机显示麦克风，录音中变实心停止键，请求权限 / 转写中显示转圈 */
export default function VoiceMicButton({
  phase,
  onPress,
  size = 34
}: {
  phase: VoicePhase;
  onPress: () => void;
  size?: number;
}) {
  const listening = phase === 'listening';
  const busy = phase === 'requesting' || phase === 'transcribing';
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={listening ? t('停止录音') : t('语音输入')}
      accessibilityState={{ busy, disabled: busy }}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        listening && styles.btnListening,
        busy && { opacity: 0.65 },
        pressed && { opacity: 0.7 }
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.primaryDeep} />
      ) : (
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={listening ? 'stop' : 'mic-outline'} size={listening ? 16 : 18} color={listening ? '#FFFFFF' : colors.primaryDeep} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnListening: { backgroundColor: colors.danger }
});