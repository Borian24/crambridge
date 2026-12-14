import { useEffect, useState, type SubmitEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { WorkspacePage } from '../components/layout/WorkspacePage';
import { Button } from '../components/ui/Button';
import { AccountError } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../routes/paths';
import './TutorProfilePage.css';

interface Claim {
  id?: number;
  label: string;
  proof_file_id: number | null;
  proof_file_name?: string | null;
  verification_status?: string;
}

interface Profile {
  id?: number;
  experience_description: string;
  profile_image_id: number | null;
  profile_image_name?: string | null;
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
    <WorkspacePage title={title}>
      <section className="cb-dashboard__card cb-workspace__card">{children}</section>
    </WorkspacePage>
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
      const saved = await accountRequest<{ id: number; file_name: string }>(
        `${PROFILE_API}/files?${new URLSearchParams({ name: file.name })}`, file,
      );
      if (field === 'profile-image') {
        setProfile((current) => current && ({ ...current, profile_image_id: saved.id, profile_image_name: saved.file_name }));
      } else {
        editClaim(field, { proof_file_id: saved.id, proof_file_name: saved.file_name });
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
              <span>{profile.profile_image_name ?? 'Profile image'}</span>
              <Button variant="secondary" type="button" disabled={busy}
                onClick={() => { setProfile({ ...profile, profile_image_id: null, profile_image_name: null }); setUpdated(false); }}>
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
                {claim.proof_file_id && <span>{claim.proof_file_name ?? 'Supporting document'}</span>}
                {claim.verification_status && <span>Review status · {claim.verification_status}</span>}
                {claim.proof_file_id && (
                  <Button variant="secondary" type="button" disabled={busy}
                    onClick={() => editClaim(claim.key, { proof_file_id: null, proof_file_name: null })}>Remove document</Button>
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
            {updated && <p className="cb-tutor__feedback" role="status">Profile saved.</p>}
          </div>
        </form>
      )}
    </TutorPage>
  );
}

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
      <Link className="cb-btn cb-btn--secondary" to={ROUTES.TUTOR_PROFILE}>Edit qualifications</Link>
    </TutorPage>
  );
}
