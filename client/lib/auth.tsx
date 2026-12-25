import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearToken, loadToken, saveToken } from './api';
import type { User } from './types';

interface AuthValue {
  user: User | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, nickname: string) => Promise<void>;
  signInAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

interface AuthResponse {
  token: string;
  user: User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  // 启动时用本地 token 换一次用户信息，顺便验证 token 是否还有效
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await loadToken();
        if (token) {
          const { user: me } = await api.get<{ user: User }>('/auth/me');
          if (!cancelled) setUser(me);
        }
      } catch {
        await clearToken();
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await api.post<AuthResponse>('/auth/login', { email, password });
    await saveToken(result.token);
    setUser(result.user);
  }, []);

  const signUp = useCallback(async (email: string, password: string, nickname: string) => {
    const result = await api.post<AuthResponse>('/auth/register', { email, password, nickname });
    await saveToken(result.token);
    setUser(result.user);
  }, []);

  // 游客模式：后端现场建一个一次性账号，拿到的是正常 token，所有功能都能用
  const signInAsGuest = useCallback(async () => {
    const result = await api.post<AuthResponse>('/auth/guest');
    await saveToken(result.token);
    setUser(result.user);
  }, []);

  // 游客账号没有密码，退出后反正登不回来，顺手把账号和它的数据一起删掉
  const signOut = useCallback(async () => {
    if (user?.guest) {
      try {
        await api.del('/auth/account');
      } catch {
        /* 已经注销过或网络失败都不拦退出 */
      }
    }
    await clearToken();
    setUser(null);
  }, [user]);

  // 改完昵称后拉一次最新的用户信息，页面上就不用各自记状态
  const refreshUser = useCallback(async () => {
    const { user: me } = await api.get<{ user: User }>('/auth/me');
    setUser(me);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, ready, signIn, signUp, signInAsGuest, signOut, refreshUser }),
    [user, ready, signIn, signUp, signInAsGuest, signOut, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return value;
}
