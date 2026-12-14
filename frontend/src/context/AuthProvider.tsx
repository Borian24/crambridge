import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccountError, identityRequest } from '../config/identity';
import { AuthContext, type AuthUser, type Consent } from './AuthContext';

const CONSENT_KEY = 'crambridge.storage-consent';
const SESSION_KEY = 'crambridge.session';

function storedValue(key: string) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function saveValue(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Keep the session usable in memory if the browser blocks storage.
  }
}

function storedConsent(): Consent | null {
  const value = storedValue(CONSENT_KEY);
  return value === 'allowed' || value === 'declined' ? value : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState(storedConsent);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initialToken] = useState(() => consent === 'allowed' ? storedValue(SESSION_KEY) : null);
  const token = useRef(initialToken);
  const [loading, setLoading] = useState(Boolean(initialToken));

  useEffect(() => {
    const savedToken = token.current;
    if (!savedToken) return;
    let active = true;
    identityRequest<AuthUser>('/users/me', undefined, savedToken)
      .then((account) => {
        if (active && token.current === savedToken) setUser(account);
      })
      .catch((error: unknown) => {
        if (!active || token.current !== savedToken) return;
        if (error instanceof AccountError && (error.status === 401 || error.status === 403)) {
          token.current = null;
          saveValue(SESSION_KEY, null);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const chooseConsent = (choice: Consent) => {
    if (choice === 'declined') saveValue(SESSION_KEY, null);
    saveValue(CONSENT_KEY, choice);
    setConsent(choice);
  };

  const login = async (email: string, password: string, remember: boolean) => {
    const response = await identityRequest<{ access_token: string; user: AuthUser }>('/auth/login', {
      email, password, remember: remember && consent === 'allowed',
    });
    token.current = response.access_token;
    // Keep the token in memory unless the user opted into Remember me.
    saveValue(SESSION_KEY, remember && storedConsent() === 'allowed' ? response.access_token : null);
    setUser(response.user);
    setLoading(false);
    return response.user;
  };

  const logout = async () => {
    const previous = token.current;
    token.current = null;
    saveValue(SESSION_KEY, null);
    setUser(null);
    if (previous) await identityRequest('/auth/logout', {}, previous).catch(() => undefined);
  };

  const approveLearner = async (invitation: string) => {
    await identityRequest('/auth/approve-learner', { token: invitation }, token.current ?? undefined);
  };

  const accountRequest = useCallback(async <T,>(path: string, body?: object, method?: string) => {
    const activeToken = token.current;
    try {
      return await identityRequest<T>(path, body, activeToken ?? undefined, method);
    } catch (error) {
      if (error instanceof AccountError && error.status === 401 && token.current === activeToken) {
        token.current = null;
        saveValue(SESSION_KEY, null);
        setUser(null);
      }
      throw error;
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, consent, chooseConsent, login, logout, approveLearner, accountRequest }}>
      {children}
    </AuthContext.Provider>
  );
}
