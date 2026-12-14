import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { identityRequest } from '../config/identity';
import './TutorProfilePage.css';

type PublicTutor = {
  name: string;
  experience_description: string;
  verified: boolean;
  qualifications: { label: string; verified: boolean }[];
  offer: {
    title: string;
    description: string;
    lesson_format: 'online' | 'in_person' | 'hybrid';
    hourly_price_amount: string;
    lesson_conditions: string;
  } | null;
  reviews: { rating: number; comment: string }[];
};
const formats = { online: 'Online', in_person: 'In person', hybrid: 'Hybrid' };

function PublicTutor({ tutorId, offerId }: { tutorId: string; offerId: string | null }) {
  const [profile, setProfile] = useState<PublicTutor>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const query = offerId ? `?${new URLSearchParams({ offer_id: offerId })}` : '';
    identityRequest<PublicTutor>(`/tutors/${encodeURIComponent(tutorId)}/profile${query}`)
      .then((result) => { if (active) setProfile(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [offerId, tutorId]);
  return (
    <main className="cb-container cb-tutor">
      {error && <p role="alert">This tutor profile or lesson offer is unavailable.</p>}
      {!profile && !error && <p role="status">Loading tutor profile…</p>}
      {profile && (
        <>
          <h1>{profile.name}</h1>
          <p>{profile.verified ? 'Verified tutor' : 'Qualifications not yet verified'}</p>
          {profile.experience_description && <p>{profile.experience_description}</p>}
          {profile.qualifications.length > 0 && (
            <section>
              <h2>Qualifications</h2>
              <ul>
                {profile.qualifications.map((claim, index) => (
                  <li key={`${claim.label}-${index}`}>{claim.label}{claim.verified ? ' · Verified' : ''}</li>
                ))}
              </ul>
            </section>
          )}
          {profile.offer && (
            <section>
              <h2>{profile.offer.title}</h2>
              <p>{formats[profile.offer.lesson_format]} · {profile.offer.hourly_price_amount} PLN/hour</p>
              <p>{profile.offer.description}</p>
              {profile.offer.lesson_conditions && <p>{profile.offer.lesson_conditions}</p>}
            </section>
          )}
          <section>
            <h2>Reviews</h2>
            {profile.reviews.length ? (
              <ul>
                {profile.reviews.map((review, index) => (
                  <li key={`${review.rating}-${index}`}>{review.rating}/5 · {review.comment}</li>
                ))}
              </ul>
            ) : <p>No reviews yet.</p>}
          </section>
          <Link className="cb-btn cb-btn--primary" to={`/tutors/${encodeURIComponent(tutorId)}/availability`}>View availability</Link>
        </>
      )}
    </main>
  );
}

export function PublicTutorPage() {
  const { tutorId = '' } = useParams();
  const [search] = useSearchParams();
  const offerId = search.get('offer');
  return (
    <>
      <Navbar />
      <PublicTutor key={`${tutorId}/${offerId ?? ''}`} tutorId={tutorId} offerId={offerId} />
    </>
  );
}
