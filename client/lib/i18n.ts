// 轻量国际化：中文原文即 key，英文词典在 lib/en.ts 里按同一 key 映射
// 组件里直接 import { t } from '../lib/i18n' 即可，t 在渲染时读取当前语言
// 切换语言由 components/I18nProvider.tsx 统一驱动（根级 Stack 按语言 key 重挂载）

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { en } from './en';

export type Lang = 'zh' | 'en';

const STORAGE_KEY = 'polaris.lang';
const isWeb = Platform.OS === 'web';

/** 系统语言检测：中文系统默认 zh，其余默认 en；检测失败按 zh 处理 */
export function detectDefaultLang(): Lang {
  try {
    const locale =
      (typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().locale) ||
      (isWeb && typeof navigator !== 'undefined' ? navigator.language : '') ||
      '';
    if (!locale) return 'zh';
    return /^zh/i.test(locale) ? 'zh' : 'en';
  } catch {
    return 'zh';
  }
}

let currentLang: Lang = detectDefaultLang();

export function getLang(): Lang {
  return currentLang;
}

/** 仅供 I18nProvider 调用，切换语言时同步模块级变量，使 t() 立即生效 */
export function applyLang(next: Lang): void {
  currentLang = next === 'en' ? 'en' : 'zh';
}

export async function loadStoredLang(): Promise<Lang | null> {
  try {
    let raw: string | null = null;
    if (isWeb) raw = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    else raw = await SecureStore.getItemAsync(STORAGE_KEY);
    return raw === 'en' || raw === 'zh' ? raw : null;
  } catch {
    return null;
  }
}

export async function saveStoredLang(lang: Lang): Promise<void> {
  try {
    if (isWeb) globalThis.localStorage?.setItem(STORAGE_KEY, lang);
    else await SecureStore.setItemAsync(STORAGE_KEY, lang);
  } catch {
    /* 存储不可用时只在本次会话生效 */
  }
}

/**
 * 翻译函数：key 是中文原文；英文缺词时回落中文
 * 支持 {0} {1} 占位符，例如 t('共 {0} 道', { 0: n })
 */
export function t(zh: string, vars?: Record<string, string | number | undefined | null>): string {
  let out: string = currentLang === 'en' ? (en[zh] ?? zh) : zh;
  if (vars) {
    out = out.replace(/\{(\d+)\}/g, (match, idx: string) => {
      const value = vars[idx];
      return value === undefined || value === null ? match : String(value);
    });
  }
  return out;
}

/** 根据正文内容猜 TTS 语音语言：以中文为主用 zh-CN，英文为主用 en-US */
export function speechLangFor(text: string): string {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return latin > cjk * 3 ? 'en-US' : 'zh-CN';
}

/** 按当前语言格式化日期（首页日期条、导出抬头等） */
export function formatLocaleDate(date: Date, options?: Intl.DateTimeFormatOptions): string {
  const locale = currentLang === 'en' ? 'en-US' : 'zh-CN';
  try {
    return new Intl.DateTimeFormat(locale, options ?? { month: 'long', day: 'numeric', weekday: 'long' }).format(date);
  } catch {
    return date.toDateString();
  }
}