import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { PropsWithChildren } from "react";
import { Platform } from "react-native";

import {
  apiRequest,
  ApiError,
  configureApiSession,
  setAccessToken,
} from "../api/client";
import {
  clearRefreshToken,
  getRefreshToken,
  saveRefreshToken,
} from "./refresh-token";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
}

interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

interface RefreshedTokens {
  accessToken: string;
  refreshToken: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  restoreError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<boolean>;
  verifyEmail: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  retryRestore: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  const clearLocalSession = useCallback(async () => {
    setAccessToken(null);
    setUser(null);
    await clearRefreshToken();
  }, []);

  const refreshSession = useCallback(async () => {
    const storedRefreshToken = await getRefreshToken();
    if (!storedRefreshToken) return false;

    let tokens: RefreshedTokens;
    try {
      tokens = await apiRequest<RefreshedTokens>("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
        authenticated: false,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearLocalSession();
        return false;
      }
      throw error;
    }

    await saveRefreshToken(tokens.refreshToken);
    setAccessToken(tokens.accessToken);
    return true;
  }, [clearLocalSession]);

  useEffect(() => {
    let mounted = true;
    configureApiSession(refreshSession, clearLocalSession);
    setLoading(true);
    setRestoreError(null);

    void (async () => {
      try {
        const storedRefreshToken = await getRefreshToken();
        if (!storedRefreshToken) return;
        if (!(await refreshSession())) return;
        const restoredUser = await apiRequest<AuthUser>("/me");
        if (mounted) setUser(restoredUser);
      } catch (error) {
        if (mounted) setRestoreError(errorMessage(error));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      configureApiSession(null, null);
    };
  }, [clearLocalSession, restoreAttempt, refreshSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    const session = await apiRequest<AuthSession>("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        deviceName: `Pocketwise ${Platform.OS}`,
      }),
      authenticated: false,
    });
    await saveRefreshToken(session.refreshToken);
    setAccessToken(session.accessToken);
    setUser(session.user);
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, name: string) => {
      const result = await apiRequest<{
        message: string;
        developmentVerificationToken?: string;
      }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          name: name.trim() || undefined,
        }),
        authenticated: false,
      });

      if (!result.developmentVerificationToken) return false;
      await apiRequest("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: result.developmentVerificationToken }),
        authenticated: false,
      });
      await signIn(email, password);
      return true;
    },
    [signIn],
  );

  const verifyEmail = useCallback(async (token: string) => {
    await apiRequest("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token: token.trim() }),
      authenticated: false,
    });
  }, []);

  const signOut = useCallback(async () => {
    await apiRequest("/auth/logout", { method: "POST" });
    await clearLocalSession();
  }, [clearLocalSession]);

  const retryRestore = useCallback(() => {
    setRestoreAttempt((attempt) => attempt + 1);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      restoreError,
      signIn,
      signUp,
      verifyEmail,
      signOut,
      retryRestore,
    }),
    [
      user,
      loading,
      restoreError,
      signIn,
      signUp,
      verifyEmail,
      signOut,
      retryRestore,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Could not restore your sign-in.";
}
