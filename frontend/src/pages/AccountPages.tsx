import { useState, type ReactNode, type SubmitEvent, type InputHTMLAttributes } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Navbar } from '../components/layout/Navbar';
import { AccountError, identityRequest } from '../config/identity';
import { useAuth, type AuthUser, type UserRole } from '../context/AuthContext';
import { useFamilyView } from '../context/FamilyView';
import { DASHBOARDS, ROUTES } from '../routes/paths';
import './AccountPages.css';

type RegistrationRole = Exclude<UserRole, 'moderator'>;
const roles: { value: RegistrationRole; label: string }[] = [
  { value: 'learner', label: 'Learner' },
  { value: 'parent', label: 'Parent' },
  { value: 'tutor', label: 'Tutor' },
];

function AccountFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Navbar />
      <main className="cb-account cb-container">
        <section className="cb-account__card">
          <h1>{title}</h1>
          {children}
        </section>
      </main>
    </>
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
          <button type="button" onClick={() => setVisible(!visible)}>
            {visible ? 'Hide' : 'Show'} password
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
    <AccountFrame title="Sign in">
      <form className="cb-account__form" onSubmit={submit}>
        <Field label="Email" name="email" type="email" autoComplete="email" required error={error?.fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <label className="cb-account__check">
          <input type="checkbox" name="remember" disabled={consent !== 'allowed'} /> Remember me
        </label>
        {consent === 'declined' && (
          <div>
            <button type="button" className="cb-account__inline-action" onClick={() => chooseConsent('allowed')}>
              Allow optional storage
            </button>
          </div>
        )}
        <FormAlert error={error} />
        <Button type="submit" disabled={saving}>{saving ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <div className="cb-account__links">
        <Link to={ROUTES.FORGOT_PASSWORD}>Forgot password?</Link>
        <Link to={ROUTES.REGISTER} state={location.state}>Create an account</Link>
      </div>
    </AccountFrame>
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
  const [role, setRole] = useState<RegistrationRole>('learner');
  const [birthDate, setBirthDate] = useState('');
  const { saving, error, message, setMessage, handle } = useAccountForm();
  const needsParent = role === 'learner' && requiresParent(birthDate);
  const submit = handle(async (form) => {
    await identityRequest('/auth/register', { ...Object.fromEntries(form), role });
    setMessage(needsParent
      ? 'Check your email to verify your account. Your parent will receive a separate approval link.'
      : 'Check your email to verify your account before signing in.');
  });
  return (
    <AccountFrame title="Create an account">
      {message ? <p role="status">{message}</p> : (
        <form className="cb-account__form" onSubmit={submit}>
          <fieldset className="cb-account__roles">
            <legend>Account type</legend>
            {roles.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <Field label="Full name" name="name" autoComplete="name" required maxLength={200} error={error?.fields.name} />
          <Field label="Email" name="email" type="email" autoComplete="email" required error={error?.fields.email} />
          {role === 'learner' && (
            <Field label="Date of birth" name="birth_date" type="date" autoComplete="bday" required
              value={birthDate} onChange={(event) => setBirthDate(event.target.value)} error={error?.fields.birth_date} />
          )}
          {needsParent && <Field label="Parent email" name="parent_email" type="email" required error={error?.fields.parent_email} />}
          <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required error={error?.fields.password} />
          <FormAlert error={error} />
          <Button type="submit" disabled={saving}>{saving ? 'Creating account…' : 'Create account'}</Button>
        </form>
      )}
      <div className="cb-account__links">
        <Link to={ROUTES.LOGIN} state={location.state}>Sign in</Link>
        {import.meta.env.VITE_TERMS_URL && <a href={import.meta.env.VITE_TERMS_URL}>Terms of service</a>}
        {import.meta.env.VITE_PRIVACY_URL && <a href={import.meta.env.VITE_PRIVACY_URL}>Privacy policy</a>}
        {import.meta.env.VITE_SUPPORT_URL && <a href={import.meta.env.VITE_SUPPORT_URL}>Get support</a>}
      </div>
    </AccountFrame>
  );
}

export function ForgotPasswordPage() {
  const { saving, error, message, setMessage, handle } = useAccountForm();
  const submit = handle(async (form) => {
    const result = await identityRequest<{ message: string }>('/auth/forgot-password', { email: form.get('email') });
    setMessage(result.message);
  });
  return (
    <AccountFrame title="Reset your password">
      <form className="cb-account__form" onSubmit={submit}>
        <Field label="Email" name="email" type="email" autoComplete="email" required error={error?.fields.email} />
        <FormAlert error={error} />
        {message && <p role="status">{message}</p>}
        <Button type="submit" disabled={saving}>{saving ? 'Sending…' : 'Send reset link'}</Button>
      </form>
      <div className="cb-account__links"><Link to={ROUTES.LOGIN}>Back to sign in</Link></div>
    </AccountFrame>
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
  const { saving, error, message, setMessage, handle } = useAccountForm();
  const details = linkActions[action];
  const parentAction = action === 'approve-learner';
  const setsPassword = action === 'reset-password' || action === 'accept-moderator';
  const submit = handle(async (form) => {
    if (!token) return;
    if (parentAction) await approveLearner(token);
    else {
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
    <AccountFrame title={details.title}>
      {!token ? <p role="alert">Open the complete link from your email to continue.</p>
        : message ? <p role="status">{message}</p>
          : parentAction && loading ? <p role="status">Restoring your session…</p>
            : parentAction && user?.role !== 'parent' ? (
              <p>Sign in with the invited parent account to approve the learner.</p>
            ) : (
              <form className="cb-account__form" onSubmit={submit}>
                {setsPassword && <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} error={error?.fields.password} />}
                <FormAlert error={error} />
                <Button type="submit" disabled={saving}>{details.button}</Button>
              </form>
            )}
      <div className="cb-account__links">
        <Link to={user ? DASHBOARDS[user.role] : ROUTES.LOGIN}
          state={parentAction && token && !user ? { returnTo: location.pathname + location.hash } : undefined}>
          {user ? 'Go to dashboard' : 'Sign in'}
        </Link>
      </div>
    </AccountFrame>
  );
}

export function SettingsPage() {
  const { user, consent, chooseConsent } = useAuth();
  const { children: linkedChildren } = useFamilyView();
  const location = useLocation();
  const childrenTab = user?.role === 'parent' && new URLSearchParams(location.search).get('tab') === 'children';
  return (
    <AccountFrame title={childrenTab ? 'Linked child accounts' : 'Account settings'}>
      <p>{user?.name} · {user?.email}</p>
      {childrenTab ? (
        <>
          {linkedChildren.length > 0 && <ul>{linkedChildren.map((child) => <li key={child.id}>{child.name}</li>)}</ul>}
          <p>To link a child account, open the invitation sent when the child signed up with your email address.</p>
          <div className="cb-account__links"><Link to={ROUTES.SETTINGS}>Back to account settings</Link></div>
        </>
      ) : (
        <fieldset className="cb-account__settings">
          <legend>Optional browser storage</legend>
          <label><input type="radio" name="storage" checked={consent === 'allowed'} onChange={() => chooseConsent('allowed')} /> Allow</label>
          <label><input type="radio" name="storage" checked={consent === 'declined'} onChange={() => chooseConsent('declined')} /> Decline</label>
        </fieldset>
      )}
    </AccountFrame>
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
