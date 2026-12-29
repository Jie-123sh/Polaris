import { t, speechLangFor } from "../lib/i18n";import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import * as Speech from 'expo-speech';
import { colors, radius, spacing } from '../theme';

interface Turn {
  speaker: 'host' | 'expert';
  text: string;
}

export function parsePodcastTurns(markdown: string): Turn[] {
  const turns: Turn[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    // 兼容中英文两套说话人标记：中文旧稿用【主持人】【讲师】，英文生成稿用【Host】【Expert】
    const m = line.match(/^\s*\*{0,2}【(主持人|讲师|Host|Expert)】\*{0,2}\s*(.+)$/i);
    if (m && m[2]!.trim()) {
      const isHost = m[1] === '主持人' || m[1]!.toLowerCase() === 'host';
      turns.push({ speaker: isHost ? 'host' : 'expert', text: m[2]!.trim() });
    }
  }
  return turns;
}

export default function PodcastPlayer({ markdown, initialAutoPause = false }: {markdown: string;initialAutoPause?: boolean;}) {
  const turns = useMemo(() => parsePodcastTurns(markdown), [markdown]);
  const [current, setCurrent] = useState<number>(-1);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [autoPause, setAutoPause] = useState(initialAutoPause);
  const [waitingQuestion, setWaitingQuestion] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);
  const autoPauseRef = useRef(autoPause);
  const sessionRef = useRef(0);
  const listRef = useRef<View>(null);

  useEffect(() => {
    autoPauseRef.current = autoPause;
  }, [autoPause]);

  const stopPlayback = useCallback(() => {
    sessionRef.current += 1;
    setPlaying(false);
    void Speech.stop();
  }, []);

  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      void Speech.stop();
    };
  }, []);

  const speakIndex = useCallback(
    (index: number, rateOverride?: number) => {
      const mySession = sessionRef.current;
      const r = rateOverride ?? rate;
      if (index < 0 || index >= turns.length) {
        setPlaying(false);
        setCurrent(turns.length - 1);
        return;
      }
      setCurrent(index);
      setPlaying(true);
      const turn = turns[index]!;
      void Speech.stop();
      Speech.speak(turn.text, {
        language: speechLangFor(turn.text),
        pitch: turn.speaker === 'host' ? 1.14 : 0.9,
        rate: (turn.speaker === 'host' ? 1.0 : 0.95) * r,
        onDone: () => {
          if (sessionRef.current !== mySession) return;
          // 主动回忆听法：主持人提问段播完先停住，让用户先自己想答案，点播放再继续听讲师讲解
          if (autoPauseRef.current && turn.speaker === 'host' && index + 1 < turns.length) {
            setPlaying(false);
            setWaitingQuestion(true);
            return;
          }
          if (index + 1 < turns.length) speakIndex(index + 1, r);else
          setPlaying(false);
        },
        onError: () => {
          if (sessionRef.current !== mySession) return;
          // 单段合成异常时 600ms 后继续下一段，避免整段播客卡死
          setTimeout(() => {
            if (sessionRef.current === mySession) speakIndex(index + 1, r);
          }, 600);
        }
      });
    },
    [rate, turns]
  );

  const togglePlay = () => {
    if (playing) {
      setWaitingQuestion(false);
      stopPlayback();
    } else {
      sessionRef.current += 1;
      const nextIdx =
      waitingQuestion && current + 1 < turns.length ?
      current + 1 :
      current >= 0 && current < turns.length ?
      current :
      0;
      setWaitingQuestion(false);
      speakIndex(nextIdx);
    }
  };

  const changeRate = (nextRate: number) => {
    setRate(nextRate);
    if (playing && current >= 0) {
      sessionRef.current += 1;
      speakIndex(current, nextRate);
    }
  };

  const totalChars = turns.reduce((s, t) => s + t.text.length, 0);
  const estSeconds = Math.max(1, Math.round(totalChars / 4.6));
  const estLabel = `${Math.floor(estSeconds / 60)}:${String(estSeconds % 60).padStart(2, '0')}`;
  const progressPct =
  turns.length > 0 && current >= 0 ?
  Math.min(100, Math.max(0, (current + (playing ? 0.5 : 1)) / turns.length * 100)) :
  0;

  const seekFromPress = (event: GestureResponderEvent) => {
    if (!turns.length || trackWidth <= 0) return;
    const native = event.nativeEvent as unknown as { locationX?: number; offsetX?: number };
    const x = typeof native.locationX === 'number' ? native.locationX : native.offsetX;
    if (typeof x !== 'number' || !Number.isFinite(x)) return;
    const ratio = Math.min(0.999, Math.max(0, x / trackWidth));
    const target = Math.min(turns.length - 1, Math.floor(ratio * turns.length));
    sessionRef.current += 1;
    setWaitingQuestion(false);
    speakIndex(target);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.disc}>
            <Ionicons name="headset" size={30} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTag}>{t("AI 双人学习播客")}</Text>
            <Text style={styles.heroSub}>{t("主持人提问引导 · 讲师拆解考点")}</Text>
          </View>
          <Text style={styles.estText}>{t("约 {0}", { 0: estLabel })}</Text>
        </View>

        <Pressable
          onPress={seekFromPress}
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          disabled={!turns.length}
          accessibilityRole="adjustable"
          accessibilityLabel={t("播放进度")}
          style={styles.progressHit}>
          <View pointerEvents="none" style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` as `${number}%` }]} />
            {current >= 0 ?
            <View style={[styles.progressKnob, { left: `${Math.min(98, progressPct)}%` as `${number}%` }]} /> :
            null}
          </View>
        </Pressable>

        <View style={styles.controls}>
          <Pressable
            style={styles.ctrlBtn}
            disabled={!turns.length}
            onPress={() => {
              sessionRef.current += 1;
              speakIndex(Math.max(0, current - 1));
            }}
          >
            <Ionicons name="play-skip-back" size={20} color="#fff" />
          </Pressable>
          <Pressable style={styles.playBtn} onPress={togglePlay} disabled={!turns.length}>
            <Ionicons name={playing ? 'pause' : 'play'} size={26} color={colors.primaryDeep} />
          </Pressable>
          <Pressable
            style={styles.ctrlBtn}
            disabled={!turns.length}
            onPress={() => {
              sessionRef.current += 1;
              speakIndex(Math.min(turns.length - 1, current + 1));
            }}
          >
            <Ionicons name="play-skip-forward" size={20} color="#fff" />
          </Pressable>
          <Pressable style={styles.rateBtn} onPress={() => changeRate(rate === 1 ? 1.2 : rate === 1.2 ? 0.85 : 1)}>
            <Text style={styles.rateText}>{rate}x</Text>
          </Pressable>
        </View>
        <Text style={styles.heroHint}>
          {turns.length === 0 ? t("未解析到对话段落") :

          playing ? t("正在播放 第 {0} / {1} 段（{2}）", { 0:
            current + 1, 1: turns.length, 2: turns[current]?.speaker === 'host' ? t("主持人") : t("讲师") }) :
          waitingQuestion ? t("主持人提问结束 · 先自己想想答案，想好再点播放听讲解") : t("点播放键收听，或点下面任意一段从那里开始")

          }
        </Text>
        <Pressable
          onPress={() => {
            const next = !autoPause;
            setAutoPause(next);
            autoPauseRef.current = next;
            if (!next) setWaitingQuestion(false);
          }}
          style={[styles.pauseSwitch, autoPause && styles.pauseSwitchOn]}
        >
          <Text style={[styles.pauseSwitchText, autoPause && { color: colors.primaryDeep }]}>
            {autoPause ? t("✓ 提问后暂停思考：已开启") : t("提问后自动暂停思考（点开启）")}
          </Text>
        </Pressable>
      </View>

      <View ref={listRef} style={styles.turnsBox}>
        {turns.map((turn, i) => {
          const active = i === current;
          const isHost = turn.speaker === 'host';
          return (
            <Pressable
              key={`${i}-${turn.text.slice(0, 6)}`}
              onPress={() => {
                sessionRef.current += 1;
                speakIndex(i);
              }}
              style={[styles.bubble, isHost ? styles.bubbleHost : styles.bubbleExpert, active && styles.bubbleActive]}
            >
              <View style={styles.speakerRow}>
                <Text style={[styles.speakerTag, { color: isHost ? colors.primaryDeep : '#B98584' }]}>
                  {isHost ? t("🎙 主持人") : t("🎓 讲师")}
                </Text>
                {active && playing ? <Ionicons name="volume-high" size={14} color={colors.primary} /> : null}
              </View>
              <Text style={styles.bubbleText}>{turn.text}</Text>
            </Pressable>);

        })}
      </View>
      <Text style={styles.tip}>{t("提示：语音由设备自带中文语音合成（TTS）朗读，手机和浏览器均可直接播放；文字稿可随时导出 Word / PDF。")}</Text>
    </View>);

}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  hero: { backgroundColor: colors.primaryDeep, borderRadius: radius.lg, padding: spacing.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  disc: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  heroTag: { color: '#fff', fontSize: 16, fontWeight: '800' },
  heroSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 3 },
  estText: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '700' },
  progressHit: { marginTop: spacing.sm, paddingVertical: 10, justifyContent: 'center' },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'visible'
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: '#EFE3C8' },
  progressKnob: {
    position: 'absolute',
    top: -3,
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: -6,
    backgroundColor: '#FFFDF9',
    borderWidth: 2,
    borderColor: '#EFE3C8'
  },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: spacing.md },
  ctrlBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#FFFDF9', alignItems: 'center', justifyContent: 'center' },
  rateBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.16)' },
  rateText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  heroHint: { color: 'rgba(255,255,255,0.78)', fontSize: 12, textAlign: 'center', marginTop: spacing.md },
  pauseSwitch: { marginTop: spacing.sm, alignSelf: 'center', paddingHorizontal: 14, height: 30, justifyContent: 'center', borderRadius: radius.sm, backgroundColor: 'rgba(255,255,255,0.14)' },
  pauseSwitchOn: { backgroundColor: '#FFFDF9' },
  pauseSwitchText: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.88)' },
  turnsBox: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  bubble: { borderRadius: radius.md, padding: spacing.md, borderWidth: 1.5, borderColor: 'transparent' },
  bubbleHost: { backgroundColor: colors.primarySoft, alignSelf: 'flex-start', maxWidth: '94%' },
  bubbleExpert: { backgroundColor: colors.accentSoft, alignSelf: 'flex-end', maxWidth: '94%' },
  bubbleActive: { borderColor: colors.primary },
  speakerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  speakerTag: { fontSize: 12, fontWeight: '700' },
  bubbleText: { fontSize: 14, lineHeight: 22, color: colors.text },
  tip: { fontSize: 12, color: colors.textMuted, lineHeight: 18 }
});