import { createContext, useContext } from 'react';

export type LinkedChild = { id: string; name: string };

export const FamilyViewContext = createContext<{
  children: LinkedChild[];
  activeChild?: LinkedChild;
  selectChild: (id: string | null) => void;
  reloadChildren: () => void;
} | null>(null);

export function useFamilyView() {
  const family = useContext(FamilyViewContext);
  if (!family) throw new Error('useFamilyView must be used inside FamilyViewProvider');
  return family;
}
