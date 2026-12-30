import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { speechLangFor, t } from '../lib/i18n';
import { markdownToSpeechText, splitForSpeech } from '../lib/readAloud';
import { colors, radius, spacing } from '../theme';

const RATES = [1, 1.25, 1.5, 2] as const;

function speechSupported(): boolean {
  if (typeof Speech.speak !== 'function') return false;
  if (Platform.OS === 'web') {
    return typeof globalThis !== 'undefined' && 'speechSynthesis' in globalThis;
  }
  return true;
}

/** 提纲朗读条：播放 / 暂停 / 倍速，按段朗读并自动识别中英文语音 */
export default function ReadAloudBar({ markdown }: { markdown: string }) {
  const chunks = useMemo(() => splitForSpeech(markdownToSpeechText(markdown)), [markdown]);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [index, setIndex] = useState(0);
  const [rateIdx, setRateIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef(0);

  const rate = RATES[rateIdx]!;

  // 切换文档（例如中英文转换后重新加载）或离开页面时停止朗读
  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      void Speech.stop();
    };
  }, []);

  useEffect(() => {
    sessionRef.current += 1;
    void Speech.stop();
    setPlaying(false);
    setPaused(false);
    setDone(false);
    setIndex(0);
    setError(null);
  }, [markdown]);

  const speakIndex = (i: number, rateOverride?: number) => {
    const r = rateOverride ?? rate;
    if (!speechSupported()) {
      setError(t('朗读失败：设备不支持或语音服务不可用，请检查系统语音设置后重试'));
      return;
    }
    if (i >= chunks.length) {
      setPlaying(false);
      setPaused(false);
      setDone(true);
      setIndex(0);
      return;
    }
    const chunk = chunks[i]!;
    const my = ++sessionRef.current;
    setIndex(i);
    setPlaying(true);
    setPaused(false);
    setDone(false);
    setError(null);

    void Speech.stop();
    try {
      Speech.speak(chunk, {
        language: speechLangFor(chunk),
        rate: r,
        pitch: 1.0,
        onDone: () => {
          if (sessionRef.current !== my) return;
          if (i + 1 < chunks.length) speakIndex(i + 1, r);
          else {
            setPlaying(false);
            setPaused(false);
            setDone(true);
            setIndex(0);
          }
        },
        onError: () => {
          if (sessionRef.current !== my) return;
          setPlaying(false);
          setPaused(false);
          setError(t('朗读失败：设备不支持或语音服务不可用，请检查系统语音设置后重试'));
        }
      });
    } catch {
      if (sessionRef.current === my) {
        setPlaying(false);
        setError(t('朗读失败：设备不支持或语音服务不可用，请检查系统语音设置后重试'));
      }
    }
  };

  const togglePlay = () => {
    if (chunks.length === 0) {
      setError(t('暂无可朗读内容'));
      return;
    }
    if (playing) {
      sessionRef.current += 1;
      void Speech.stop();
      setPlaying(false);
      setPaused(true);
      return;
    }
    // 暂停后从当前段继续；读完后重读则从头开始
    const startAt = paused ? Math.min(index, chunks.length - 1) : 0;
    speakIndex(startAt);
  };

  const cycleRate = () => {
    const nextIdx = (rateIdx + 1) % RATES.length;
    const nextRate = RATES[nextIdx]!;
    setRateIdx(nextIdx);
    if (playing) {
      // 倍速即时生效：从当前段用新倍速重播
      sessionRef.current += 1;
      speakIndex(index, nextRate);
    } else {
      setDone(false);
    }
  };

  const progressPct = chunks.length > 0 && (playing || paused) ? Math.min(100, ((index + (playing ? 0.5 : 1)) / chunks.length) * 100) : 0;

  const statusText = error
    ? error
    : chunks.length === 0
      ? t('暂无可朗读内容')
      : playing
        ? t('正在朗读 第 {0} / {1} 段', { 0: index + 1, 1: chunks.length })
        : paused
          ? t('已暂停 · 点播放从当前段继续')
          : done
            ? t('朗读完成')
            : t('边听边看，支持暂停与倍速');

  return (
    <View style={[styles.bar, error ? styles.barError : null]}>
      <View style={styles.topRow}>
        <View style={styles.iconBadge}>
          <Ionicons name="volume-high-outline" size={18} color={colors.primaryDeep} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{t('朗读提纲')}</Text>
          <Text style={[styles.status, error ? styles.statusError : null]} numberOfLines={2}>
            {statusText}
          </Text>
        </View>
        <Pressable
          onPress={togglePlay}
          accessibilityRole="button"
          accessibilityLabel={playing ? t('暂停') : t('播放')}
          style={({ pressed }) => [styles.playBtn, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={19} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={cycleRate}
          accessibilityRole="button"
          accessibilityLabel={t('倍速')}
          style={({ pressed }) => [styles.rateBtn, playing && styles.rateBtnActive, pressed && { opacity: 0.8 }]}
        >
          <Text style={[styles.rateText, playing && { color: colors.primaryDeep }]}>{rate}x</Text>
        </Pressable>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progressPct}%` as `${number}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.05)'
  },
  barError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: { fontSize: 14, fontWeight: '800', color: colors.text },
  status: { marginTop: 2, fontSize: 11, color: colors.textMuted, lineHeight: 16 },
  statusError: { color: colors.danger },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rateBtn: {
    minWidth: 50,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rateBtnActive: { backgroundColor: colors.primaryPressed },
  rateText: { fontSize: 12, fontWeight: '800', color: colors.primaryDeep },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.primary }
});