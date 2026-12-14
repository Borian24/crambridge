import { createContext, useContext } from 'react';

export type UserRole = 'learner' | 'parent' | 'tutor' | 'moderator';
export type Consent = 'allowed' | 'declined';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  consent: Consent | null;
  chooseConsent: (choice: Consent) => void;
  login: (email: string, password: string, remember: boolean) => Promise<AuthUser>;
  logout: () => Promise<void>;
  approveLearner: (invitation: string) => Promise<void>;
  accountRequest: <T>(path: string, body?: object, method?: string) => Promise<T>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
