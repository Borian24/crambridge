import { useEffect, useState, type SubmitEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { SubjectPicker, WorkspacePage } from '../components/layout/WorkspacePage';
import { Button } from '../components/ui/Button';
import { AccountError } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import { useRolePreview } from '../context/RolePreview';
import { ROUTES } from '../routes/paths';
import './TutorProfilePage.css';

type Choice = { id: number; name: string };
type Options = { subjects: Choice[]; levels: Choice[] };
type Draft = {
  title: string;
  description: string;
  subject_ids: number[];
  education_level_id: number | null;
  lesson_format: '' | 'online' | 'in_person' | 'hybrid';
  hourly_price_amount: string;
  lesson_conditions: string;
};
type SavedOffer = Omit<Draft, 'lesson_format' | 'hourly_price_amount'> & {
  id: number;
  lesson_format: Exclude<Draft['lesson_format'], ''> | null;
  hourly_price_amount: string | null;
  visibility_status: 'draft' | 'published' | 'hidden';
  featured?: boolean;
};
const MY_OFFERS = '/tutors/me/offers';
const EMPTY: Draft = {
  title: '', description: '', subject_ids: [], education_level_id: null, lesson_format: '',
  hourly_price_amount: '', lesson_conditions: '',
};

const formats = { online: 'Online', in_person: 'In-Person', hybrid: 'Hybrid' };

export function TutorOffersPage() {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role === 'tutor';
  const [offers, setOffers] = useState<SavedOffer[]>();
  const [options, setOptions] = useState<Options>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState<number>();
  const location = useLocation();
  useEffect(() => {
    let active = true;
    Promise.all([accountRequest<SavedOffer[]>(MY_OFFERS), accountRequest<Options>('/catalogue/lesson-options')])
      .then(([result, choices]) => { if (active) { setOffers(result); setOptions(choices); } })
      .catch(() => { if (active) setError('Could not load your offers.'); });
    return () => { active = false; };
  }, [accountRequest]);

  const removeDraft = async (offer: SavedOffer) => {
    if (!window.confirm(`Delete "${offer.title || 'Untitled offer'}"?`)) return;
    setDeleting(offer.id);
    setError('');
    setNotice('');
    try {
      await accountRequest(`${MY_OFFERS}/${offer.id}`, undefined, 'DELETE');
      setOffers((items) => items?.filter((item) => item.id !== offer.id));
      setNotice('Draft deleted.');
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.message : 'Could not delete the draft.');
    } finally {
      setDeleting(undefined);
    }
  };
  const setVisibility = async (offer: SavedOffer, visibility_status: 'published' | 'hidden') => {
    try {
      const saved = await accountRequest<SavedOffer>(`${MY_OFFERS}/${offer.id}`, { visibility_status, featured: false }, 'PUT');
      setOffers(items => items?.map(item => item.id === saved.id ? saved : item));
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.message : 'Could not change visibility.');
    }
  };
  const message = notice || location.state?.notice;
  return (
    <WorkspacePage title="My Tutoring Offers" description="Create, publish, and manage your 1:1 tutoring offers and visibility settings."
      action={<Link className="cb-btn cb-btn--primary" to={ROUTES.TUTOR_OFFER_NEW}>+ Create New Offer</Link>}>
      <div className="cb-workspace__columns">
      <section className="cb-dashboard__card cb-workspace__card">
      <h2>Active &amp; Draft Offers{offers ? ` (${offers.length})` : ''}</h2>
      {message && <p className="cb-tutor__feedback" role="status">{message}</p>}
      {error && <p role="alert" className="cb-tutor__error">{error}</p>}
      {!offers && !error && <p role="status">Loading your offers…</p>}
      {offers?.length === 0 && <p>You have no offers yet.</p>}
      <ul className="cb-workspace__records">
        {offers?.map((offer) => {
          const status = preview && offer.featured ? 'published' : offer.visibility_status;
          const subjects = options?.subjects.filter(option => offer.subject_ids.includes(option.id)).map(option => option.name) ?? [];
          const level = options?.levels.find(option => option.id === offer.education_level_id)?.name;
          return <li className="cb-workspace__record" key={offer.id}>
            <div>
            <strong>{offer.title || 'Untitled offer'}</strong>
            <div className="cb-workspace__choices">
              <span className="cb-dashboard__pill cb-tutor__status">{status}</span>
              {preview && offer.featured && <span className="cb-dashboard__pill cb-dashboard__pill--boosted">Boosted</span>}
            </div>
            <p>{[...subjects, level, offer.lesson_format && formats[offer.lesson_format]].filter(Boolean).join(' · ')}</p>
            {offer.hourly_price_amount !== null && <strong>{offer.hourly_price_amount} PLN / hr</strong>}
            </div>
            <div className="cb-workspace__record-actions">
              <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.TUTOR_OFFERS}/${offer.id}`}>Edit Offer</Link>
              <button type="button" className="cb-workspace__text-action" disabled={!preview}
                onClick={() => { void setVisibility(offer, status === 'published' ? 'hidden' : 'published'); }}>
                {status === 'published' ? 'Hide' : 'Publish'}
              </button>
              {status === 'draft' && <button className="cb-workspace__text-action" type="button" disabled={deleting !== undefined}
                onClick={() => { void removeDraft(offer); }}>Delete draft</button>}
            </div>
          </li>;
        })}
      </ul>
      </section>
      <aside className="cb-dashboard__card cb-workspace__card">
        <h2>Visibility &amp; Search Boost</h2>
        <h3 className="cb-workspace__kicker">Visibility plan (non-student tutor)</h3>
        <span className="cb-dashboard__pill">{preview ? '✓ Visibility Subscription Active' : 'Subscription unavailable'}</span>
        <p>{preview ? 'Active through Dec 24, 2026 (auto-renews monthly)' : 'Visibility requires an eligible account or listing plan.'}</p>
        <hr />
        <h3>Search Ranking Boost (Optional)</h3>
        {preview && <p>✓ Boost Active</p>}
        <p>{preview ? 'Active across all your published offers through Dec 15, 2026 (auto-renews monthly)' : 'Boost status is currently unavailable.'}</p>
        <Link className="cb-btn cb-btn--secondary" to={ROUTES.SETTINGS}>Manage Boost</Link>
      </aside>
      </div>
    </WorkspacePage>
  );
}

export function TutorOfferEditor({ offerId }: { offerId?: string }) {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role === 'tutor';
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [options, setOptions] = useState<Options>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError>();
  const [published, setPublished] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    let active = true;
    const catalogue = accountRequest<Options>('/catalogue/lesson-options');
    const record = offerId ? accountRequest<SavedOffer>(`${MY_OFFERS}/${offerId}`) : Promise.resolve(undefined);
    Promise.all([catalogue, record])
      .then(([choices, offer]) => {
        if (!active) return;
        if (offer && offer.visibility_status !== 'draft' && !preview) {
          setError(new AccountError('This offer is not an editable draft.'));
          return;
        }
        if (offer) setDraft({
          title: offer.title, description: offer.description, subject_ids: offer.subject_ids,
          education_level_id: offer.education_level_id, lesson_format: offer.lesson_format ?? '',
          hourly_price_amount: offer.hourly_price_amount ?? '', lesson_conditions: offer.lesson_conditions,
        });
        if (offer) setPublished(offer.visibility_status === 'published' || Boolean(offer.featured));
        setOptions(choices);
      })
      .catch((problem: unknown) => {
        if (active) setError(problem instanceof AccountError ? problem : new AccountError('Could not load the offer editor.'));
      });
    return () => { active = false; };
  }, [accountRequest, offerId, preview]);

  const change = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
    if (error?.fields[key]) {
      const fields = { ...error.fields };
      delete fields[key];
      setError(Object.keys(fields).length ? new AccountError(error.message, fields, error.status) : undefined);
    }
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (published && (!draft.title.trim() || !draft.subject_ids.length || !draft.education_level_id
      || !draft.lesson_format || Number(draft.hourly_price_amount) <= 0)) {
      setError(new AccountError('To publish, enter a title, subject, education level, lesson format and hourly price.'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await accountRequest<SavedOffer>(
        offerId ? `${MY_OFFERS}/${offerId}` : MY_OFFERS,
        {
          ...draft, lesson_format: draft.lesson_format || null, hourly_price_amount: draft.hourly_price_amount || null,
          ...(preview ? { visibility_status: published ? 'published' : 'draft', featured: false } : {}),
        },
        offerId ? 'PUT' : 'POST',
      );
      navigate(ROUTES.TUTOR_OFFERS, { replace: true, state: { notice: published ? 'Offer saved.' : 'Draft saved.' } });
    } catch (problem) {
      setError(problem instanceof AccountError ? problem : new AccountError('Could not save your draft.'));
    } finally {
      setBusy(false);
    }
  };
  const priceError = error?.fields.hourly_price_amount;
  return (
    <WorkspacePage title={offerId ? 'Edit Tutoring Offer' : 'Create Tutoring Offer'}
      description="Update subject tags, education level, lesson format, hourly rate, and visibility."
      back={{ to: ROUTES.TUTOR_OFFERS, label: 'Back to My Offers',
        onClick: event => { if (dirty && !window.confirm('Discard unsaved changes?')) event.preventDefault(); } }}>
      {error && <p role="alert" className="cb-tutor__error">{error.message}</p>}
      {error?.status === 409 && <p><Link className="cb-btn cb-btn--secondary" to={ROUTES.TUTOR_PROFILE}>Open tutor profile</Link></p>}
      {!options && !error && <p role="status">Loading the offer editor…</p>}
      {options && (
        <form className="cb-workspace__columns" onSubmit={save}>
          <div className="cb-dashboard__card cb-workspace__editor">
          <div className="cb-workspace__field">
          <label htmlFor="offer-title">Offer Title</label>
          <input id="offer-title" maxLength={120} value={draft.title} onChange={(event) => change('title', event.target.value)} />
          </div>
          <SubjectPicker choices={options.subjects} selected={draft.subject_ids} onChange={value => change('subject_ids', value)} />
          {error?.fields.subject_ids && <small className="cb-tutor__error">{error.fields.subject_ids}</small>}
          <div className="cb-workspace__field">
          <label htmlFor="offer-level">Education Level</label>
          <select id="offer-level" value={draft.education_level_id ?? ''}
            onChange={(event) => change('education_level_id', event.target.value ? Number(event.target.value) : null)}>
            <option value="">Select a level</option>
            {options.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
          </select>
          </div>
          <fieldset className="cb-workspace__field">
            <legend>Lesson Format</legend>
            <div className="cb-workspace__choices">
              {(Object.keys(formats) as (keyof typeof formats)[]).map(format => (
                <label key={format} className="cb-workspace__option">
                  <input type="radio" name="lesson-format" checked={draft.lesson_format === format} onChange={() => change('lesson_format', format)} />
                  {format === 'online' ? 'Online · Zoom' : formats[format]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="cb-workspace__field">
          <label htmlFor="offer-price">Hourly Price (PLN)</label>
          <input id="offer-price" type="number" min="0" step="0.01" value={draft.hourly_price_amount}
            onChange={(event) => change('hourly_price_amount', event.target.value)}
            aria-invalid={Boolean(priceError)} aria-describedby={priceError ? 'offer-price-error' : undefined} />
          {priceError && <small className="cb-tutor__error" id="offer-price-error">{priceError}</small>}
          <small>No platform booking fee is added to 1:1 lessons.</small>
          </div>
          <div className="cb-workspace__field">
          <label htmlFor="offer-description">Description</label>
          <textarea id="offer-description" rows={4} maxLength={5000} value={draft.description}
            onChange={(event) => change('description', event.target.value)} />
          </div>
          <div className="cb-workspace__field">
          <label htmlFor="offer-conditions">Lesson conditions</label>
          <textarea id="offer-conditions" rows={3} maxLength={5000} value={draft.lesson_conditions}
            onChange={(event) => change('lesson_conditions', event.target.value)} />
          </div>
          <fieldset className="cb-workspace__field">
            <legend>Visibility Status</legend>
            <label className="cb-workspace__switch"><input type="checkbox" role="switch" checked={published} disabled={!preview}
              onChange={event => { setPublished(event.target.checked); setDirty(true); }} /> Published (Visible to Learners)</label>
          </fieldset>
          </div>
          <aside className="cb-dashboard__card cb-workspace__card">
            <span className="cb-workspace__kicker">Offer Preview &amp; Visibility</span>
            <p><span className="cb-dashboard__pill">{preview ? '✓ Visibility Subscription Active' : 'Publication unavailable'}</span></p>
            {preview && <p>Active through Dec 24, 2026 (auto-renews monthly)</p>}
            <hr />
            <h2>{draft.title || 'Untitled tutoring offer'}</h2>
            <strong className="cb-workspace__amount">{draft.hourly_price_amount || '0.00'} PLN / hr</strong>
            {draft.lesson_format && <span className="cb-dashboard__pill">{formats[draft.lesson_format]}</span>}
            <p>Status: {published ? 'Published' : 'Draft'}</p>
            <div className="cb-workspace__side-actions">
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : published ? 'Save & Publish Changes' : 'Save draft'}</Button>
              <Link className="cb-btn cb-btn--secondary" to={ROUTES.TUTOR_OFFERS}
                onClick={event => { if (dirty && !window.confirm('Discard unsaved changes?')) event.preventDefault(); }}>Cancel</Link>
            </div>
          </aside>
        </form>
      )}
    </WorkspacePage>
  );
}

export function EditTutorOfferPage() {
  const { offerId } = useParams();
  return <TutorOfferEditor key={offerId} offerId={offerId} />;
}
