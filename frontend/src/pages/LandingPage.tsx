import { useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Search, ShieldCheck, Star } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import type { ProfileUser } from '../components/layout/ProfileDropdown';
import { Button } from '../components/ui/Button';
import { ROUTES } from '../routes/paths';
import { SearchSelect } from '../components/ui/SearchSelect';
import './LandingPage.css';

const LEVEL_OPTIONS = [
  { label: 'Primary / Middle School', value: 'school' },
  { label: 'High School / Matura', value: 'high-school' },
  { label: 'University', value: 'university' },
  { label: 'Adult / Professional', value: 'adult' },
];

const FORMAT_OPTIONS = [
  { label: 'Online', value: 'online' },
  { label: 'In-Person', value: 'in-person' },
  { label: 'Hybrid', value: 'hybrid' },
];

const PREVIEW_ROLES: { label: string; user: ProfileUser | null }[] = [
  { label: 'Guest', user: null },
  { label: 'Student', user: { id: 'preview-learner', role: 'learner', name: 'Kacper Nowak', email: 'kacper@example.com' } },
  { label: 'Parent', user: { id: 'preview-parent', role: 'parent', name: 'Anna Kowalska', email: 'anna@example.com' } },
  { label: 'Tutor', user: { id: 'preview-tutor', role: 'tutor', name: 'Dr. Piotr Zielinski', email: 'piotr@example.com' } },
  { label: 'Moderator', user: { id: 'preview-moderator', role: 'moderator', name: 'Ewa Dabrowska', email: 'ewa@example.com' } },
];

export function LandingPage() {
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [format, setFormat] = useState('');
  const [previewUser, setPreviewUser] = useState<ProfileUser | null>();
  const navigate = useNavigate();

  const handleSearch = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (subject.trim()) params.set('q', subject.trim());
    if (level) params.set('level', level);
    if (format) params.set('format', format);
    const query = params.toString();
    navigate(query ? `${ROUTES.TUTORS}?${query}` : ROUTES.TUTORS);
  };

  return (
    <div className="cb-landing">
      <section className="cb-hero">
        <Navbar
          variant="hero"
          preview={previewUser === undefined ? undefined : { user: previewUser, onSignOut: () => setPreviewUser(null) }}
        />

        <div className="cb-container cb-hero__grid">
          {/* Left Column: Headline & Multi-Field Search Bar [5]-[8] */}
          <div className="cb-hero__content">
            <span className="cb-hero__eyebrow">YOUR NEXT CHAPTER.</span>
            <h1 className="cb-hero__title">Big goals. Brighter futures.</h1>
            <p className="cb-hero__subtitle">
              A little guidance goes a long way. Find your confidence, one tutoring
              session at a time.
            </p>

            <form className="cb-search-bar" onSubmit={handleSearch} role="search">
              {/* [5] Subject / Keyword Input */}
              <div className="cb-search-bar__field cb-search-bar__field--grow">
                <Search size={18} className="cb-search-bar__icon" aria-hidden="true" />
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="What do you want to learn? (e.g. Calculus)"
                  aria-label="Subject or keyword"
                />
              </div>

              {/* [6] Level Dropdown */}
              <div className="cb-search-bar__field">
                <SearchSelect
                  value={level}
                  onChange={setLevel}
                  placeholder="Level (e.g. University)"
                  resetLabel="All Levels"
                  options={LEVEL_OPTIONS}
                  ariaLabel="Education level"
                />
              </div>

              {/* [7] Format Dropdown */}
              <div className="cb-search-bar__field">
                <SearchSelect
                  value={format}
                  onChange={setFormat}
                  placeholder="Format (Online / In-Person)"
                  resetLabel="Any Format"
                  options={FORMAT_OPTIONS}
                  ariaLabel="Session format"
                />
              </div>

              {/* [8] Submit Button */}
              <Button type="submit" variant="primary" className="cb-search-bar__submit">
                Search
              </Button>
            </form>
          </div>

          {/* Right Column: [9] UP NEXT & [10] Browse Verified Tutors */}
          <div className="cb-hero__cards">
            {/* [9] UP NEXT Card */}
            <div className="cb-glass-card">
              <div className="cb-glass-card__badge">
                <Calendar size={14} />
                <span>UP NEXT</span>
              </div>
              <div className="cb-glass-card__heading">Mathematics</div>
              <div className="cb-glass-card__sub">Calculus session</div>
              <div className="cb-glass-card__meta">
                <span className="cb-avatar-chip">KN</span>
                <span>Today, 4:00 PM</span>
              </div>
            </div>

            {/* [10] Browse Verified Tutors Card */}
            <Link to={`${ROUTES.TUTORS}?verified=true`} className="cb-glass-card cb-glass-card--link">
              <div className="cb-glass-card__heading">Browse Verified Tutors</div>
              <div className="cb-glass-card__rating">
                <Star size={16} fill="var(--color-warning-gold)" color="var(--color-warning-gold)" />
                <strong>4.9</strong>
                <span>• 12,000+ Completed Lessons</span>
              </div>
              <div className="cb-glass-card__verified">
                <ShieldCheck size={15} />
                <span>Background &amp; credential checked educators</span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      <footer className="cb-preview-bar">
        <div className="cb-container cb-preview-bar__inner">
          <span id="preview-label">Preview Navigation &amp; Screen 30 Dropdown as:</span>
          <div className="cb-preview-bar__buttons" role="group" aria-labelledby="preview-label">
            {PREVIEW_ROLES.map(({ label, user }) => (
              <button
                key={label}
                type="button"
                className="cb-role-chip"
                aria-pressed={previewUser === user}
                onClick={() => setPreviewUser(user)}
              >
                {label}
              </button>
            ))}
            {previewUser !== undefined && (
              <button type="button" className="cb-role-chip" onClick={() => setPreviewUser(undefined)}>
                Exit preview
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
