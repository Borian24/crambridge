import { Link, useLocation } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { ROUTES } from '../routes/paths';
import { useFamilyView } from '../context/FamilyView';

export function PlaceholderPage({ title, showChildView }: { title: string; showChildView?: boolean }) {
  const location = useLocation();
  const { activeChild } = useFamilyView();
  const params = Array.from(new URLSearchParams(location.search).entries());

  return (
    <div>
      <Navbar variant="solid" />
      <main className="cb-container" style={{ paddingBlock: '48px' }}>
        <h1 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>{title}</h1>
        {showChildView && activeChild && <p>Viewing {activeChild.name}’s account</p>}
        <p style={{ color: 'var(--color-text-secondary)' }}>
          Route wired at <code>{location.pathname}</code>. Ready to connect to its feature screen.
        </p>

        {params.length > 0 && (
          <div
            style={{
              marginBlock: '20px',
              padding: '16px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-bg-surface)',
              border: '1px solid var(--color-border)',
            }}
          >
            <strong>Active Search Filters:</strong>
            <ul style={{ marginBottom: 0 }}>
              {params.map(([key, value]) => (
                <li key={key}>
                  <code>{key}</code>: {value}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Link to={ROUTES.HOME}>
          <Button variant="secondary">Back to Landing Page</Button>
        </Link>
      </main>
    </div>
  );
}
