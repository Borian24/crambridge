import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Settings } from 'lucide-react';
import { useAuth, type AuthUser } from '../../context/AuthContext';
import { DASHBOARDS, ROUTES } from '../../routes/paths';
import './ProfileDropdown.css';

export type ProfileUser = Pick<AuthUser, 'id' | 'name' | 'email' | 'role'>;

interface ProfileDropdownProps {
  user: ProfileUser;
  isDarkHeader?: boolean;
  previewSignOut?: () => void;
}

export function ProfileDropdown({ user, isDarkHeader = false, previewSignOut }: ProfileDropdownProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const signOut = () => {
    if (previewSignOut) {
      previewSignOut();
      return;
    }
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
        <span className="cb-profile__initial" aria-hidden="true">{user.name[0]?.toUpperCase()}</span>
        <span className="cb-profile__name">{user.name}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id={panelId} className="cb-profile__panel" hidden={!open}>
        <div className="cb-profile__identity">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <small className="cb-profile__role">
            {previewSignOut && user.role === 'learner' ? 'student' : user.role}
          </small>
        </div>
        <Link to={DASHBOARDS[user.role]} onClick={() => setOpen(false)}>
          <LayoutDashboard size={16} aria-hidden="true" /> Dashboard
        </Link>
        <Link to={ROUTES.SETTINGS} onClick={() => setOpen(false)}>
          <Settings size={16} aria-hidden="true" /> Account settings
        </Link>
        <button type="button" onClick={signOut}>
          <LogOut size={16} aria-hidden="true" /> Sign out
        </button>
      </div>
    </div>
  );
}
