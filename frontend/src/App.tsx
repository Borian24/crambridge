import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { PageSkeleton } from './components/ui/Skeleton';
import { useAuth, type UserRole } from './context/AuthContext';
import { AuthProvider } from './context/AuthProvider';
import { useFamilyView } from './context/FamilyView';
import { FamilyViewProvider } from './context/FamilyViewProvider';
import { useRolePreview } from './context/RolePreview';
import { RolePreviewProvider } from './context/RolePreviewProvider';
import {
  AccountLinkPage, ForgotPasswordPage, LoginPage, RegistrationPage, SettingsPage, StorageConsent,
} from './pages/AccountPages';
import { HealthCheckPage } from './pages/HealthCheckPage';
import { SampleOfferFormPage } from './pages/SampleOfferFormPage';
import { PublicAvailabilityPage, TutorAvailabilityPage } from './pages/AvailabilityPages';
import { LandingPage } from './pages/LandingPage';
import { EditTutorOfferPage, TutorOfferEditor, TutorOffersPage } from './pages/OfferPages';
import { EditResourceDraftPage, ResourceDraftPage, TutorResourcesPage } from './pages/ResourceDraftPage';
import { PublicTutorPage } from './pages/PublicTutorPage';
import { TutorDashboardPage } from './pages/TutorDashboardPage';
import { TutorProfilePage, TutorVerificationPage } from './pages/TutorProfilePage';
import { DASHBOARDS, ROUTES } from './routes/paths';

const PlaceholderPage = lazy(() =>
  import('./pages/PlaceholderPage').then((m) => ({ default: m.PlaceholderPage })),
);

function ProtectedRoute({ children, roles, allowChildView }: {
  children: ReactNode; roles?: UserRole[]; allowChildView?: boolean;
}) {
  const { user, loading } = useAuth();
  const { activeChild } = useFamilyView();
  if (loading) return <PageSkeleton />;
  if (!user) return <Navigate to={ROUTES.LOGIN} replace />;
  const viewingChild = allowChildView && user.role === 'parent' && activeChild;
  if (roles && !roles.includes(user.role) && !viewingChild) {
    return <Navigate to={DASHBOARDS[user.role]} replace />;
  }
  return children;
}

const protectedPages: { path: string; title: string; roles: UserRole[]; allowChildView?: boolean }[] = [
  { path: ROUTES.BOOKINGS, title: 'My bookings', roles: ['learner'], allowChildView: true },
  { path: ROUTES.LIBRARY, title: 'My library', roles: ['learner'], allowChildView: true },
  { path: ROUTES.MESSAGES, title: 'Messages', roles: ['learner', 'tutor'], allowChildView: true },
  { path: ROUTES.PARENT_DASHBOARD, title: 'Parent dashboard', roles: ['parent'] },
  { path: ROUTES.TUTOR_EARNINGS, title: 'Tutor earnings', roles: ['tutor'] },
  { path: ROUTES.MODERATION_QUEUE, title: 'Moderation queue', roles: ['moderator'] },
  { path: ROUTES.MODERATION_RESOLVED, title: 'Resolved cases', roles: ['moderator'] },
];

function Workspace() {
  const preview = useRolePreview();
  const { user } = useAuth();
  return (
    <FamilyViewProvider key={user?.id ?? 'guest'}>
      {preview?.role !== undefined && (
        <aside className="cb-container cb-preview-notice">
          Developer preview · {preview.role === 'learner' ? 'student' : preview.role ?? 'guest'}
          <Link to={ROUTES.HOME} onClick={() => preview.selectRole(undefined)}>Exit preview</Link>
        </aside>
      )}
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path={ROUTES.HOME} element={<LandingPage />} />
          <Route path={ROUTES.TUTORS} element={<PlaceholderPage title="Find Tutors" />} />
          <Route path="/tutors/:tutorId" element={<PublicTutorPage />} />
          <Route path="/tutors/:tutorId/availability" element={<PublicAvailabilityPage />} />
          <Route path={ROUTES.RESOURCES} element={<PlaceholderPage title="Study Resources" />} />
          <Route path="/terms" element={<PlaceholderPage title="Terms of Service" />} />
          <Route path="/privacy" element={<PlaceholderPage title="Privacy Policy" />} />
          <Route path="/support" element={<PlaceholderPage title="Support" />} />
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path={ROUTES.REGISTER} element={<RegistrationPage />} />
          <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
          <Route path={ROUTES.RESET_PASSWORD} element={<AccountLinkPage key="reset" action="reset-password" />} />
          <Route path={ROUTES.VERIFY_EMAIL} element={<AccountLinkPage key="verify" action="verify-email" />} />
          <Route path={ROUTES.APPROVE_LEARNER} element={<AccountLinkPage key="approve" action="approve-learner" />} />
          <Route path={ROUTES.ACCEPT_MODERATOR} element={<AccountLinkPage key="moderator" action="accept-moderator" />} />
          <Route path={ROUTES.SETTINGS} element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path={ROUTES.TUTOR_DASHBOARD} element={
            <ProtectedRoute roles={['tutor']}><TutorDashboardPage /></ProtectedRoute>
          } />
          <Route path={ROUTES.TUTOR_PROFILE} element={
            <ProtectedRoute roles={['tutor']}><TutorProfilePage /></ProtectedRoute>
          } />
          <Route path={ROUTES.TUTOR_VERIFICATION} element={
            <ProtectedRoute roles={['tutor']}><TutorVerificationPage /></ProtectedRoute>
          } />
          <Route path={ROUTES.TUTOR_SCHEDULE} element={
            <ProtectedRoute roles={['tutor']}><TutorAvailabilityPage /></ProtectedRoute>
          } />
          <Route path={ROUTES.TUTOR_OFFERS} element={
            <ProtectedRoute roles={['tutor']}><TutorOffersPage /></ProtectedRoute>
          } />
          <Route path={ROUTES.TUTOR_OFFER_NEW} element={
            <ProtectedRoute roles={['tutor']}><TutorOfferEditor /></ProtectedRoute>
          } />
          <Route path={`${ROUTES.TUTOR_OFFERS}/:offerId`} element={
            <ProtectedRoute roles={['tutor']}><EditTutorOfferPage /></ProtectedRoute>
          } />
        <Route path={ROUTES.TUTOR_RESOURCES} element={
          <ProtectedRoute roles={['tutor']}><TutorResourcesPage /></ProtectedRoute>
        } />
        <Route path={ROUTES.TUTOR_RESOURCE_NEW} element={
            <ProtectedRoute roles={['tutor']}><ResourceDraftPage /></ProtectedRoute>
          } />
        <Route path={`${ROUTES.TUTOR_RESOURCES}/:resourceId`} element={
          <ProtectedRoute roles={['tutor']}><EditResourceDraftPage /></ProtectedRoute>
        } />
          {protectedPages.map(({ path, title, roles, allowChildView }) => (
            <Route key={path} path={path} element={
              <ProtectedRoute roles={roles} allowChildView={allowChildView}>
                <PlaceholderPage title={title} showChildView={allowChildView} />
              </ProtectedRoute>
            } />
          ))}
          <Route path={ROUTES.DEV_HEALTH} element={<HealthCheckPage />} />
          <Route path={ROUTES.DEV_FORM_DEMO} element={<SampleOfferFormPage />} />
          <Route path="*" element={<PlaceholderPage title="Page" />} />
        </Routes>
      </Suspense>
      <StorageConsent />
    </FamilyViewProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        {import.meta.env.DEV
          ? <RolePreviewProvider><Workspace /></RolePreviewProvider>
          : <Workspace />}
      </BrowserRouter>
    </AuthProvider>
  );
}
