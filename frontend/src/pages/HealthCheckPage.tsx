import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { API_URL } from '../config/api';
import { ROUTES } from '../routes/paths';

type Health =
  | { state: 'loading' }
  | { state: 'ok'; status: string }
  | { state: 'error' };

async function fetchHealth(): Promise<Health> {
  try {
    const response = await fetch(`${API_URL}/health`);
    if (!response.ok) return { state: 'error' };
    const data = await response.json();
    return { state: 'ok', status: data.status };
  } catch {
    return { state: 'error' };
  }
}

export function HealthCheckPage() {
  const [health, setHealth] = useState<Health>({ state: 'loading' });

  useEffect(() => {
    let active = true;
    void fetchHealth().then((result) => { if (active) setHealth(result); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <Navbar variant="solid" />
      <main className="cb-container" style={{ paddingBlock: '48px' }}>
        <h1 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>Crambridge – dev</h1>
        {health.state === 'loading' && <p>Checking API…</p>}
        {health.state === 'ok' && <p>API status: {health.status}</p>}
        {health.state === 'error' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span>Cannot reach the API. Make sure the backend is running.</span>
            <Button variant="secondary" onClick={() => {
              setHealth({ state: 'loading' });
              void fetchHealth().then(setHealth);
            }}>
              Retry
            </Button>
          </div>
        )}
        <div style={{ marginTop: '24px' }}>
          <Link to={ROUTES.HOME}>
            <Button variant="primary">Back to Landing Page</Button>
          </Link>
        </div>
      </main>
    </div>
  );
}
