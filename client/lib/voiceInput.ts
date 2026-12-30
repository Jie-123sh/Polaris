// 语音输入（语音转文字）：Web 走浏览器 Web Speech API，Expo Go / 原生走录音 + 后端转写
// 后端约定：POST /api/voice/transcribe，multipart 字段 audio（m4a/webm），可选 locale，返回 { text: string }
// 接口未接入或权限被拒时，统一落到 error 文案，不阻塞用户直接打字

import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { api, ApiError } from './api';
import { getLang, t } from './i18n';

export type VoicePhase = 'idle' | 'requesting' | 'listening' | 'transcribing';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: { transcript?: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (Platform.OS !== 'web') return null;
  const w = globalThis as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

async function ensureWebMicPermission(): Promise<'granted' | 'denied' | 'unavailable'> {
  try {
    const nav = (globalThis as unknown as { navigator?: { mediaDevices?: { getUserMedia?: (c: { audio: boolean }) => Promise<{ getTracks: () => { stop: () => void }[] }> } } }).navigator;
    if (!nav?.mediaDevices?.getUserMedia) {
      // 非 HTTPS 或旧浏览器没有 getUserMedia，交给 SpeechRecognition 自己弹权限框
      return 'granted';
    }
    const stream = await nav.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (e) {
    const name = (e as { name?: string } | null)?.name ?? '';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'unavailable';
    return 'denied';
  }
}

export interface UseVoiceInputOptions {
  /** 识别出最终文字（已去首尾空格，长度至少 2） */
  onTranscript: (text: string) => void;
  /** 识别过程中的临时文字，用于实时回显 */
  onPartial?: (text: string) => void;
  /** 最短有效字数，太短视为没听清 */
  minLength?: number;
}

export interface VoiceInputController {
  phase: VoicePhase;
  listening: boolean;
  busy: boolean;
  notice: string | null;
  error: string | null;
  toggle: () => void;
}

export function useVoiceInput({ onTranscript, onPartial, minLength = 2 }: UseVoiceInputOptions): VoiceInputController {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTextRef = useRef('');
  const lastHeardRef = useRef('');
  const manualStopRef = useRef(false);
  const hadErrorRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onTranscriptRef = useRef(onTranscript);
  const onPartialRef = useRef(onPartial);
  const minLengthRef = useRef(minLength);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onPartialRef.current = onPartial;
    minLengthRef.current = minLength;
  }, [onTranscript, onPartial, minLength]);

  const emitTranscript = useCallback((raw: string) => {
    const text = raw.trim();
    if (text.length < minLengthRef.current) {
      setError(t('没有听清，请再说一次或直接输入文字'));
      return;
    }
    setError(null);
    onTranscriptRef.current(text);
  }, []);

  const startWeb = useCallback(async () => {
    setError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setPhase('idle');
      setNotice(null);
      setError(t('当前浏览器不支持语音识别，请使用 Chrome 或 Edge 浏览器，或直接输入文字'));
      return;
    }

    setPhase('requesting');
    setNotice(t('首次使用会请求麦克风权限，只用于把语音转成文字'));

    const perm = await ensureWebMicPermission();
    if (!mountedRef.current) return;
    if (perm === 'denied') {
      setPhase('idle');
      setNotice(null);
      setError(t('麦克风权限被拒绝：请在浏览器地址栏允许使用麦克风后重试'));
      return;
    }
    if (perm === 'unavailable') {
      setPhase('idle');
      setNotice(null);
      setError(t('没有检测到可用的麦克风设备'));
      return;
    }

    const recognition = new Ctor();
    recognition.lang = getLang() === 'en' ? 'en-US' : 'zh-CN';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    finalTextRef.current = '';
    lastHeardRef.current = '';
    manualStopRef.current = false;
    hadErrorRef.current = false;

    recognition.onstart = () => {
      if (!mountedRef.current) return;
      setPhase('listening');
      setNotice(t('正在聆听，请说话…'));
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result) continue;
        const piece = result[0]?.transcript ?? '';
        if (result.isFinal) finalText += piece;
        else interim += piece;
      }
      const live = (finalText || interim).trim();
      if (live) {
        lastHeardRef.current = live;
        if (mountedRef.current) {
          setNotice(t('正在聆听：{0}', { 0: live }));
          onPartialRef.current?.(live);
        }
      }
      if (finalText.trim()) finalTextRef.current = finalText.trim();
    };

    recognition.onerror = (event) => {
      const code = event.error ?? '';
      if (code === 'aborted') return;
      hadErrorRef.current = true;
      let message = t('语音识别失败，请再试一次或直接输入文字');
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        message = t('麦克风权限被拒绝：请在浏览器地址栏允许使用麦克风后重试');
      } else if (code === 'no-speech') {
        message = t('没有听到声音，请靠近麦克风再试一次');
      } else if (code === 'audio-capture') {
        message = t('没有检测到可用的麦克风设备');
      } else if (code === 'network') {
        message = t('语音识别网络异常，请检查网络后重试（也可以直接输入文字）');
      }
      if (mountedRef.current) setError(message);
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      if (!mountedRef.current) return;
      setNotice(null);
      setPhase('idle');
      if (hadErrorRef.current) return;
      const text = (finalTextRef.current || lastHeardRef.current).trim();
      if (text) {
        emitTranscript(text);
      } else if (!manualStopRef.current) {
        setError(t('没有听清，请再说一次或直接输入文字'));
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setPhase('idle');
      setNotice(null);
      setError(t('语音识别启动失败，请稍后重试'));
    }
  }, [emitTranscript]);

  const stopNative = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    try {
      setPhase('transcribing');
      setNotice(t('正在识别语音…'));
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        setError(t('没有录到声音，请再试一次'));
        return;
      }
      const form = new FormData();
      const type = /\.webm$/i.test(uri) ? 'audio/webm' : 'audio/mp4';
      const name = /\.webm$/i.test(uri) ? 'voice.webm' : 'voice.m4a';
      form.append('audio', { uri, name, type } as unknown as Blob);
      const res = await api.upload<{ text?: string }>('/voice/transcribe', form);
      const text = (res?.text ?? '').trim();
      if (!text) {
        setError(t('没有听清，请再说一次或直接输入文字'));
      } else {
        emitTranscript(text);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError(t('语音识别服务尚未接入，请直接输入文字或稍后再试'));
      } else {
        setError(t('语音识别失败，请再试一次或直接输入文字'));
      }
    } finally {
      if (mountedRef.current) {
        setNotice(null);
        setPhase('idle');
      }
    }
  }, [emitTranscript, recorder]);

  const startNative = useCallback(async () => {
    setError(null);
    setPhase('requesting');
    setNotice(t('首次使用会请求麦克风权限，只用于把语音转成文字'));
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!mountedRef.current) return;
      if (!perm.granted) {
        setPhase('idle');
        setNotice(null);
        setError(t('需要麦克风权限才能语音输入：请在系统设置中允许 Polaris 使用麦克风，或直接输入文字'));
        return;
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('listening');
      setNotice(t('正在录音，再点一次麦克风结束并识别…'));
      timerRef.current = setTimeout(() => {
        void stopNative();
      }, 30000);
    } catch {
      if (!mountedRef.current) return;
      setPhase('idle');
      setNotice(null);
      setError(t('录音启动失败，请检查麦克风是否被其他应用占用'));
    }
  }, [recorder, stopNative]);

  const toggle = useCallback(() => {
    if (phase === 'idle') {
      if (Platform.OS === 'web') void startWeb();
      else void startNative();
      return;
    }
    if (phase === 'listening') {
      if (Platform.OS === 'web') {
        manualStopRef.current = true;
        recognitionRef.current?.stop();
      } else {
        void stopNative();
      }
    }
  }, [phase, startNative, startWeb, stopNative]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        try {
          rec.abort();
        } catch {
          /* 已结束时忽略 */
        }
      }
      if (recorder.isRecording) {
        void recorder.stop().catch(() => undefined);
      }
    };
  }, [recorder]);

  return {
    phase,
    listening: phase === 'listening',
    busy: phase === 'requesting' || phase === 'transcribing',
    notice,
    error,
    toggle
  };
}