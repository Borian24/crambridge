import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { WorkspacePage } from '../components/layout/WorkspacePage';
import { Button } from '../components/ui/Button';
import { identityRequest } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import { useRolePreview } from '../context/RolePreview';
import { ROUTES } from '../routes/paths';

type PublicOffer = {
  id: number; title: string; description: string; lesson_format: 'online' | 'in_person' | 'hybrid';
  hourly_price_amount: string; lesson_conditions: string; subject_names: string[]; education_level?: string | null;
};
type PublicResource = {
  id: number; title: string; buyer_price: string; subject_names: string[]; education_level?: string | null;
};
type PublicTutor = {
  name: string; experience_description: string; verified: boolean;
  qualifications: { label: string; verified: boolean }[];
  offer: PublicOffer | null; offers: PublicOffer[]; resources: PublicResource[];
};
const formats = { online: 'Online', in_person: 'In person', hybrid: 'Hybrid' };
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const previewHours = ['16:00–20:00', '17:00–20:00', '', '16:00–20:00', '15:00–18:00', '10:00–14:00', ''];
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

function PublicTutor({ tutorId, offerId }: { tutorId: string; offerId: string | null }) {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role != null && tutorId === 'preview-tutor';
  const [profile, setProfile] = useState<PublicTutor>();
  const [hours, setHours] = useState<string[][]>([]);
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState(false);
  const availability = `/tutors/${encodeURIComponent(tutorId)}/availability`;
  useEffect(() => {
    let active = true;
    const query = offerId ? `?${new URLSearchParams({ offer_id: offerId })}` : '';
    const request = preview ? accountRequest : identityRequest;
    request<PublicTutor>(`/tutors/${encodeURIComponent(tutorId)}/profile${query}`)
      .then(result => { if (active) setProfile(result); })
      .catch(() => { if (active) setError(true); });
    if (!preview) {
      request<{ starts_at: string; ends_at: string }[]>(availability)
        .then(slots => {
          if (!active) return;
          const week = Array.from({ length: 7 }, () => [] as string[]);
          const now = new Date();
          const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
          const next = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
          for (const slot of slots) {
            const start = new Date(slot.starts_at);
            if (start >= monday && start < next) week[(start.getDay() + 6) % 7].push(`${clock.format(start)}–${clock.format(new Date(slot.ends_at))}`);
          }
          setHours(week);
        }).catch(() => undefined);
    }
    return () => { active = false; };
  }, [accountRequest, availability, offerId, preview, tutorId]);
  const offer = (selected
    ? profile?.offers.find(item => selected === `offer-${item.id}`)
    : profile?.offer ?? profile?.offers[0]) ?? null;
  const resource = profile?.resources.find(item => selected === `resource-${item.id}`);
  const activeSelection = selected ?? (offer ? `offer-${offer.id}` : undefined);
  const firstName = profile?.name.split(' ')[0];
  return (
    <WorkspacePage title="Tutor Profile" back={{ to: ROUTES.TUTORS, label: 'Back to Tutoring Offers' }}
      description="Review tutor qualifications and weekly availability, and book a 1:1 session.">
      {error && <p role="alert">This tutor profile or lesson offer is unavailable.</p>}
      {!profile && !error && <p role="status">Loading tutor profile…</p>}
      {profile && (
        <div className="cb-workspace__columns">
          <section className="cb-dashboard__card cb-workspace__card">
            <header className="cb-public-tutor__identity">
              <span className="cb-dashboard__listing-icon cb-dashboard__listing-icon--offer" aria-hidden="true">
                {profile.name.split(' ').slice(0, 2).map(part => part[0]).join('')}
              </span>
              <div>
                <h2>{profile.name} {profile.verified && <span className="cb-dashboard__pill">✓ Verified</span>}</h2>
                {preview && <><h3>MSc Mathematics Tutor · Calculus, Linear Algebra &amp; Matura Prep</h3>
                  <span className="cb-dashboard__pill cb-dashboard__pill--boosted">Wrocław · Online &amp; In-Person</span></>}
              </div>
            </header>
            {preview && <p>4.9 ★ (32 reviews) · 98% completion rate · 180+ lessons taught</p>}
            <hr />
            <h2>About Me</h2>
            <p>{profile.experience_description || 'This tutor hasn’t added a teaching description yet.'}</p>
            <h2>Verified Credentials</h2>
            {profile.qualifications.some(item => item.verified)
              ? <ul>{profile.qualifications.filter(item => item.verified).map(item => <li key={item.label}>✓ {item.label}{preview && ' (Verified Diploma)'}</li>)}</ul>
              : <p>No verified credentials yet.</p>}
            <h2>Tutoring Offers by {firstName} ({profile.offers.length})</h2>
            {profile.offers.length === 0 && <p>No published offers.</p>}
            <div className="cb-public-tutor__items">
              {profile.offers.map(item => (
                <label key={item.id} className="cb-public-tutor__choice">
                  <input type="radio" name="listing" checked={activeSelection === `offer-${item.id}`}
                    onChange={() => setSelected(`offer-${item.id}`)} />
                  <span><strong>{item.title}</strong><ListingTags subjects={item.subject_names} level={item.education_level} /></span>
                  <span><strong>{Number(item.hourly_price_amount)} PLN / hr</strong><br />
                    <span className="cb-dashboard__pill cb-dashboard__pill--boosted">{formats[item.lesson_format]}</span>
                  </span>
                  <Flag size={16} aria-hidden="true" />
                </label>
              ))}
            </div>
            <h2>Study Resources by {firstName} ({profile.resources.length})</h2>
            {profile.resources.length === 0 && <p>No published resources.</p>}
            <div className="cb-public-tutor__items">
              {profile.resources.map(item => (
                <label key={item.id} className="cb-public-tutor__choice">
                  <input type="radio" name="listing" checked={selected === `resource-${item.id}`}
                    onChange={() => setSelected(`resource-${item.id}`)} />
                  <span><strong>{item.title}</strong><ListingTags subjects={item.subject_names} level={item.education_level} /></span>
                  <span><strong>{Number(item.buyer_price) === 0 ? 'Free' : `${Number(item.buyer_price)} PLN`}</strong><br />
                    {Number(item.buyer_price) > 0 && <small>(incl. 10% platform fee)</small>}</span>
                </label>
              ))}
            </div>
            <h2>Weekly Availability</h2>
            <p>Select a preferred day on the booking page.</p>
            <div className="cb-public-tutor__week">
              {days.map((day, index) => {
                const times = preview ? [previewHours[index]].filter(Boolean) : hours[index] ?? [];
                return <div key={day}><strong>{day}</strong>
                  {times.length ? times.map((value, i) => <span className="cb-dashboard__pill" key={i}>{value}</span>) : <small>Unavailable</small>}
                </div>;
              })}
            </div>
          </section>
          <aside className="cb-dashboard__card cb-workspace__card">
            <span className="cb-workspace__kicker">{resource ? 'Selected Resource' : 'Selected Offer'}</span>
            <h3>{resource?.title ?? offer?.title ?? 'No offer selected'}</h3>
            {resource && <><strong className="cb-workspace__amount">{Number(resource.buyer_price)} PLN</strong><p>Includes the 10% platform markup for paid resources.</p></>}
            {offer && <><strong className="cb-workspace__amount">{Number(offer.hourly_price_amount)} PLN / hr</strong>
              <span className="cb-dashboard__pill cb-dashboard__pill--boosted">{formats[offer.lesson_format]}</span>
              <p>{preview ? '60-minute Online Session' : offer.lesson_conditions}</p>
            </>}
            <div className="cb-workspace__side-actions">
              {resource ? <Button type="button" disabled>View Resource Details</Button>
                : <Link className="cb-btn cb-btn--primary" to={offer ? `${availability}?offer=${offer.id}` : availability}>Book a Lesson</Link>}
              <Link className="cb-btn cb-btn--secondary" to={ROUTES.MESSAGES}>Send Message</Link>
            </div>
          </aside>
        </div>
      )}
    </WorkspacePage>
  );
}

function ListingTags({ subjects, level }: { subjects: string[]; level?: string | null }) {
  return <span className="cb-workspace__choices">
    {subjects.map(subject => <span key={subject} className="cb-dashboard__pill cb-dashboard__pill--subject">{subject}</span>)}
    {level && <span className="cb-dashboard__pill">{level}</span>}
  </span>;
}

export function PublicTutorPage() {
  const { tutorId = '' } = useParams();
  const [search] = useSearchParams();
  const offerId = search.get('offer');
  return <PublicTutor key={`${tutorId}/${offerId ?? ''}`} tutorId={tutorId} offerId={offerId} />;
}
