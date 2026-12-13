import { createContext, useContext, useState, type ReactNode } from 'react';
import { API_URL } from '../config/api';

export type UserRole = 'student' | 'parent' | 'tutor' | 'moderator';

export interface LinkedChild {
  id: string;
  name: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  linkedChildren?: LinkedChild[];
  activeChildId?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loginAsDemoRole: (role: UserRole | null) => void;
  switchChildContext: (childId: string | null) => Promise<void>;
  logout: () => Promise<void>;
}

const DEMO_USERS: Record<UserRole, AuthUser> = {
  student: {
    id: 'usr-student-1',
    name: 'Kacper Nowak',
    email: 'kacper.nowak@student.edu',
    role: 'student',
  },
  parent: {
    id: 'usr-parent-1',
    name: 'Anna Kowalska',
    email: 'anna.kowalska@example.com',
    role: 'parent',
    linkedChildren: [{ id: 'usr-child-1', name: 'Maja Kowalska' }],
    activeChildId: null,
  },
  tutor: {
    id: 'usr-tutor-1',
    name: 'Dr. Piotr Zielinski',
    email: 'p.zielinski@crambridge.io',
    role: 'tutor',
  },
  moderator: {
    id: 'usr-mod-1',
    name: 'Ewa Dabrowska',
    email: 'ewa.mod@crambridge.io',
    role: 'moderator',
  },
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  const loginAsDemoRole = (role: UserRole | null) => {
    setUser(role ? { ...DEMO_USERS[role] } : null);
  };

  const switchChildContext = async (childId: string | null) => {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            activeChildId: childId,
          }
        : null,
    );

    await fetch(`${API_URL}/auth/switch-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ child_id: childId }),
    }).catch(() => {});
  };

  const logout = async () => {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loginAsDemoRole, switchChildContext, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}