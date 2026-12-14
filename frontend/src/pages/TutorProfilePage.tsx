import { useEffect, useState, type SubmitEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { AccountError } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../routes/paths';
import './TutorProfilePage.css';

interface Claim {
  id?: number;
  label: string;
  proof_file_id: number | null;
  verification_status?: string;
}

interface Profile {
  id?: number;
  experience_description: string;
  profile_image_id: number | null;
  qualifications: Claim[];
}

type EditableProfile = Omit<Profile, 'qualifications'> & { qualifications: (Claim & { key: string })[] };
const PROFILE_API = '/tutors/me/profile';
const EMPTY: Profile = { experience_description: '', profile_image_id: null, qualifications: [] };

function editable(profile: Profile): EditableProfile {
  return {
    ...profile,
    qualifications: profile.qualifications.map((claim) => ({ ...claim, key: String(claim.id) })),
  };
}

function TutorPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Navbar />
      <main className="cb-container cb-tutor">
        <h1>{title}</h1>
        {children}
      </main>
    </>
  );
}

export function TutorProfilePage() {
  const { accountRequest } = useAuth();
  const [profile, setProfile] = useState<EditableProfile>();
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState('');
  const [uploadError, setUploadError] = useState<{ field: string; detail: string }>();

  useEffect(() => {
    let active = true;
    accountRequest<Profile | null>(PROFILE_API)
      .then((result) => { if (active) setProfile(editable(result ?? EMPTY)); })
      .catch(() => { if (active) setError('Could not load your profile. Reload to try again.'); });
    return () => { active = false; };
  }, [accountRequest]);

  const editClaim = (key: string, values: Partial<Claim>) => {
    setProfile((current) => current && ({
      ...current,
      qualifications: current.qualifications.map((claim) => claim.key === key ? { ...claim, ...values } : claim),
    }));
    setUpdated(false);
  };

  const upload = async (field: string, file?: File) => {
    if (!file) return;
    setBusy(true);
    setUploadError(undefined);
    setUpdated(false);
    try {
      const saved = await accountRequest<{ id: number }>(
        `${PROFILE_API}/files?${new URLSearchParams({ name: file.name })}`, file,
      );
      if (field === 'profile-image') {
        setProfile((current) => current && ({ ...current, profile_image_id: saved.id }));
      } else {
        editClaim(field, { proof_file_id: saved.id });
      }
    } catch (problem) {
      setUploadError({
        field,
        detail: problem instanceof AccountError
          ? problem.fields.file ?? problem.message
          : 'Could not upload this file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError('');
    setUpdated(false);
    try {
      const saved = await accountRequest<Profile>(PROFILE_API, {
        experience_description: profile.experience_description,
        profile_image_id: profile.profile_image_id,
        qualifications: profile.qualifications.map(({ id, label, proof_file_id }) => ({ id, label, proof_file_id })),
      }, 'PUT');
      setProfile(editable(saved));
      setUpdated(true);
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <TutorPage title="Tutor profile">
      {error && <p role="alert" className="cb-tutor__error">{error}</p>}
      {updated && <p role="status">Profile saved.</p>}
      {!profile && !error && <p role="status">Loading your profile…</p>}
      {profile && (
        <form className="cb-tutor__form" onSubmit={save}>
          <label htmlFor="tutor-experience">Teaching experience</label>
          <textarea
            id="tutor-experience" rows={6} maxLength={5000} value={profile.experience_description}
            onChange={(event) => {
              setProfile({ ...profile, experience_description: event.target.value });
              setUpdated(false);
            }}
          />
          <label htmlFor="profile-image">Profile image</label>
          <input id="profile-image" type="file" accept="image/png,image/jpeg" disabled={busy}
            onChange={(event) => { void upload('profile-image', event.target.files?.[0]); event.target.value = ''; }} />
          {uploadError?.field === 'profile-image' && <p role="alert" className="cb-tutor__error">{uploadError.detail}</p>}
          {profile.profile_image_id && (
            <div className="cb-tutor__row">
              <span>Image attached</span>
              <Button variant="secondary" type="button" disabled={busy}
                onClick={() => { setProfile({ ...profile, profile_image_id: null }); setUpdated(false); }}>
                Remove image
              </Button>
            </div>
          )}
          <h2>Qualifications</h2>
          {profile.qualifications.map((claim) => (
            <fieldset key={claim.key}>
              <legend>Qualification</legend>
              <label htmlFor={`claim-${claim.key}`}>Qualification name</label>
              <input id={`claim-${claim.key}`} required maxLength={200} value={claim.label}
                onChange={(event) => editClaim(claim.key, { label: event.target.value })} />
              <label htmlFor={`proof-${claim.key}`}>Supporting document</label>
              <input id={`proof-${claim.key}`} type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy}
                onChange={(event) => { void upload(claim.key, event.target.files?.[0]); event.target.value = ''; }} />
              {uploadError?.field === claim.key && <p role="alert" className="cb-tutor__error">{uploadError.detail}</p>}
              <div className="cb-tutor__row">
                {claim.proof_file_id && <span>Private document attached</span>}
                {claim.verification_status && <span>Review status · {claim.verification_status}</span>}
                {claim.proof_file_id && (
                  <Button variant="secondary" type="button" disabled={busy}
                    onClick={() => editClaim(claim.key, { proof_file_id: null })}>Remove document</Button>
                )}
                <Button variant="secondary" type="button" disabled={busy} onClick={() => {
                  setProfile({ ...profile, qualifications: profile.qualifications.filter((item) => item.key !== claim.key) });
                  setUpdated(false);
                }}>Remove qualification</Button>
              </div>
            </fieldset>
          ))}
          <div className="cb-tutor__row">
            <Button type="button" variant="secondary" disabled={busy || profile.qualifications.length >= 30}
              onClick={() => {
                const claim = { key: crypto.randomUUID(), label: '', proof_file_id: null };
                setProfile({ ...profile, qualifications: [...profile.qualifications, claim] });
                setUpdated(false);
              }}>Add qualification</Button>
            <Button type="submit" disabled={busy}>Save profile</Button>
          </div>
        </form>
      )}
    </TutorPage>
  );
}

const dashboardLinks = [
  { title: 'Profile', path: ROUTES.TUTOR_PROFILE, action: 'Edit profile' },
  { title: 'Offers', path: ROUTES.TUTOR_OFFERS, action: 'Manage offers' },
  { title: 'Resources', path: ROUTES.TUTOR_RESOURCES, action: 'Manage resources' },
  { title: 'Schedule', path: ROUTES.TUTOR_SCHEDULE, action: 'Manage availability' },
  { title: 'Verification', path: ROUTES.TUTOR_VERIFICATION, action: 'View qualification status' },
  { title: 'Earnings', path: ROUTES.TUTOR_EARNINGS, action: 'View earnings' },
];

export function TutorVerificationPage() {
  const { accountRequest } = useAuth();
  const [claims, setClaims] = useState<Claim[]>();
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    let active = true;
    accountRequest<Profile | null>(PROFILE_API)
      .then((profile) => { if (active) setClaims(profile?.qualifications ?? []); })
      .catch(() => { if (active) setProblem(true); });
    return () => { active = false; };
  }, [accountRequest]);
  return (
    <TutorPage title="Qualification verification">
      {problem && <p role="alert">Could not load your qualifications.</p>}
      {!claims && !problem && <p role="status">Loading qualifications…</p>}
      {claims?.length === 0 && <p>Add a qualification and supporting document in your tutor profile.</p>}
      <ul className="cb-tutor__slots">
        {claims?.map((claim) => (
          <li key={claim.id}>
            <strong>{claim.label}</strong>
            <span>{claim.proof_file_id ? claim.verification_status : 'Supporting document needed'}</span>
          </li>
        ))}
      </ul>
      <Link to={ROUTES.TUTOR_PROFILE}>Edit qualifications</Link>
    </TutorPage>
  );
}

export function TutorDashboardPage() {
  const { accountRequest, user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>();
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    accountRequest<Profile | null>(PROFILE_API)
      .then((result) => { if (active) setProfile(result); })
      .catch(() => undefined);
    const sources = [
      { path: ROUTES.TUTOR_OFFERS, endpoint: '/tutors/me/offers', label: 'offers' },
      { path: ROUTES.TUTOR_RESOURCES, endpoint: '/tutors/me/resources', label: 'resources' },
      { path: ROUTES.TUTOR_SCHEDULE, endpoint: '/tutors/me/availability', label: 'availability windows' },
    ];
    for (const { path, endpoint, label } of sources) {
      accountRequest<unknown[]>(endpoint)
        .then((records) => {
          if (active) setSummaries((previous) => ({ ...previous, [path]: `${records.length} ${label}` }));
        })
        .catch(() => undefined);
    }
    return () => { active = false; };
  }, [accountRequest, user?.id]);

  return (
    <TutorPage title="Tutor dashboard">
      <div className="cb-tutor__dashboard">
        {dashboardLinks.map((section) => (
          <section key={section.path}>
            <h2>{section.title}</h2>
            {section.path === ROUTES.TUTOR_PROFILE && profile?.experience_description && (
              <p>{profile.experience_description}</p>
            )}
            {summaries[section.path] !== undefined && <p>{summaries[section.path]}</p>}
            <Link to={section.path}>{section.path === ROUTES.TUTOR_PROFILE && profile === null ? 'Create profile' : section.action}</Link>
          </section>
        ))}
      </div>
    </TutorPage>
  );
}
