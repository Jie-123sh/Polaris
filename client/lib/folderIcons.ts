// 科目文件夹图标：6 套暖调插图样式 + 每家文件夹的图标偏好（本地持久化）
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type FolderIconStyle = 'oat' | 'sage' | 'mist' | 'clay' | 'butter' | 'plum';

export const FOLDER_ICON_STYLES: { id: FolderIconStyle; labelKey: string }[] = [
  { id: 'oat', labelKey: '暖驼经典' },
  { id: 'sage', labelKey: '鼠尾草叶' },
  { id: 'mist', labelKey: '雾蓝信笺' },
  { id: 'clay', labelKey: '陶土花笺' },
  { id: 'butter', labelKey: '奶黄书签' },
  { id: 'plum', labelKey: '梅子手账' },
];

const STORAGE_KEY = 'polaris.folderIcons';
const isWeb = Platform.OS === 'web';

export function isFolderIconStyle(value: unknown): value is FolderIconStyle {
  return typeof value === 'string' && FOLDER_ICON_STYLES.some((item) => item.id === value);
}

/** 按科目名稳定分配一个默认图标，让文件夹列表自然有颜色变化；用户长按选择后会覆盖 */
export function defaultFolderIconFor(subject: string): FolderIconStyle {
  if (!subject || subject === '未分类' || subject === 'Uncategorized') return 'oat';
  let hash = 0;
  for (let i = 0; i < subject.length; i += 1) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
  return FOLDER_ICON_STYLES[hash % FOLDER_ICON_STYLES.length]!.id;
}

export async function loadFolderIcons(): Promise<Record<string, FolderIconStyle>> {
  try {
    let raw: string | null = null;
    if (isWeb) raw = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    else raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const map: Record<string, FolderIconStyle> = {};
    for (const [subject, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (subject && isFolderIconStyle(value)) map[subject] = value;
    }
    return map;
  } catch {
    return {};
  }
}

export async function saveFolderIcon(subject: string, style: FolderIconStyle): Promise<Record<string, FolderIconStyle>> {
  const map = await loadFolderIcons();
  map[subject] = style;
  try {
    const raw = JSON.stringify(map);
    if (isWeb) globalThis.localStorage?.setItem(STORAGE_KEY, raw);
    else await SecureStore.setItemAsync(STORAGE_KEY, raw);
  } catch {
    /* 存储不可用时只在本次会话生效 */
  }
  return map;
}

export function folderIconFor(map: Record<string, FolderIconStyle>, subject: string): FolderIconStyle {
  return map[subject] ?? defaultFolderIconFor(subject);
}