import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { colors, radius, spacing } from '../theme';

interface Slide {
  heading: string;
  points: string[];
  narration: string;
}

export function parseSlides(markdown: string): Slide[] {
  const slides: Slide[] = [];
  let cur: Slide | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const h = line.match(/^##\s+(?:\d+\.\s*)?(.+)$/);
    if (h) {
      if (cur) slides.push(cur);
      cur = { heading: h[1]!.trim(), points: [], narration: '' };
      continue;
    }
    if (!cur) continue;
    const b = line.match(/^\s*[-*+]\s+(.+)$/);
    if (b) cur.points.push(b[1]!.trim());
    const q = line.match(/^>\s*(?:旁白[:：]\s*)?(.+)$/);
    if (q) cur.narration = (cur.narration ? `${cur.narration} ` : '') + q[1]!.trim();
  }
  if (cur) slides.push(cur);
  return slides;
}

export default function VideoOverviewPlayer({ markdown }: { markdown: string }) {
  const slides = useMemo(() => parseSlides(markdown), [markdown]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const sessionRef = useRef(0);

  const currentSlide = slides[Math.min(index, Math.max(0, slides.length - 1))];

  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      void Speech.stop();
    };
  }, []);

  const playPage = useCallback(
    (i: number, r: number, isMuted: boolean) => {
      if (i >= slides.length) {
        setPlaying(false);
        setIndex(Math.max(0, slides.length - 1));
        return;
      }
      const mySession = ++sessionRef.current;
      setIndex(i);
      setPlaying(true);
      void Speech.stop();
      const text = slides[i]!.narration || `${slides[i]!.heading}。${slides[i]!.points.join('。')}`;
      if (isMuted) {
        setTimeout(() => {
          if (sessionRef.current === mySession) playPage(i + 1, r, isMuted);
        }, Math.max(3500, text.length * 140));
        return;
      }
      Speech.speak(text, {
        language: 'zh-CN',
        rate: 0.96 * r,
        pitch: 1.02,
        onDone: () => {
          if (sessionRef.current !== mySession) return;
          // 页与页之间留 0.7 秒呼吸感，模拟真实视频切换
          setTimeout(() => {
            if (sessionRef.current === mySession) playPage(i + 1, r, isMuted);
          }, 700);
        },
        onError: () => {
          if (sessionRef.current !== mySession) return;
          setTimeout(() => {
            if (sessionRef.current === mySession) playPage(i + 1, r, isMuted);
          }, 2500);
        },
      });
    },
    [slides],
  );

  const togglePlay = () => {
    if (playing) {
      sessionRef.current += 1;
      setPlaying(false);
      void Speech.stop();
    } else {
      playPage(index, rate, muted);
    }
  };

  const jump = (next: number) => {
    const clamped = Math.max(0, Math.min(slides.length - 1, next));
    if (playing) playPage(clamped, rate, muted);
    else {
      sessionRef.current += 1;
      void Speech.stop();
      setIndex(clamped);
    }
  };

  const totalChars = slides.reduce((s, x) => s + x.narration.length, 0);
  const estSec = Math.max(1, Math.round(totalChars / 4.6));

  return (
    <View style={styles.wrap}>
      {/* 视频舞台 */}
      <View style={styles.playerBox}>
        <View style={styles.stageHeader}>
          <Text style={styles.stageBadge}>● OVERVIEW</Text>
          <Text style={styles.stageCount}>
            {slides.length ? `${index + 1} / ${slides.length}` : '0 / 0'} 页
          </Text>
        </View>

        {currentSlide ? (
          <View style={styles.stageBody}>
            <Text style={styles.stageTitle}>{currentSlide.heading}</Text>
            <View style={styles.pointsBox}>
              {currentSlide.points.slice(0, 4).map((p, i) => (
                <View key={i} style={styles.pointRow}>
                  <View style={styles.pointDot}>
                    <Text style={styles.pointDotText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.pointText}>{p}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <Text style={styles.pointText}>未解析到幻灯片页</Text>
        )}

        {/* 字幕条 */}
        <View style={styles.subtitleBar}>
          <Text style={styles.subtitleText} numberOfLines={3}>
            {currentSlide?.narration || '本页无旁白'}
          </Text>
        </View>

        <View style={styles.barBg}>
          <View style={[styles.barFill, { width: slides.length ? `${((index + 1) / slides.length) * 100}%` : '0%' }]} />
        </View>
      </View>

      {/* 控制栏 */}
      <View style={styles.controls}>
        <View style={styles.ctrlGroup}>
          <Pressable style={styles.iconBtn} onPress={() => jump(index - 1)} disabled={!slides.length}>
            <Ionicons name="play-skip-back" size={18} color={colors.text} />
          </Pressable>
          <Pressable style={styles.playBtn} onPress={togglePlay} disabled={!slides.length}>
            <Ionicons name={playing ? 'pause' : 'play'} size={22} color="#fff" />
          </Pressable>
          <Pressable style={styles.iconBtn} onPress={() => jump(index + 1)} disabled={!slides.length}>
            <Ionicons name="play-skip-forward" size={18} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.ctrlGroup}>
          <Pressable
            style={[styles.pillBtn, muted && styles.pillBtnOn]}
            onPress={() => {
              const next = !muted;
              setMuted(next);
              if (playing) playPage(index, rate, next);
            }}
          >
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={15} color={muted ? colors.primary : colors.textMuted} />
            <Text style={[styles.pillText, muted && { color: colors.primary }]}>{muted ? '静音翻页' : '配音开启'}</Text>
          </Pressable>
          <Pressable
            style={styles.pillBtn}
            onPress={() => {
              const next = rate === 1 ? 1.25 : rate === 1.25 ? 0.85 : 1;
              setRate(next);
              if (playing) playPage(index, next, muted);
            }}
          >
            <Text style={styles.pillText}>{rate}x</Text>
          </Pressable>
        </View>
      </View>

      {/* 缩略页导航 */}
      <View style={styles.thumbGrid}>
        {slides.map((s, i) => (
          <Pressable
            key={i}
            onPress={() => jump(i)}
            style={[styles.thumb, i === index && styles.thumbActive]}
          >
            <Text style={[styles.thumbNum, i === index && { color: colors.primary }]}>{i + 1}</Text>
            <Text style={styles.thumbTitle} numberOfLines={2}>{s.heading}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.tip}>
        共 {slides.length} 页 · 预计 {Math.floor(estSec / 60)} 分 {estSec % 60} 秒 · 点「播放」后逐页朗读讲解并自动翻页；点缩略图可跳页。导出 Word/PDF 即为幻灯片讲义。
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  playerBox: {
    backgroundColor: '#12172A',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#252D4A',
  },
  stageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  stageBadge: { color: '#FB923C', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  stageCount: { color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: '600' },
  stageBody: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 210, justifyContent: 'center' },
  stageTitle: { color: '#fff', fontSize: 22, fontWeight: '800', lineHeight: 30, marginBottom: spacing.md },
  pointsBox: { gap: spacing.sm },
  pointRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  pointDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#EA580C', alignItems: 'center', justifyContent: 'center' },
  pointDotText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  pointText: { flex: 1, color: '#F8FAFC', fontSize: 15, fontWeight: '600', lineHeight: 21 },
  subtitleBar: { marginHorizontal: spacing.lg, marginBottom: spacing.md, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  subtitleText: { color: '#fff', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  barBg: { height: 4, backgroundColor: 'rgba(255,255,255,0.12)' },
  barFill: { height: 4, backgroundColor: '#EA580C' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  ctrlGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#EA580C', alignItems: 'center', justifyContent: 'center' },
  pillBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  pillBtnOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pillText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  thumbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: '31%', minWidth: 110, flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, padding: spacing.sm },
  thumbActive: { borderColor: '#EA580C', backgroundColor: '#FFF7ED' },
  thumbNum: { fontSize: 12, fontWeight: '800', color: colors.textMuted },
  thumbTitle: { fontSize: 12, color: colors.text, fontWeight: '600', marginTop: 3, lineHeight: 17 },
  tip: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
});
