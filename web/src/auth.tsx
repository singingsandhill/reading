import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AuthState, MeUser } from '../../shared/api-types.ts';
import { api, setLoginRequiredHandler } from './api.ts';
import { LoginDialog } from './components/LoginDialog.tsx';
import { NicknameDialog } from './components/NicknameDialog.tsx';

export interface AuthContextValue {
  user: MeUser | null;
  /** 로그인했지만 별칭이 아직 없다 → 닫을 수 없는 별칭 창이 열려 있다. */
  needsNickname: boolean;
  /** 처음 `/auth/me` 응답을 받았는가. 그 전에는 화면을 그리지 않아 데이터를 두 번 불러오지 않는다. */
  ready: boolean;
  /** 로그인·로그아웃·별칭이 바뀔 때만 늘어난다. 사용자별 데이터는 이 값이 바뀌면 다시 불러온다. */
  version: number;
  /** 글쓰기·좋아요 앞에서 부른다. 로그인과 별칭이 모두 갖춰지면 true, 로그인 창을 닫으면 false. */
  requireLogin(): Promise<boolean>;
  login(email: string, adminKey?: string): Promise<void>;
  logout(): Promise<void>;
  saveNickname(nickname: string): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (value === null) throw new Error('useAuth는 AuthProvider 안에서 써야 해요');
  return value;
}

interface State {
  user: MeUser | null;
  needsNickname: boolean;
  ready: boolean;
  version: number;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ user: null, needsNickname: false, ready: false, version: 0 });
  const [loginOpen, setLoginOpen] = useState(false);
  const waiters = useRef<((ok: boolean) => void)[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  const apply = useCallback((next: AuthState) => {
    setState((previous) => {
      const changed =
        JSON.stringify(previous.user) !== JSON.stringify(next.user) || previous.needsNickname !== next.needsNickname;
      return {
        user: next.user,
        needsNickname: next.needsNickname,
        ready: true,
        version: changed ? previous.version + 1 : previous.version,
      };
    });
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await api<AuthState>('/auth/me'));
    } catch {
      apply({ user: null, needsNickname: false });
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 세션이 끝난 상태에서 쓰기가 401을 받으면 상태를 새로 읽고 로그인 창으로 돌아간다(입력해 둔 내용은 그대로 남는다).
  useEffect(() => {
    setLoginRequiredHandler(() => {
      void refresh().then(() => setLoginOpen(true));
    });
    return () => setLoginRequiredHandler(null);
  }, [refresh]);

  // 로그인과 별칭이 모두 갖춰지면 기다리던 쓰기 동작을 이어서 하게 한다.
  useEffect(() => {
    if (state.user !== null && !state.needsNickname && waiters.current.length > 0) {
      const pending = waiters.current;
      waiters.current = [];
      for (const resolve of pending) resolve(true);
    }
  }, [state.user, state.needsNickname]);

  const requireLogin = useCallback((): Promise<boolean> => {
    const current = stateRef.current;
    if (current.user !== null && !current.needsNickname) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      waiters.current.push(resolve);
      if (current.user === null) setLoginOpen(true);
    });
  }, []);

  const closeLogin = useCallback(() => {
    setLoginOpen(false);
    if (stateRef.current.user === null) {
      const pending = waiters.current;
      waiters.current = [];
      for (const resolve of pending) resolve(false);
    }
  }, []);

  const login = useCallback(
    async (email: string, adminKey?: string) => {
      const body = adminKey !== undefined && adminKey !== '' ? { email, adminKey } : { email };
      apply(await api<AuthState>('/auth/login', { method: 'POST', body }));
    },
    [apply],
  );

  const logout = useCallback(async () => {
    await api<{ ok: true }>('/auth/logout', { method: 'POST' });
    apply({ user: null, needsNickname: false });
  }, [apply]);

  const saveNickname = useCallback(
    async (nickname: string) => {
      apply(await api<AuthState>('/users/me/nickname', { method: 'PATCH', body: { nickname } }));
    },
    [apply],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, requireLogin, login, logout, saveNickname, refresh }),
    [state, requireLogin, login, logout, saveNickname, refresh],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {loginOpen && state.user === null && <LoginDialog login={login} onClose={closeLogin} onSuccess={() => setLoginOpen(false)} />}
      {state.user !== null && state.needsNickname && <NicknameDialog save={saveNickname} />}
    </AuthContext.Provider>
  );
}
