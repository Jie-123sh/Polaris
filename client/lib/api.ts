import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getLang, t } from './i18n';

// 真机调试时把 EXPO_PUBLIC_API_URL 改成电脑的局域网 IP，例如 http://192.168.1.10:4000/api
// Android 模拟器访问宿主机用 http://10.0.2.2:4000/api
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const TOKEN_KEY = 'cs385.token';
const isWeb = Platform.OS === 'web';
let cachedToken: string | null = null;

// Web 上没有 SecureStore，退回 localStorage；iOS / Android 仍走 Keychain / Keystore
async function readRaw(): Promise<string> {
  if (isWeb) {
    try {
      return globalThis.localStorage?.getItem(TOKEN_KEY) ?? '';
    } catch {
      return '';
    }
  }
  try {
    return (await SecureStore.getItemAsync(TOKEN_KEY)) ?? '';
  } catch {
    return '';
  }
}

async function writeRaw(value: string): Promise<void> {
  if (isWeb) {
    try {
      globalThis.localStorage?.setItem(TOKEN_KEY, value);
    } catch {
      /* 隐私模式下写入失败，忽略即可 */
    }
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, value);
}

async function deleteRaw(): Promise<void> {
  if (isWeb) {
    try {
      globalThis.localStorage?.removeItem(TOKEN_KEY);
    } catch {
      /* 忽略 */
    }
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function loadToken(): Promise<string | null> {
  if (cachedToken !== null) return cachedToken || null;
  cachedToken = await readRaw();
  return cachedToken || null;
}

export async function saveToken(token: string): Promise<void> {
  cachedToken = token;
  await writeRaw(token);
}

export async function clearToken(): Promise<void> {
  cachedToken = '';
  await deleteRaw();
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// 普通接口 20 秒超时；AI 归纳/出题/拍照/搜索/计划生成较慢，放宽到 120 秒
const AI_SLOW_PATH = /\/(outline|search|plan|solve)\b|\/(decks\/[^/]+\/generate|documents\/[^/]+\/(practice|derive|translate))\b/;

// 英文界面下把后端返回的错误码转成英文提示，避免弹出中文错误消息
const EN_ERRORS: Record<string, string> = {
  VALIDATION_ERROR: 'Please check your input and try again',
  UNAUTHORIZED: 'Please log in first',
  INVALID_CREDENTIALS: 'Incorrect account or password',
  EMAIL_TAKEN: 'This email is already registered — please log in',
  USER_NOT_FOUND: 'Account not found',
  DOCUMENT_NOT_FOUND: 'Document not found',
  DECK_NOT_FOUND: 'Deck not found',
  PLAN_ITEM_NOT_FOUND: 'Plan item not found',
  TEXT_TOO_SHORT: 'The material is too short — add more content first',
  GENERATION_FAILED: 'Generation failed — please try again',
  SAME_LANGUAGE: 'This document is already in the target language',
  TRANSLATE_FAILED: 'Translation is temporarily unavailable — please try again',
  NOT_FOUND: 'Not found',
  FORBIDDEN: 'You do not have permission to do this',
};

function serverErrorMessage(data: unknown, status: number): string {
  const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
  if (getLang() === 'en') {
    const mapped = err?.code ? EN_ERRORS[err.code] : undefined;
    if (mapped) return mapped;
    // 没登记的英文消息直接沿用，中文消息则显示通用英文失败提示
    if (err?.message && !/[\u4e00-\u9fff]/.test(err.message)) return err.message;
    return `Request failed (${status})`;
  }
  return err?.message ?? t("请求失败（{0}）", { 0: status });
}

function timeoutFor(path: string): number {
  return AI_SLOW_PATH.test(path) ? 120_000 : 20_000;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      throw new ApiError(0, t("请求超时（超过 {0} 秒），服务器响应太慢或网络不佳，请稍后重试", { 0: Math.round(ms / 1000) }));
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await loadToken();
  let response: Response;

  try {
    response = await fetchWithTimeout(
      `${API_BASE_URL}${path}`,
      {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init.headers ?? {}),
        },
      },
      timeoutFor(path),
    );
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, t("连不上服务器（{0}），检查后端是否启动、手机和电脑是否同一网络", { 0: API_BASE_URL }));
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    throw new ApiError(response.status, serverErrorMessage(data, response.status));
  }

  return data as T;
}

async function uploadRequest<T>(path: string, form: FormData): Promise<T> {
  const token = await loadToken();
  let response: Response;

  try {
    // Content-Type 留空，交给 fetch 自己带 boundary
    response = await fetchWithTimeout(
      `${API_BASE_URL}${path}`,
      {
        method: 'POST',
        body: form,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
      120_000,
    );
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, t("连不上服务器（{0}），检查后端是否启动", { 0: API_BASE_URL }));
  }

  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    throw new ApiError(response.status, serverErrorMessage(data, response.status));
  }

  return data as T;
}

export const api = {
  // GET 自动带 locale：文档/卡组/社区标题与内容按界面语言返回
  get: <T>(path: string) => {
    const sep = path.includes('?') ? '&' : '?';
    const p = /[?&]locale=/.test(path) ? path : `${path}${sep}locale=${getLang()}`;
    return request<T>(p);
  },
  // POST 统一带上当前界面语言 locale：后端据此决定 AI 生成内容的输出语言（不用的接口会自动忽略）
  post: <T>(path: string, body?: unknown) => {
    const payload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? { locale: getLang(), ...(body as Record<string, unknown>) }
        : body;
    return request<T>(path, { method: 'POST', body: JSON.stringify(payload ?? {}) });
  },
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => {
    try {
      form.append('locale', getLang());
    } catch {
      /* FormData 不支持 append 时忽略 */
    }
    return uploadRequest<T>(path, form);
  },
  /** 下载二进制文件（导出 docx/pdf 等）：带 JWT 返回原始 Response，由调用方取 blob */
  raw: async (path: string): Promise<Response> => {
    const token = await loadToken();
    const response = await fetchWithTimeout(
      `${API_BASE_URL}${path}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      60_000,
    );
    if (!response.ok) {
      const text = await response.text();
      let message = t("导出失败（{0}）", { 0: response.status });
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
        message =
          getLang() === 'en'
            ? serverErrorMessage(parsed, response.status)
            : (parsed as { error?: { message?: string } })?.error?.message ?? message;
      } catch {
        /* 非 JSON 错误体用默认文案 */
      }
      throw new ApiError(response.status, message);
    }
    return response;
  },
};
