import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import {
  DEFAULT_AVATAR,
  DEFAULT_DECK_COLOR,
  DEFAULT_DECK_ICON,
  emptyUiPrefs,
  loadLocalUiPrefs,
  normalizeUiPrefs,
  prefsHasContent,
  saveLocalUiPrefs,
  type AvatarPresetId,
  type DeckIconStyle,
  type DeckStyle,
  type DocMark,
  type PaletteId,
  type UiPrefs,
} from '../lib/customization';
import { defaultFolderIconFor, type FolderIconStyle } from '../lib/folderIcons';

export interface ResolvedDeckStyle {
  icon: DeckIconStyle;
  color: PaletteId;
  pinned: boolean;
}

interface CustomizationValue {
  prefs: UiPrefs;
  ready: boolean;
  folderStyle: (subject: string) => FolderIconStyle;
  folderPinned: (subject: string) => boolean;
  deckStyle: (deckId: string) => ResolvedDeckStyle;
  docMark: (docId: string) => DocMark;
  avatarPreset: AvatarPresetId;
  setFolderIcon: (subject: string, style: FolderIconStyle) => void;
  setFolderPinned: (subject: string, pinned: boolean) => void;
  resetFolder: (subject: string) => void;
  setDeckStyle: (deckId: string, patch: Partial<DeckStyle>) => void;
  resetDeckStyle: (deckId: string) => void;
  setDocMark: (docId: string, patch: Partial<DocMark>) => void;
  resetDocMark: (docId: string) => void;
  setAvatar: (preset: AvatarPresetId) => void;
  resetAll: () => void;
}

const CustomizationContext = createContext<CustomizationValue | null>(null);

export function CustomizationProvider({ children }: { children: ReactNode }) {
  const { user, ready: authReady, updateProfile } = useAuth();
  const [prefs, setPrefs] = useState<UiPrefs>(emptyUiPrefs);
  const [ready, setReady] = useState(false);
  const prefsRef = useRef<UiPrefs>(emptyUiPrefs());
  const loadedForUser = useRef<string | null>(null);

  const replacePrefs = useCallback((next: UiPrefs) => {
    prefsRef.current = next;
    setPrefs(next);
    void saveLocalUiPrefs(next);
  }, []);

  // 启动先读本机缓存，避免登录校验期间页面闪回默认样式
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = await loadLocalUiPrefs();
      if (!cancelled) {
        prefsRef.current = local;
        setPrefs(local);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 登录后以账号里的 uiPrefs 为准；账号首次没有记录时把本机已有外观迁移上去
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      if (loadedForUser.current !== null) {
        loadedForUser.current = null;
        replacePrefs(emptyUiPrefs());
      }
      return;
    }
    if (loadedForUser.current === user.id) return;
    loadedForUser.current = user.id;
    const server = normalizeUiPrefs(user.uiPrefs);
    if (prefsHasContent(server)) {
      replacePrefs(server);
      return;
    }
    void (async () => {
      const local = await loadLocalUiPrefs();
      if (prefsHasContent(local)) {
        replacePrefs(local);
        void updateProfile({ uiPrefs: local }).catch(() => undefined);
      } else {
        replacePrefs(emptyUiPrefs());
      }
    })();
  }, [authReady, user, updateProfile, replacePrefs]);

  const commit = useCallback(
    (next: UiPrefs) => {
      replacePrefs(next);
      if (user) void updateProfile({ uiPrefs: next }).catch(() => undefined);
    },
    [replacePrefs, updateProfile, user],
  );

  const setFolderIcon = useCallback(
    (subject: string, style: FolderIconStyle) => {
      const cur = prefsRef.current;
      commit({ ...cur, folderIcons: { ...cur.folderIcons, [subject]: style } });
    },
    [commit],
  );

  const setFolderPinned = useCallback(
    (subject: string, pinned: boolean) => {
      const cur = prefsRef.current;
      const nextPins = { ...cur.folderPins };
      if (pinned) nextPins[subject] = true;
      else delete nextPins[subject];
      commit({ ...cur, folderPins: nextPins });
    },
    [commit],
  );

  const resetFolder = useCallback(
    (subject: string) => {
      const cur = prefsRef.current;
      const nextIcons = { ...cur.folderIcons };
      const nextPins = { ...cur.folderPins };
      delete nextIcons[subject];
      delete nextPins[subject];
      commit({ ...cur, folderIcons: nextIcons, folderPins: nextPins });
    },
    [commit],
  );

  const setDeckStyle = useCallback(
    (deckId: string, patch: Partial<DeckStyle>) => {
      const cur = prefsRef.current;
      const merged: DeckStyle = { ...(cur.deckStyles[deckId] ?? {}), ...patch };
      const clean: DeckStyle = {};
      if (merged.icon) clean.icon = merged.icon;
      if (merged.color) clean.color = merged.color;
      if (merged.pinned) clean.pinned = true;
      const nextStyles = { ...cur.deckStyles };
      if (clean.icon || clean.color || clean.pinned) nextStyles[deckId] = clean;
      else delete nextStyles[deckId];
      commit({ ...cur, deckStyles: nextStyles });
    },
    [commit],
  );

  const resetDeckStyle = useCallback(
    (deckId: string) => {
      const cur = prefsRef.current;
      const nextStyles = { ...cur.deckStyles };
      delete nextStyles[deckId];
      commit({ ...cur, deckStyles: nextStyles });
    },
    [commit],
  );

  const setDocMark = useCallback(
    (docId: string, patch: Partial<DocMark>) => {
      const cur = prefsRef.current;
      const merged: DocMark = { ...(cur.docMarks[docId] ?? {}), ...patch };
      const clean: DocMark = {};
      if (merged.color) clean.color = merged.color;
      if (merged.starred) clean.starred = true;
      if (merged.pinned) clean.pinned = true;
      const nextMarks = { ...cur.docMarks };
      if (clean.color || clean.starred || clean.pinned) nextMarks[docId] = clean;
      else delete nextMarks[docId];
      commit({ ...cur, docMarks: nextMarks });
    },
    [commit],
  );

  const resetDocMark = useCallback(
    (docId: string) => {
      const cur = prefsRef.current;
      const nextMarks = { ...cur.docMarks };
      delete nextMarks[docId];
      commit({ ...cur, docMarks: nextMarks });
    },
    [commit],
  );

  const setAvatar = useCallback(
    (preset: AvatarPresetId) => {
      const cur = prefsRef.current;
      commit({ ...cur, avatar: preset === DEFAULT_AVATAR ? undefined : preset });
    },
    [commit],
  );

  const resetAll = useCallback(() => {
    commit(emptyUiPrefs());
  }, [commit]);

  const value = useMemo<CustomizationValue>(
    () => ({
      prefs,
      ready,
      folderStyle: (subject) => prefs.folderIcons[subject] ?? defaultFolderIconFor(subject),
      folderPinned: (subject) => Boolean(prefs.folderPins[subject]),
      deckStyle: (deckId) => {
        const style = prefs.deckStyles[deckId];
        return {
          icon: style?.icon ?? DEFAULT_DECK_ICON,
          color: style?.color ?? DEFAULT_DECK_COLOR,
          pinned: Boolean(style?.pinned),
        };
      },
      docMark: (docId) => prefs.docMarks[docId] ?? {},
      avatarPreset: prefs.avatar ?? DEFAULT_AVATAR,
      setFolderIcon,
      setFolderPinned,
      resetFolder,
      setDeckStyle,
      resetDeckStyle,
      setDocMark,
      resetDocMark,
      setAvatar,
      resetAll,
    }),
    [
      prefs,
      ready,
      setFolderIcon,
      setFolderPinned,
      resetFolder,
      setDeckStyle,
      resetDeckStyle,
      setDocMark,
      resetDocMark,
      setAvatar,
      resetAll,
    ],
  );

  return <CustomizationContext.Provider value={value}>{children}</CustomizationContext.Provider>;
}

export function useCustomization(): CustomizationValue {
  const value = useContext(CustomizationContext);
  if (!value) throw new Error('useCustomization 必须在 CustomizationProvider 内使用');
  return value;
}