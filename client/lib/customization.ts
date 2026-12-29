// 全站个性外观偏好：文件夹/卡组图标、文档星标置顶、头像；本地缓存 + 账号 uiPrefs 同步
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { isFolderIconStyle, loadFolderIcons, type FolderIconStyle } from './folderIcons';

export type PaletteId = FolderIconStyle;

export interface PaletteMeta {
  id: PaletteId;
  shortKey: string;
  main: string;
  soft: string;
  ink: string;
  border: string;
}

export const PALETTES: Record<PaletteId, PaletteMeta> = {
  oat: { id: 'oat', shortKey: '燕麦', main: '#D9C7A7', soft: '#F7F1E6', ink: '#8F7757', border: '#E4D8C4' },
  sage: { id: 'sage', shortKey: '鼠尾草', main: '#B8CDAF', soft: '#EAF2E7', ink: '#5D7C58', border: '#D2E2CA' },
  mist: { id: 'mist', shortKey: '雾蓝', main: '#C4D2D7', soft: '#EDF3F4', ink: '#5C747E', border: '#D6E1E5' },
  clay: { id: 'clay', shortKey: '陶土', main: '#DDB096', soft: '#F9EDE2', ink: '#9A5B44', border: '#EDD0BF' },
  butter: { id: 'butter', shortKey: '奶黄', main: '#ECD9A5', soft: '#FBF6E3', ink: '#A27F3B', border: '#F2E6C7' },
  plum: { id: 'plum', shortKey: '梅子', main: '#C3A9B4', soft: '#F6EEF1', ink: '#775968', border: '#E5D6DC' },
};

export const PALETTE_IDS: PaletteId[] = ['oat', 'sage', 'mist', 'clay', 'butter', 'plum'];

export type DeckIconStyle = 'stack' | 'bookmark' | 'bolt' | 'goal' | 'notes' | 'review';

export const DECK_ICON_STYLES: { id: DeckIconStyle; labelKey: string }[] = [
  { id: 'stack', labelKey: '叠卡' },
  { id: 'bookmark', labelKey: '书签' },
  { id: 'bolt', labelKey: '闪电' },
  { id: 'goal', labelKey: '目标' },
  { id: 'notes', labelKey: '笔记' },
  { id: 'review', labelKey: '复习' },
];

export type AvatarPresetId = 'initial' | 'leaf' | 'book' | 'star' | 'moon' | 'flower' | 'sunny' | 'sparkle';

export const AVATAR_PRESETS: { id: AvatarPresetId; labelKey: string; icon?: string; bg: string; ink: string }[] = [
  { id: 'initial', labelKey: '默认首字', bg: '#EAF2E7', ink: '#6A8A66' },
  { id: 'leaf', labelKey: '绿叶', icon: 'leaf-outline', bg: '#EAF2E7', ink: '#5D7C58' },
  { id: 'book', labelKey: '书本', icon: 'book-outline', bg: '#F7F1E6', ink: '#8F7757' },
  { id: 'star', labelKey: '星星', icon: 'star-outline', bg: '#FBF6E3', ink: '#A27F3B' },
  { id: 'moon', labelKey: '月亮', icon: 'moon-outline', bg: '#EDF3F4', ink: '#5C747E' },
  { id: 'flower', labelKey: '小花', icon: 'flower-outline', bg: '#F9EDE2', ink: '#9A5B44' },
  { id: 'sunny', labelKey: '小太阳', icon: 'sunny-outline', bg: '#FBF6E3', ink: '#B08543' },
  { id: 'sparkle', labelKey: '星光', icon: 'sparkles-outline', bg: '#F6EEF1', ink: '#775968' },
];

export interface DeckStyle {
  icon?: DeckIconStyle;
  color?: PaletteId;
  pinned?: boolean;
}

export interface DocMark {
  color?: PaletteId;
  starred?: boolean;
  pinned?: boolean;
}

export interface UiPrefs {
  folderIcons: Record<string, FolderIconStyle>;
  folderPins: Record<string, boolean>;
  deckStyles: Record<string, DeckStyle>;
  docMarks: Record<string, DocMark>;
  avatar?: AvatarPresetId;
}

export const DEFAULT_AVATAR: AvatarPresetId = 'initial';
export const DEFAULT_DECK_ICON: DeckIconStyle = 'stack';
export const DEFAULT_DECK_COLOR: PaletteId = 'oat';

export function emptyUiPrefs(): UiPrefs {
  return { folderIcons: {}, folderPins: {}, deckStyles: {}, docMarks: {}, avatar: undefined };
}

function isDeckIconStyle(value: unknown): value is DeckIconStyle {
  return typeof value === 'string' && DECK_ICON_STYLES.some((item) => item.id === value);
}

function isAvatarPreset(value: unknown): value is AvatarPresetId {
  return typeof value === 'string' && AVATAR_PRESETS.some((item) => item.id === value);
}

/** 把服务端/本地读到的任意 JSON 规整成合法 UiPrefs，避免脏数据破坏页面 */
export function normalizeUiPrefs(raw: unknown): UiPrefs {
  const out = emptyUiPrefs();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;

  if (src.folderIcons && typeof src.folderIcons === 'object' && !Array.isArray(src.folderIcons)) {
    for (const [subject, value] of Object.entries(src.folderIcons as Record<string, unknown>)) {
      if (subject && isFolderIconStyle(value)) out.folderIcons[subject] = value;
    }
  }
  if (src.folderPins && typeof src.folderPins === 'object' && !Array.isArray(src.folderPins)) {
    for (const [subject, value] of Object.entries(src.folderPins as Record<string, unknown>)) {
      if (subject && value === true) out.folderPins[subject] = true;
    }
  }
  if (src.deckStyles && typeof src.deckStyles === 'object' && !Array.isArray(src.deckStyles)) {
    for (const [deckId, value] of Object.entries(src.deckStyles as Record<string, unknown>)) {
      if (!deckId || !value || typeof value !== 'object' || Array.isArray(value)) continue;
      const v = value as Record<string, unknown>;
      const style: DeckStyle = {};
      if (isDeckIconStyle(v.icon)) style.icon = v.icon;
      if (isFolderIconStyle(v.color)) style.color = v.color;
      if (v.pinned === true) style.pinned = true;
      if (style.icon || style.color || style.pinned) out.deckStyles[deckId] = style;
    }
  }
  if (src.docMarks && typeof src.docMarks === 'object' && !Array.isArray(src.docMarks)) {
    for (const [docId, value] of Object.entries(src.docMarks as Record<string, unknown>)) {
      if (!docId || !value || typeof value !== 'object' || Array.isArray(value)) continue;
      const v = value as Record<string, unknown>;
      const mark: DocMark = {};
      if (isFolderIconStyle(v.color)) mark.color = v.color;
      if (v.starred === true) mark.starred = true;
      if (v.pinned === true) mark.pinned = true;
      if (mark.color || mark.starred || mark.pinned) out.docMarks[docId] = mark;
    }
  }
  if (isAvatarPreset(src.avatar)) out.avatar = src.avatar;
  return out;
}

export function prefsHasContent(prefs: UiPrefs): boolean {
  return (
    Object.keys(prefs.folderIcons).length > 0 ||
    Object.keys(prefs.folderPins).length > 0 ||
    Object.keys(prefs.deckStyles).length > 0 ||
    Object.keys(prefs.docMarks).length > 0 ||
    Boolean(prefs.avatar && prefs.avatar !== DEFAULT_AVATAR)
  );
}

const STORAGE_KEY = 'polaris.uiPrefs';
const isWeb = Platform.OS === 'web';

export async function loadLocalUiPrefs(): Promise<UiPrefs> {
  try {
    let raw: string | null = null;
    if (isWeb) raw = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    else raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) {
      // 首次升级到统一外观库时，把旧版文件夹图标选择迁过来（只迁一次）
      const prefs = emptyUiPrefs();
      const legacy = await loadFolderIcons();
      if (Object.keys(legacy).length > 0) {
        prefs.folderIcons = legacy;
        void saveLocalUiPrefs(prefs);
      }
      return prefs;
    }
    return normalizeUiPrefs(JSON.parse(raw));
  } catch {
    return emptyUiPrefs();
  }
}

export async function saveLocalUiPrefs(prefs: UiPrefs): Promise<void> {
  try {
    const raw = JSON.stringify(prefs);
    if (isWeb) globalThis.localStorage?.setItem(STORAGE_KEY, raw);
    else await SecureStore.setItemAsync(STORAGE_KEY, raw);
  } catch {
    /* 存储不可用时只在本会话生效 */
  }
}