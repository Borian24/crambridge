import { useEffect, useState, type ReactNode, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { AccountError, identityRequest } from '../config/identity';
import { useAuth } from '../context/AuthContext';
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
};
const MY_OFFERS = '/tutors/me/offers';
const EMPTY: Draft = {
  title: '', description: '', subject_ids: [], education_level_id: null, lesson_format: '',
  hourly_price_amount: '', lesson_conditions: '',
};

function OfferFrame({ title, children }: { title: string; children: ReactNode }) {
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

export function TutorOffersPage() {
  const { accountRequest } = useAuth();
  const [offers, setOffers] = useState<SavedOffer[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    accountRequest<SavedOffer[]>(MY_OFFERS)
      .then((result) => { if (active) setOffers(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [accountRequest]);

  return (
    <OfferFrame title="My offers">
      <p><Link className="cb-btn cb-btn--primary" to={ROUTES.TUTOR_OFFER_NEW}>Create a draft</Link></p>
      {error && <p role="alert">Could not load your offers.</p>}
      {!offers && !error && <p role="status">Loading your offers…</p>}
      {offers?.length === 0 && <p>You have no offers yet.</p>}
      <ul className="cb-tutor__slots">
        {offers?.map((offer) => (
          <li key={offer.id}>
            <strong>{offer.title || 'Untitled offer'}</strong>
            <span className="cb-tutor__status">{offer.visibility_status}</span>
            {offer.hourly_price_amount !== null && <span>{offer.hourly_price_amount} PLN/hour</span>}
            {offer.visibility_status === 'draft' && (
              <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.TUTOR_OFFERS}/${offer.id}`}>Edit draft</Link>
            )}
          </li>
        ))}
      </ul>
    </OfferFrame>
  );
}

export function TutorOfferEditor({ offerId }: { offerId?: string }) {
  const { accountRequest } = useAuth();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [options, setOptions] = useState<Options>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError>();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    const catalogue = identityRequest<Options>('/catalogue/lesson-options');
    const record = offerId ? accountRequest<SavedOffer>(`${MY_OFFERS}/${offerId}`) : Promise.resolve(undefined);
    Promise.all([catalogue, record])
      .then(([choices, offer]) => {
        if (!active) return;
        if (offer && offer.visibility_status !== 'draft') {
          setError(new AccountError('This offer is not an editable draft.'));
          return;
        }
        if (offer) setDraft({
          title: offer.title, description: offer.description, subject_ids: offer.subject_ids,
          education_level_id: offer.education_level_id, lesson_format: offer.lesson_format ?? '',
          hourly_price_amount: offer.hourly_price_amount ?? '', lesson_conditions: offer.lesson_conditions,
        });
        setOptions(choices);
      })
      .catch((problem: unknown) => {
        if (active) setError(problem instanceof AccountError ? problem : new AccountError('Could not load the offer editor.'));
      });
    return () => { active = false; };
  }, [accountRequest, offerId]);

  const change = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaved(false);
    if (error?.fields[key]) {
      const fields = { ...error.fields };
      delete fields[key];
      setError(Object.keys(fields).length ? new AccountError(error.message, fields, error.status) : undefined);
    }
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const offer = await accountRequest<SavedOffer>(
        offerId ? `${MY_OFFERS}/${offerId}` : MY_OFFERS,
        {
          ...draft, lesson_format: draft.lesson_format || null, hourly_price_amount: draft.hourly_price_amount || null,
        },
        offerId ? 'PUT' : 'POST',
      );
      if (!offerId) navigate(`${ROUTES.TUTOR_OFFERS}/${offer.id}`, { replace: true });
      else setSaved(true);
    } catch (problem) {
      setError(problem instanceof AccountError ? problem : new AccountError('Could not save your draft.'));
    } finally {
      setBusy(false);
    }
  };
  const priceError = error?.fields.hourly_price_amount;
  return (
    <OfferFrame title={offerId ? 'Edit lesson offer' : 'New lesson offer'}>
      <p><Link to={ROUTES.TUTOR_OFFERS}>Back to my offers</Link></p>
      {error && <p role="alert" className="cb-tutor__error">{error.message}</p>}
      {error?.status === 409 && <p><Link to={ROUTES.TUTOR_PROFILE}>Open tutor profile</Link></p>}
      {saved && <p role="status">Draft saved.</p>}
      {!options && !error && <p role="status">Loading the offer editor…</p>}
      {options && (
        <form className="cb-tutor__form" onSubmit={save}>
          <label htmlFor="offer-title">Offer title</label>
          <input id="offer-title" maxLength={120} value={draft.title} onChange={(event) => change('title', event.target.value)} />
          <label htmlFor="offer-description">Description</label>
          <textarea id="offer-description" rows={4} maxLength={5000} value={draft.description}
            onChange={(event) => change('description', event.target.value)} />
          <fieldset>
            <legend>Subjects</legend>
            {options.subjects.map((subject) => (
              <label key={subject.id}>
                <input type="checkbox" checked={draft.subject_ids.includes(subject.id)} onChange={(event) => {
                  change('subject_ids', event.target.checked
                    ? [...draft.subject_ids, subject.id]
                    : draft.subject_ids.filter((id) => id !== subject.id));
                }} />
                {' '}{subject.name}
              </label>
            ))}
            {error?.fields.subject_ids && <small className="cb-tutor__error">{error.fields.subject_ids}</small>}
          </fieldset>
          <label htmlFor="offer-level">Education level</label>
          <select id="offer-level" value={draft.education_level_id ?? ''}
            onChange={(event) => change('education_level_id', event.target.value ? Number(event.target.value) : null)}>
            <option value="">Select a level</option>
            {options.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
          </select>
          <label htmlFor="offer-format">Lesson format</label>
          <select id="offer-format" value={draft.lesson_format}
            onChange={(event) => change('lesson_format', event.target.value as Draft['lesson_format'])}>
            <option value="">Select a format</option>
            <option value="online">Online</option>
            <option value="in_person">In person</option>
            <option value="hybrid">Hybrid</option>
          </select>
          <label htmlFor="offer-price">Hourly price in PLN</label>
          <input id="offer-price" type="number" min="0" step="0.01" value={draft.hourly_price_amount}
            onChange={(event) => change('hourly_price_amount', event.target.value)}
            aria-invalid={Boolean(priceError)} aria-describedby={priceError ? 'offer-price-error' : undefined} />
          {priceError && <small className="cb-tutor__error" id="offer-price-error">{priceError}</small>}
          <label htmlFor="offer-conditions">Lesson conditions</label>
          <textarea id="offer-conditions" rows={3} maxLength={5000} value={draft.lesson_conditions}
            onChange={(event) => change('lesson_conditions', event.target.value)} />
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</Button>
        </form>
      )}
    </OfferFrame>
  );
}

export function EditTutorOfferPage() {
  const { offerId } = useParams();
  return <TutorOfferEditor key={offerId} offerId={offerId} />;
}
