import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Bell, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../routes/paths';
import { Button } from '../ui/Button';
import { ProfileDropdown, type ProfileUser } from './ProfileDropdown';
import { Notifications } from './Notifications';
import './Navbar.css';

interface NavbarProps {
  variant?: 'hero' | 'solid';
  preview?: { user: ProfileUser | null; onSignOut: () => void };
}

interface NavItem {
  label: string;
  to: string;
}

function getNavItems(user: ProfileUser | null): NavItem[] {
  if (!user) {
    return [
      { label: 'Find Tutors', to: ROUTES.TUTORS },
      { label: 'Study Resources', to: ROUTES.RESOURCES },
    ];
  }

  if (user.role === 'parent') {
    return [{ label: 'Parent Dashboard', to: ROUTES.PARENT_DASHBOARD }];
  }

  if (user.role === 'learner') {
    return [
      { label: 'Find Tutors', to: ROUTES.TUTORS },
      { label: 'Study Resources', to: ROUTES.RESOURCES },
      { label: 'My Bookings', to: ROUTES.BOOKINGS },
      { label: 'My Library', to: ROUTES.LIBRARY },
      { label: 'Messages', to: ROUTES.MESSAGES },
    ];
  }

  if (user.role === 'tutor') {
    return [
      { label: 'Dashboard', to: ROUTES.TUTOR_DASHBOARD },
      { label: 'My Offers', to: ROUTES.TUTOR_OFFERS },
      { label: 'Schedule', to: ROUTES.TUTOR_SCHEDULE },
      { label: 'My Resources', to: ROUTES.TUTOR_RESOURCES },
      { label: 'Messages', to: ROUTES.MESSAGES },
    ];
  }

  return [
    { label: 'Moderation Queue', to: ROUTES.MODERATION_QUEUE },
    { label: 'Resolved', to: ROUTES.MODERATION_RESOLVED },
  ];
}

export function Navbar({ variant = 'solid', preview }: NavbarProps) {
  const { user: signedInUser } = useAuth();
  // The role preview changes this header without creating a session.
  const user = preview ? preview.user : signedInUser;
  const [mobileOpen, setMobileOpen] = useState(false);
  const isHero = variant === 'hero';
  const navItems = getNavItems(user);

  return (
    <header className={`cb-navbar ${isHero ? 'cb-navbar--hero' : 'cb-navbar--solid'}`}>
      <div className="cb-container cb-navbar__inner">
        {/* [1] Logo */}
        <Link to={ROUTES.HOME} className="cb-navbar__logo">
          Crambridge
        </Link>

        {/* [2] Center Navigation Links (Desktop) */}
        <nav className="cb-navbar__links" aria-label="Primary">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                `cb-navbar__link ${isActive ? 'cb-navbar__link--active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* [3] & [4] Right Auth / Profile Controls */}
        <div className="cb-navbar__actions">
          {!user ? (
            <>
              <Link to={ROUTES.LOGIN} className="cb-navbar__desktop-auth">
                <Button variant={isHero ? 'ghost-pill' : 'secondary'}>Sign In</Button>
              </Link>
              <Link to={ROUTES.REGISTER}>
                <Button variant="pill-primary">Get Started</Button>
              </Link>
            </>
          ) : (
            <>
              {preview ? (
                <button type="button" className="cb-navbar__bell" aria-label="Notifications (preview)" disabled>
                  <Bell size={18} aria-hidden="true" />
                </button>
              ) : <Notifications key={user.id} />}
              <ProfileDropdown
                key={user.id}
                user={user}
                isDarkHeader={isHero}
                previewSignOut={preview?.onSignOut}
              />
            </>
          )}

          {/* Mobile Drawer Toggle (< 640px) */}
          <button
            type="button"
            className="cb-navbar__menu-btn"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="cb-navbar__drawer">
          <div className="cb-container cb-navbar__drawer-inner">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="cb-navbar__drawer-link"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            {!user && (
              <Link
                to={ROUTES.LOGIN}
                className="cb-navbar__drawer-link"
                onClick={() => setMobileOpen(false)}
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
