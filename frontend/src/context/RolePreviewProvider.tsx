import { useState, type ReactNode } from 'react';
import { AuthContext, useAuth, type AuthUser, type Consent, type UserRole } from './AuthContext';
import { createPreviewRequest } from './previewData';
import { RolePreviewContext } from './RolePreview';

const demoUsers: Record<UserRole, Omit<AuthUser, 'status'>> = {
  learner: { id: 'preview-learner', role: 'learner', name: 'Kacper Nowak', email: 'kacper@example.com' },
  parent: { id: 'preview-parent', role: 'parent', name: 'Anna Kowalska', email: 'anna@example.com' },
  tutor: { id: 'preview-tutor', role: 'tutor', name: 'Dr. Piotr Zielinski', email: 'piotr@example.com' },
  moderator: { id: 'preview-moderator', role: 'moderator', name: 'Ewa Dabrowska', email: 'ewa@example.com' },
};

export function RolePreviewProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [role, selectRole] = useState<UserRole | null>();
  const [accountRequest] = useState(createPreviewRequest);
  const [consent, chooseConsent] = useState<Consent>('declined');

  // Preview data stays in this tab. The real session and API are kept outside this provider.
  const workspace = role === undefined ? auth : {
    ...auth,
    user: role ? { ...demoUsers[role], status: 'active' } : null,
    loading: false,
    consent,
    chooseConsent,
    accountRequest,
    approveLearner: async () => { throw new Error('Exit preview to approve a real invitation.'); },
    logout: async () => { selectRole(null); },
    login: async (...args: Parameters<typeof auth.login>) => {
      const user = await auth.login(...args);
      selectRole(undefined);
      return user;
    },
  };
  return (
    <RolePreviewContext.Provider value={{ role, selectRole }}>
      <AuthContext.Provider value={workspace}>{children}</AuthContext.Provider>
    </RolePreviewContext.Provider>
  );
}
