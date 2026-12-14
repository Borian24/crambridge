import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, LayoutDashboard, LogOut, Settings, UserPlus, Users } from 'lucide-react';
import { useAuth, type AuthUser, type UserRole } from '../../context/AuthContext';
import { useFamilyView } from '../../context/FamilyView';
import { ROUTES } from '../../routes/paths';
import './ProfileDropdown.css';

interface ProfileDropdownProps {
  user: AuthUser;
  isDarkHeader?: boolean;
}

const roleLabels: Record<UserRole, string> = {
  learner: 'Student', parent: 'Parent', tutor: 'Tutor', moderator: 'Moderator',
};

const roleLinks: Record<UserRole, { label: string; to: string }[]> = {
  learner: [
    { label: 'My Bookings', to: ROUTES.BOOKINGS },
    { label: 'My Library', to: ROUTES.LIBRARY },
  ],
  parent: [{ label: 'Parent Dashboard', to: ROUTES.PARENT_DASHBOARD }],
  tutor: [
    { label: 'Tutor Dashboard', to: ROUTES.TUTOR_DASHBOARD },
    { label: 'Edit Tutor Profile', to: ROUTES.TUTOR_PROFILE },
    { label: 'My Offers', to: ROUTES.TUTOR_OFFERS },
  ],
  moderator: [
    { label: 'Moderation Queue', to: ROUTES.MODERATION_QUEUE },
    { label: 'Resolved Cases', to: ROUTES.MODERATION_RESOLVED },
  ],
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0];
  const last = parts.at(-1);
  return (parts.length > 1 ? `${first[0]}${last?.[0]}` : first.slice(0, 2)).toUpperCase();
}

function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts.at(-1)?.[0]}.` : parts[0];
}

export function ProfileDropdown({ user, isDarkHeader = false }: ProfileDropdownProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { logout } = useAuth();
  const { children: linkedChildren, activeChild, selectChild } = useFamilyView();
  const navigate = useNavigate();

  const name = activeChild?.name ?? user.name;
  const label = activeChild ? 'Student View' : roleLabels[user.role];
  const switchView = (childId: string | null) => {
    selectChild(childId);
    setOpen(false);
    navigate(childId ? ROUTES.BOOKINGS : ROUTES.PARENT_DASHBOARD);
  };

  const signOut = () => {
    selectChild(null);
    void logout();
    navigate(ROUTES.HOME);
  };

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  return (
    <div
      className="cb-profile"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`cb-profile__trigger ${isDarkHeader ? 'cb-profile__trigger--dark' : ''}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <span className="cb-profile__initial" aria-hidden="true">{initials(name)}</span>
        <span className="cb-profile__name">{shortName(name)} · {label}</span>
        {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
      </button>
      <div id={panelId} className="cb-profile__panel" hidden={!open}>
        <div className="cb-profile__identity">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <small className="cb-profile__role">{roleLabels[user.role]}</small>
          {activeChild && <small>Viewing {activeChild.name}’s account</small>}
        </div>
        {roleLinks[activeChild ? 'learner' : user.role].map(({ label: linkLabel, to }) => (
          <Link key={to} to={to} onClick={() => setOpen(false)}>
            <LayoutDashboard size={16} aria-hidden="true" /> {linkLabel}
          </Link>
        ))}
        <Link to={ROUTES.SETTINGS} onClick={() => setOpen(false)}>
          <Settings size={16} aria-hidden="true" /> Account &amp; Platform Settings
        </Link>
        {user.role === 'parent' && (
          <>
            {activeChild && (
              <button type="button" onClick={() => switchView(null)}>
                <Users size={16} aria-hidden="true" /> Return to Parent View
              </button>
            )}
            {linkedChildren.filter((child) => child.id !== activeChild?.id).map((child) => (
              <button key={child.id} type="button" onClick={() => switchView(child.id)}>
                <Users size={16} aria-hidden="true" /> Switch to {child.name.split(' ')[0]}’s View
              </button>
            ))}
            <Link to={`${ROUTES.SETTINGS}?tab=children`} onClick={() => setOpen(false)}>
              <UserPlus size={16} aria-hidden="true" /> Link Child Account
            </Link>
          </>
        )}
        <button type="button" className="cb-profile__sign-out" onClick={signOut}>
          <LogOut size={16} aria-hidden="true" /> Log Out
        </button>
      </div>
    </div>
  );
}
