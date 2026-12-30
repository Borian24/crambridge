import { useEffect, useState, type ReactNode, type SubmitEvent, type InputHTMLAttributes } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { WorkspacePage } from '../components/layout/WorkspacePage';
import { AccountError, identityRequest } from '../config/identity';
import { useAuth, type AuthUser, type UserRole } from '../context/AuthContext';
import { useFamilyView } from '../context/FamilyView';
import { useRolePreview } from '../context/RolePreview';
import { DASHBOARDS, ROUTES } from '../routes/paths';
import './AccountPages.css';


type RegistrationRole = Exclude<UserRole, 'moderator'>;
const roles: { value: RegistrationRole; label: string }[] = [
  { value: 'learner', label: 'Student' },
  { value: 'parent', label: 'Parent' },
  { value: 'tutor', label: 'Tutor' },
];

function AuthFrame({ title, description, mode, switchAccount, children }: {
  title: string; description?: string; mode?: 'registration' | 'recovery'; switchAccount?: ReactNode; children: ReactNode;
}) {
  return (
    <div className={`cb-auth cb-auth--${mode ?? 'login'}`}>
      <aside className="cb-auth__story">
        <Link className="cb-auth__logo" to={ROUTES.HOME}>Crambridge</Link>
        <div>
          <strong className="cb-auth__eyebrow">YOUR NEXT CHAPTER</strong>
          <p className="cb-auth__slogan">Big goals.<br />Brighter futures.</p>
          <p className="cb-auth__intro">A little guidance goes a long way. Find your confidence, one tutoring session at a time.</p>
          <section className="cb-auth__sample" aria-label="Sample lesson">
            <header><small>UP NEXT</small><span className="cb-dashboard__pill cb-dashboard__pill--boosted">Mathematics</span></header>
            <strong>Let’s make algebra click.</strong>
            <p>1:1 tutoring · Today, 4:00 PM</p>
            <p>Your next “I get it!” moment is waiting.</p>
          </section>
        </div>
        <small>Built for your potential. Here for your progress.</small>
      </aside>
      <div className="cb-auth__side">
        {switchAccount && <div className="cb-auth__switch">{switchAccount}</div>}
        <main className="cb-auth__content">
          <h1>{title}</h1>
          {description && <p className="cb-auth__description">{description}</p>}
          {children}
        </main>
        <footer className="cb-auth__footer">
          <small>© 2026 Crambridge</small>
          {import.meta.env.VITE_SUPPORT_URL
            ? <a href={import.meta.env.VITE_SUPPORT_URL}>Need a hand? Get in touch</a>
            : <small>Need a hand? Get in touch</small>}
        </footer>
      </div>
    </div>
  );
}

function AuthSubmit({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return <Button className="cb-auth__submit" type="submit" disabled={disabled}>{children}<ArrowRight size={17} aria-hidden="true" /></Button>;
}

function AuthTerms({ registering = false }: { registering?: boolean }) {
  const terms = import.meta.env.VITE_TERMS_URL;
  const privacy = import.meta.env.VITE_PRIVACY_URL;
  return (
    <p className="cb-auth__terms">
      {registering ? 'By creating an account' : 'By continuing'}, you agree to our{' '}
      {terms ? <a href={terms}>Terms of Service</a> : 'Terms of Service'} and{' '}
      {privacy ? <a href={privacy}>Privacy Policy</a> : 'Privacy Policy'}.
    </p>
  );
}

function Field({ label, error, type, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  name: string;
  label: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  return (
    <div className="cb-account__field">
      <label htmlFor={props.name}>{label}</label>
      <div className="cb-account__input">
        <input
          {...props}
          id={props.name}
          type={password && visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${props.name}-error` : undefined}
        />
        {password && (
          <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        )}
      </div>
      {error && <small id={`${props.name}-error`} className="cb-account__error">{error}</small>}
    </div>
  );
}

function useAccountForm() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<AccountError>();
  const [message, setMessage] = useState('');
  const handle = (action: (form: FormData) => Promise<void>) =>
    async (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setSaving(true);
      setError(undefined);
      setMessage('');
      try {
        await action(form);
      } catch (problem) {
        setError(problem instanceof AccountError ? problem : new AccountError('Please try again.'));
      } finally {
        setSaving(false);
      }
    };
  return { saving, error, message, setMessage, handle };
}

function FormAlert({ error }: { error?: AccountError }) {
  return error ? <p role="alert" className="cb-account__error">{error.message}</p> : null;
}

export function LoginPage() {
  const { login, consent, chooseConsent, user, loading } = useAuth();
  const { saving, error, handle } = useAccountForm();
  const location = useLocation();
  const navigate = useNavigate();
  if (loading) return <p role="status">Restoring your session…</p>;
  if (user) return <Navigate to={DASHBOARDS[user.role]} replace />;

  const submit = handle(async (form) => {
    const account = await login(String(form.get('email')), String(form.get('password')), form.has('remember'));
    const returnTo: unknown = location.state?.returnTo;
    navigate(
      account.role === 'parent' && typeof returnTo === 'string' && returnTo.startsWith(`${ROUTES.APPROVE_LEARNER}#`)
        ? returnTo
        : DASHBOARDS[account.role],
      { replace: true },
    );
  });
  return (
    <AuthFrame title="Welcome back" description="Your next breakthrough starts here."
      switchAccount={<>New to Crambridge? <Link to={ROUTES.REGISTER} state={location.state}>Create an account</Link></>}>
      <form className="cb-account__form" onSubmit={submit}>
        <Field label="Email address" name="email" type="email" autoComplete="email" placeholder="you@example.com" required error={error?.fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
        <div className="cb-auth__form-options">
        <label className="cb-account__check">
          <input type="checkbox" name="remember" disabled={consent !== 'allowed'} /> Remember me
        </label>
        <Link to={ROUTES.FORGOT_PASSWORD}>Forgot password?</Link>
        </div>
        {consent === 'declined' && (
          <div>
            <button type="button" className="cb-account__inline-action" onClick={() => chooseConsent('allowed')}>
              Allow optional storage
            </button>
          </div>
        )}
        <FormAlert error={error} />
        
        {error?.status === 401 && (
            <p className="cb-account__hint">
            Forgot your password? <Link to={ROUTES.FORGOT_PASSWORD}>Reset it</Link>
          </p>
        )}

        <AuthSubmit disabled={saving}>{saving ? 'Signing in…' : 'Sign in'}</AuthSubmit>
      </form>
      <AuthTerms />
    </AuthFrame>
  );
}

function requiresParent(value: string) {
  const current = new Date();
  const cutoff = new Date(current.getFullYear() - 13, current.getMonth(), current.getDate());
  const [year, month, day] = value.split('-').map(Number);
  return value !== '' && new Date(year, month - 1, day) > cutoff;
}

export function RegistrationPage() {
  const location = useLocation();
  const { accountRequest } = useAuth();
  const { reloadChildren } = useFamilyView();
  const preview = useRolePreview();
  const parentEmail = typeof location.state?.parentEmail === 'string' ? location.state.parentEmail : '';
  const [role, setRole] = useState<RegistrationRole>('learner');
  const [birth, setBirth] = useState({ day: '', month: '', year: '' });
  const birthDate = birth.day && birth.month && birth.year
    ? `${birth.year}-${birth.month.padStart(2, '0')}-${birth.day.padStart(2, '0')}` : '';
  const { saving, error, message, setMessage, handle } = useAccountForm();
  const needsParent = role === 'learner' && requiresParent(birthDate);
  const submit = handle(async (form) => {
    const registration = { ...Object.fromEntries(form), role, ...(role === 'learner' ? { birth_date: birthDate } : {}) };
    if (preview?.role !== undefined) {
      if (preview.role !== 'parent' || !needsParent) throw new AccountError('Exit developer preview to register a real account.');
      await accountRequest('/auth/register', registration);
      reloadChildren();
      setMessage('Sample child account added in developer preview.');
      return;
    }
    await identityRequest('/auth/register', registration);
    setMessage(needsParent
      ? 'Check your email to verify your account. Your parent will receive a separate approval link.'
      : 'Check your email to verify your account before signing in.');
  });
  return (
    <AuthFrame title="Create your account" description="Your brighter future starts here." mode="registration"
      switchAccount={<>Already have an account? <Link to={ROUTES.LOGIN} state={location.state}>Sign in</Link></>}>
      {message ? <p role="status">{message}</p> : (
        <form className="cb-account__form" onSubmit={submit}>
          <fieldset className="cb-account__roles">
            <legend>I’m creating an account as a</legend>
            {roles.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <Field label="Full name" name="name" autoComplete="name" placeholder="Enter your full name" required maxLength={200} error={error?.fields.name} />
          <Field label="Email address" name="email" type="email" autoComplete="email" placeholder="you@example.com" required error={error?.fields.email} />
          {role === 'learner' && (
            <fieldset className="cb-auth__birth">
              <legend>Date of birth</legend>
              <select aria-label="Birth day" autoComplete="bday-day" required value={birth.day}
                onChange={event => setBirth({ ...birth, day: event.target.value })}>
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => <option key={i}>{i + 1}</option>)}
              </select>
              <select aria-label="Birth month" autoComplete="bday-month" required value={birth.month}
                onChange={event => setBirth({ ...birth, month: event.target.value })}>
                <option value="">Month</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>{new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2026, i, 1))}</option>
                ))}
              </select>
              <select aria-label="Birth year" autoComplete="bday-year" required value={birth.year}
                onChange={event => setBirth({ ...birth, year: event.target.value })}>
                <option value="">Year</option>
                {Array.from({ length: 121 }, (_, i) => <option key={i}>{new Date().getFullYear() - i}</option>)}
              </select>
              {error?.fields.birth_date && <small className="cb-account__error">{error.fields.birth_date}</small>}
            </fieldset>
          )}
          {needsParent && <>
            <Field label="Parent email" name="parent_email" type="email" placeholder="parent@example.com"
              defaultValue={parentEmail} required error={error?.fields.parent_email} />
            <small>Required for students under 13.</small>
          </>}
          <Field label="Password" name="password" type="password" autoComplete="new-password" placeholder="Create a password"
            minLength={8} required error={error?.fields.password} />
          <small>Use at least 8 characters.</small>
          <FormAlert error={error} />
          <AuthSubmit disabled={saving}>{saving ? 'Creating account…' : `Create ${role === 'learner' ? 'student' : role} account`}</AuthSubmit>
        </form>
      )}
      <div className="cb-account__links">
        {parentEmail && (
          <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.SETTINGS}?tab=children`}>Back to linked children</Link>
        )}
      </div>
      <AuthTerms registering />
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const { saving, error, message, setMessage, handle } = useAccountForm();
  const { state } = useLocation();
  const submit = handle(async (form) => {
    const result = await identityRequest<{ message: string }>('/auth/forgot-password', { email: form.get('email') });
    setMessage(result.message);
  });
  return (
    <AuthFrame title="Forgot password?" mode="recovery"
      description="Enter the email address for your account and we’ll send you a password reset link.">
      <form className="cb-account__form" onSubmit={submit}>
        <Field label="Email address" name="email" type="email" autoComplete="email" placeholder="you@example.com"
          defaultValue={typeof state?.email === 'string' ? state.email : undefined} required error={error?.fields.email} />
        <FormAlert error={error} />
        {message && <p role="status">{message}</p>}
        <AuthSubmit disabled={saving}>{saving ? 'Sending…' : 'Send reset link'}</AuthSubmit>
      </form>
      <div className="cb-account__links"><Link to={ROUTES.LOGIN}>Back to sign in</Link></div>
    </AuthFrame>
  );
}

const linkActions = {
  'verify-email': { title: 'Verify your email', button: 'Verify email', success: 'Your email is verified.' },
  'reset-password': { title: 'Set a new password', button: 'Save password', success: 'Your password has been updated.' },
  'accept-moderator': { title: 'Set up your moderator account', button: 'Accept invitation', success: 'Your moderator account is ready.' },
  'approve-learner': { title: 'Approve a learner account', button: 'Approve account', success: 'The learner account is linked to your account.' },
};

export function AccountLinkPage({ action }: { action: keyof typeof linkActions }) {
  const location = useLocation();
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  const { user, loading, approveLearner } = useAuth();
  const { reloadChildren } = useFamilyView();
  const { saving, error, message, setMessage, handle } = useAccountForm();
  const details = linkActions[action];
  const parentAction = action === 'approve-learner';
  const setsPassword = action === 'reset-password' || action === 'accept-moderator';
  const submit = handle(async (form) => {
    if (!token) return;
    if (parentAction) {
      await approveLearner(token);
      reloadChildren();
    } else {
      const account = await identityRequest<AuthUser | undefined>(`/auth/${action}`, {
        token, ...(setsPassword ? { password: form.get('password') } : {}),
      });
      if (account?.status === 'awaiting_parent_link') {
        setMessage('Your email is verified. Your parent still needs to approve your account.');
        return;
      }
    }
    setMessage(details.success);
  });
  return (
    <AuthFrame title={details.title} mode="recovery">
      {!token ? <p role="alert">Open the complete link from your email to continue.</p>
        : message ? <p role="status">{message}</p>
          : parentAction && loading ? <p role="status">Restoring your session…</p>
            : parentAction && user?.role !== 'parent' ? (
              <p>Sign in with the invited parent account to approve the learner.</p>
            ) : (
              <form className="cb-account__form" onSubmit={submit}>
                {setsPassword && <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} error={error?.fields.password} />}
                <FormAlert error={error} />
                <AuthSubmit disabled={saving}>{details.button}</AuthSubmit>
              </form>
            )}
      <div className="cb-account__links">
        <Link to={user ? DASHBOARDS[user.role] : ROUTES.LOGIN}
          state={parentAction && token && !user ? { returnTo: location.pathname + location.hash } : undefined}>
          {user ? 'Go to dashboard' : 'Sign in'}
        </Link>
      </div>
    </AuthFrame>
  );
}

export function SettingsPage() {
  const { user, consent, chooseConsent, accountRequest, logout } = useAuth();
  const { children: linkedChildren } = useFamilyView();
  const location = useLocation();
  const preview = useRolePreview()?.role === 'tutor';
  const { handle, saving, message, setMessage, error } = useAccountForm();

  const [exportError, setExportError] = useState('');
  const exportData = async () => {
    setExportError('');
    try {
      const data = await accountRequest<object>('/users/me/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'crambridge-export.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Could not export your data. Try again in a moment.');
    }
  };



  const childrenTab = user?.role === 'parent' && new URLSearchParams(location.search).get('tab') === 'children';

    type Deletion = { status: string; reason: string; next_action: string; erasure_due_at: string | null };
  const [deletion, setDeletion] = useState<Deletion>();
  const [deletionError, setDeletionError] = useState('');
  const requestDeletion = async () => {
    if (!window.confirm('Delete your Crambridge account? You will lose access immediately once it is approved.')) return;
    setDeletionError('');
    try {
      setDeletion(await accountRequest<Deletion>('/users/me', undefined, 'DELETE'));
    } catch {
      setDeletionError('Could not request deletion. Try again in a moment.');
    }
  };

  const [childDeletions, setChildDeletions] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!childrenTab) return;
    accountRequest<{ id: string; name: string }[]>('/parents/children/deletion-requests')
      .then(setChildDeletions)
      .catch(() => setChildDeletions([]));
  }, [childrenTab, accountRequest]);
  const approveChildDeletion = async (id: string) => {
    await accountRequest(`/parents/children/${id}/deletion/approve`, {});
    setChildDeletions((children) => children.filter((child) => child.id !== id));
  };

  const resendInvitation = handle(async (form) => {
    const result = await accountRequest<{ message: string }>('/parents/children/link', { email: form.get('email') });
    setMessage(result.message);
  });
  return (
    <WorkspacePage title={childrenTab ? 'Linked child accounts' : 'Account & Platform Settings'}
      description={childrenTab ? undefined : 'Manage your account security, connected external services, subscriptions, and GDPR privacy rights.'}
      back={childrenTab ? { to: ROUTES.SETTINGS, label: 'Back to account settings' } : undefined}>
      {childrenTab ? (
        <section className="cb-dashboard__card cb-workspace__card cb-account__child-card">
          <p>{user?.name} · {user?.email}</p>
          {linkedChildren.length > 0 && <ul>{linkedChildren.map((child) => <li key={child.id}>{child.name}</li>)}</ul>}
          {childDeletions.length > 0 && <>
            <h2>Account deletion requests</h2>
            <ul>{childDeletions.map((child) => (
              <li key={child.id}>
                {child.name}{' '}
                <Button type="button" variant="secondary" onClick={() => approveChildDeletion(child.id)}>Approve deletion</Button>
              </li>
            ))}</ul>
          </>}
          <p>Register a new learner under 13 with your parent email. Confirm the link from the invitation sent to you.</p>
          <Link className="cb-btn cb-btn--primary" to={ROUTES.REGISTER} state={{ parentEmail: user?.email }}>Register a child account</Link>
          <h2>Resend an approval link</h2>
          <form className="cb-account__form" onSubmit={resendInvitation}>
            <Field label="Child’s email" name="email" type="email" required />
            <Button type="submit" variant="secondary" disabled={saving}>Resend approval link</Button>
            <FormAlert error={error} />
            {message && <p role="status">{message}</p>}
          </form>
          <div className="cb-account__links">
            <Link className="cb-btn cb-btn--secondary" to={ROUTES.SETTINGS}>Back to account settings</Link>
          </div>
        </section>
      ) : (
        <div className="cb-workspace__columns cb-settings__columns">
          <div className="cb-workspace__stack">
            <section className="cb-dashboard__card cb-workspace__card">
              <h2>Account &amp; Security</h2>
              <dl className="cb-settings__details">
                <div><dt>Full Name</dt><dd>{user?.name}</dd></div>
                <div><dt>Email Address</dt><dd>{user?.email} {user?.status === 'active' && <span className="cb-dashboard__pill">Verified</span>}</dd></div>
                <div><dt>Account Role</dt><dd className="cb-tutor__status">{user?.role === 'learner' ? 'Student' : user?.role}</dd></div>
                <div><dt>Password</dt><dd>•••••••••••• <Link className="cb-btn cb-btn--secondary" to={ROUTES.FORGOT_PASSWORD}
                  state={{ email: user?.email }}>Reset Password</Link></dd></div>
              </dl>
              {user?.role === 'parent' && <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.SETTINGS}?tab=children`}>Manage child accounts</Link>}
            </section>
            {(user?.role === 'tutor' || user?.role === 'learner') && (
              <section className="cb-dashboard__card cb-workspace__card">
                <h2>External Service Integrations</h2>
                <div className="cb-settings__item">
                  <div><h3>Google Calendar {preview && <span className="cb-dashboard__pill">Connected</span>}</h3><p>{preview ? 'Automatically syncs confirmed, rescheduled, and cancelled bookings.' : 'Calendar integration is currently unavailable.'}</p></div>
                  <Button type="button" variant="secondary" disabled>{preview ? 'Revoke Access' : 'Connect Calendar'}</Button>
                </div>
                {user.role === 'tutor' && <div className="cb-settings__item">
                  <div><h3>Zoom Video Conferencing {preview && <span className="cb-dashboard__pill">Connected</span>}</h3><p>{preview ? 'Required to generate online meeting links for confirmed lessons.' : 'Zoom integration is currently unavailable.'}</p></div>
                  <Button type="button" variant="secondary" disabled>{preview ? 'Disconnect Zoom' : 'Connect Zoom'}</Button>
                </div>}
              </section>
            )}
            <section className="cb-dashboard__card cb-workspace__card">
              <h2>Privacy &amp; GDPR Data Rights</h2>
              <div className="cb-settings__item">
                <div><h3>Export Account Data</h3><p>Download a machine-readable JSON export of your account data.</p></div>
                    <Button type="button" variant="secondary" onClick={exportData}>Export Data (JSON)</Button>
              </div>
              {exportError && <p role="alert" className="cb-account__error">{exportError}</p>}
              <div className="cb-settings__item">
                <div><h3>Permanent Account Deletion</h3><p>Request deletion of your account data.</p></div>
              <Button type="button" variant="secondary" onClick={requestDeletion}>Request Account Deletion</Button>
              </div>
              {deletionError && <p role="alert" className="cb-account__error">{deletionError}</p>}
              {deletion && (
                <div role="status">
                  <p><strong>{deletion.reason}</strong> {deletion.next_action}</p>
                  {deletion.erasure_due_at && <p>Erasure deadline: {new Date(deletion.erasure_due_at).toLocaleDateString()}</p>}
                  {deletion.status === 'approved' && <Button type="button" onClick={logout}>Close</Button>}
                </div>
              )}
              <fieldset className="cb-account__settings">
                <legend>Optional browser storage</legend>
                <label><input type="radio" name="storage" checked={consent === 'allowed'} onChange={() => chooseConsent('allowed')} /> Allow</label>
                <label><input type="radio" name="storage" checked={consent === 'declined'} onChange={() => chooseConsent('declined')} /> Decline</label>
              </fieldset>
            </section>
          </div>
          {user?.role === 'tutor' && <div className="cb-workspace__stack">
            <section className="cb-dashboard__card cb-workspace__card">
              <h2>Payout &amp; Verification Status</h2>
              <p><span className="cb-dashboard__pill">{preview ? 'Stripe Connect Verified' : 'Payout verification unavailable'}</span></p>
              <p>{preview ? 'Payouts in PLN are enabled for bank account PL •••• 4821.' : 'Payout setup is currently unavailable.'}</p>
              <div className="cb-workspace__side-actions"><Button type="button" variant="secondary" disabled>Manage Payout Settings</Button></div>
            </section>
            <section className="cb-dashboard__card cb-workspace__card">
              <h2>Tutor Subscriptions</h2>
              <h3>Platform Visibility Plan</h3>
              <span className="cb-dashboard__pill">{preview ? 'Active (Paid Plan)' : 'Plan status unavailable'}</span>
              <p>{preview ? 'Monthly visibility subscription active through Dec 24, 2026.' : 'Subscription management is currently unavailable.'}</p>
              <h3>Verification Documents &amp; Diplomas</h3>
              <p>Upload an academic diploma or certificate (PDF, PNG or JPG, up to 25 MB).</p>
              {preview && <p className="cb-workspace__file">MSc in Mathematics — University of Wrocław <span className="cb-dashboard__pill">Verified</span></p>}
              <Link className="cb-btn cb-btn--secondary" to={ROUTES.TUTOR_PROFILE}>+ Upload Document or Student ID</Link>
              <hr />
              <h3>Search Ranking Boost</h3>
              {preview && <span className="cb-dashboard__pill">Active</span>}
              <p>{preview ? 'Next renewal: Dec 15, 2026 via Stripe.' : 'Search boost is currently unavailable.'}</p>
              <div className="cb-workspace__side-actions"><Button type="button" variant="secondary" disabled>Manage Subscriptions</Button></div>
            </section>
          </div>}
        </div>
      )}
    </WorkspacePage>
  );
}

export function StorageConsent() {
  const { consent, chooseConsent } = useAuth();
  if (consent) return null;
  return (
    <aside className="cb-storage" aria-label="Browser storage">
      <strong>Browser storage</strong>
      <p>Allow optional storage to use Remember me and stay signed in after restarting your browser.</p>
      <div className="cb-storage__actions">
        <Button type="button" variant="secondary" onClick={() => chooseConsent('declined')}>Decline</Button>
        <Button type="button" onClick={() => chooseConsent('allowed')}>Allow</Button>
      </div>
    </aside>
  );
}
