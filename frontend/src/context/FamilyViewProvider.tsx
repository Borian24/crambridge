import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { FamilyViewContext, type LinkedChild } from './FamilyView';

export function FamilyViewProvider({ children }: { children: ReactNode }) {
  const { user, accountRequest } = useAuth();
  const parentId = user?.role === 'parent' ? user.id : null;
  const [linked, setLinked] = useState<{ parentId: string; children: LinkedChild[] }>();
  const [selection, setSelection] = useState<{ parentId: string; childId: string }>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!parentId) return;
    let active = true;
    accountRequest<LinkedChild[]>('/users/me/children')
      .then((result) => { if (active) setLinked({ parentId, children: result }); })
      .catch(() => { if (active) setLinked({ parentId, children: [] }); });
    return () => { active = false; };
  }, [accountRequest, parentId, revision]);

  const linkedChildren = linked?.parentId === parentId ? linked.children : [];
  const activeChild = selection?.parentId === parentId
    ? linkedChildren.find((child) => child.id === selection.childId)
    : undefined;
  const selectChild = (id: string | null) => {
    if (parentId && id && linkedChildren.some((child) => child.id === id)) {
      setSelection({ parentId, childId: id });
    } else {
      setSelection(undefined);
    }
  };

  return (
    <FamilyViewContext.Provider value={{
      children: linkedChildren, activeChild, selectChild, reloadChildren: () => setRevision(value => value + 1),
    }}>
      {children}
    </FamilyViewContext.Provider>
  );
}
