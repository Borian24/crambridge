import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, LogOut, Settings, UserPlus, Users } from 'lucide-react';
import { useAuth, type AuthUser } from '../../context/AuthContext';
import { ROUTES } from '../../routes/paths';

interface ProfileDropdownProps {
  user: AuthUser;
  isDarkHeader?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getShortLabel(user: AuthUser): string {
  const activeChild =
    user.role === 'parent' && user.activeChildId
      ? user.linkedChildren?.find((c) => c.id === user.activeChildId)
      : undefined;

  if (activeChild) {
    const parts = activeChild.name.trim().split(/\s+/);
    const first = parts[0];
    const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : '';
    return `${first}${lastInitial} • Student View`;
  }

  const parts = user.name.trim().split(/\s+/);
  const first = parts[0];
  const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : '';
  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);
  return `${first}${lastInitial} • ${roleLabel}`;
}

export function ProfileDropdown({ user, isDarkHeader = false }: ProfileDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { logout, switchChildContext } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate(ROUTES.HOME);
  };

  const primaryChild = user.linkedChildren?.[0];
  const isChildView = user.role === 'parent' && Boolean(user.activeChildId);

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {/* [1] Trigger Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          minHeight: '44px',
          padding: '4px 12px 4px 6px',
          borderRadius: 'var(--radius-pill)',
          border: isDarkHeader
            ? '1px solid var(--color-border-glass)'
            : '1px solid var(--color-border)',
          backgroundColor: isDarkHeader
            ? 'var(--color-bg-glass-light)'
            : 'var(--color-bg-surface)',
          color: isDarkHeader ? 'var(--color-text-inverse)' : 'var(--color-text-primary)',
          cursor: 'pointer',
          fontWeight: 600,
          fontSize: '0.875rem',
        }}
      >
        <span
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            backgroundColor: 'var(--color-brand-olive)',
            color: 'var(--color-text-inverse)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.75rem',
            fontWeight: 700,
          }}
        >
          {getInitials(user.name)}
        </span>
        <span>{getShortLabel(user)}</span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {/* Dropdown Popover (Screen 30) */}
      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: '280px',
            maxWidth: 'calc(100vw - 32px)',
            maxHeight: 'calc(100vh - 84px)',
            overflowY: 'auto',
            backgroundColor: 'var(--color-bg-surface)',
            color: 'var(--color-text-primary)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-lg)',
            zIndex: 50,
          }}
        >
          {/* [2] Identity Header */}
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-bg-page)',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '0.9375rem' }}>{user.name}</div>
            <div
              style={{
                fontSize: '0.8125rem',
                color: 'var(--color-text-secondary)',
                marginTop: '2px',
                wordBreak: 'break-all',
              }}
            >
              {user.email}
            </div>
            <span
              style={{
                display: 'inline-block',
                marginTop: '6px',
                padding: '2px 10px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: 'var(--color-brand-sage-soft)',
                color: 'var(--color-brand-olive)',
                fontSize: '0.75rem',
                fontWeight: 600,
                textTransform: 'capitalize',
              }}
            >
              {user.role}
            </span>
          </div>

          <div style={{ padding: '4px 6px' }}>
            {/* [3] Account & Platform Settings */}
            <Link
              to={ROUTES.SETTINGS}
              role="menuitem"
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.875rem',
                fontWeight: 500,
              }}
            >
              <Settings size={16} />
              <span>Account &amp; Platform Settings</span>
            </Link>

            {/* [4] & [5] Parent-only conditional items */}
            {user.role === 'parent' && (
              <>
                {primaryChild && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      const switchingToChild = !isChildView;
                      await switchChildContext(switchingToChild ? primaryChild.id : null);
                      setOpen(false);
                      navigate(switchingToChild ? ROUTES.BOOKINGS : ROUTES.PARENT_DASHBOARD);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: 'none',
                      background: 'transparent',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: '0.875rem',
                      color: 'var(--color-text-primary)',
                    }}
                  >
                    <Users size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <span>
                      <span style={{ display: 'block', fontWeight: 500 }}>
                        {isChildView
                          ? 'Return to Parent View'
                          : `Switch to ${primaryChild.name.split(' ')[0]}'s View`}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                        {primaryChild.name} • Linked Minor
                      </span>
                    </span>
                  </button>
                )}

                <Link
                  to={`${ROUTES.SETTINGS}?tab=children`}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.875rem',
                    fontWeight: 500,
                  }}
                >
                  <UserPlus size={16} />
                  <span>Link Child Account</span>
                </Link>
              </>
            )}

            <div style={{ height: '1px', backgroundColor: 'var(--color-border)', margin: '4px 0' }} />

            {/* [6] Log Out */}
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                background: 'transparent',
                color: 'var(--color-danger)',
                fontWeight: 600,
                fontSize: '0.875rem',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <LogOut size={16} />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}