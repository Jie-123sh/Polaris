import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { applyLang, getLang, loadStoredLang, saveStoredLang, type Lang } from '../lib/i18n';

interface I18nValue {
  lang: Lang;
  setLang: (next: Lang) => void;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * 语言状态：启动时读本地偏好（没有则跟随系统）；登录后以账号里的偏好为准；
 * 切换时同步存本地并写回账号资料，换设备登录也能保持
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [lang, setLangState] = useState<Lang>(() => getLang());

  const change = useCallback((next: Lang, persistRemote: boolean) => {
    applyLang(next);
    setLangState(next);
    void saveStoredLang(next);
    if (persistRemote) {
      void api.patch('/auth/profile', { preferredLanguage: next }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadStoredLang();
      if (!cancelled && stored) {
        applyLang(stored);
        setLangState(stored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const userId = user?.id;
  const serverPref = user?.preferredLanguage;
  useEffect(() => {
    if (!userId) return;
    if (serverPref === 'zh' || serverPref === 'en') {
      if (serverPref !== getLang()) change(serverPref, false);
    }
    // 只在登录用户切换时同步一次账号偏好
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const setLang = useCallback(
    (next: Lang) => {
      change(next, Boolean(userId));
    },
    [change, userId],
  );

  const value = useMemo<I18nValue>(() => ({ lang, setLang }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n 必须在 I18nProvider 内使用');
  return value;
}