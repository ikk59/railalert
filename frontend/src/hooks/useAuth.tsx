import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { login as apiLogin, logout as apiLogout, getMe } from "@/services/api";

interface AuthState {
  token: string | null;
  user: string | null;
  role: string | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    token: localStorage.getItem("auth_token"),
    user: localStorage.getItem("auth_user"),
    role: localStorage.getItem("auth_role"),
    loading: true,
  });
  const initRef = useRef(false);

  useEffect(() => {
    (async () => {
      const token = localStorage.getItem("auth_token");
      if (!token) {
        setState((s) => ({ ...s, loading: false }));
        return;
      }
      try {
        const me = await getMe();
        setState({ token, user: me.user, role: me.role, loading: false });
      } catch {
        localStorage.removeItem("auth_token");
        localStorage.removeItem("auth_user");
        localStorage.removeItem("auth_role");
        setState({ token: null, user: null, role: null, loading: false });
      } finally {
        initRef.current = true;
      }
    })();
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiLogin(username, password);
    localStorage.setItem("auth_token", res.token);
    localStorage.setItem("auth_user", res.user);
    localStorage.setItem("auth_role", res.role);
    setState({ token: res.token, user: res.user, role: res.role, loading: false });
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_user");
    localStorage.removeItem("auth_role");
    setState({ token: null, user: null, role: null, loading: false });
  }, []);

  return <AuthContext.Provider value={{ ...state, login, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
