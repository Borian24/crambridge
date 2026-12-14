import { createContext, useContext } from 'react';
import type { UserRole } from './AuthContext';

type PreviewRole = UserRole | null | undefined;

export const RolePreviewContext = createContext<{
  role: PreviewRole;
  selectRole: (role: PreviewRole) => void;
} | null>(null);

export function useRolePreview() {
  return useContext(RolePreviewContext);
}
