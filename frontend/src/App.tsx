import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { PageSkeleton } from './components/ui/Skeleton';
import { AuthProvider } from './context/AuthContext';
import { HealthCheckPage } from './pages/HealthCheckPage';
import { LandingPage } from './pages/LandingPage';
import { ROUTES } from './routes/paths';

const PlaceholderPage = lazy(() =>
  import('./pages/PlaceholderPage').then((m) => ({ default: m.PlaceholderPage })),
);

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path={ROUTES.HOME} element={<LandingPage />} />
            <Route path={ROUTES.TUTORS} element={<PlaceholderPage title="Find Tutors" />} />
            <Route path={ROUTES.RESOURCES} element={<PlaceholderPage title="Study Resources" />} />
            <Route path={ROUTES.LOGIN} element={<PlaceholderPage title="Sign In" />} />
            <Route path={ROUTES.REGISTER} element={<PlaceholderPage title="Create Account" />} />
            <Route
              path={ROUTES.SETTINGS}
              element={<PlaceholderPage title="Account & Platform Settings" />}
            />
            <Route path={ROUTES.DEV_HEALTH} element={<HealthCheckPage />} />
            <Route path="*" element={<PlaceholderPage title="Page" />} />
            <Route
              path={ROUTES.PARENT_DASHBOARD}
              element={<PlaceholderPage title="Parent Dashboard" />}
            />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}