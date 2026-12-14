import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { useRolePreview } from '../context/RolePreview';
import { dashboardPreview } from '../context/tutorDashboardPreview';
import { ROUTES } from '../routes/paths';
import './TutorDashboardPage.css';

type Listing = {
  id: number;
  title: string;
  visibility_status: string;
  featured?: boolean;
};
type Offer = Listing & { hourly_price_amount: string | null; lesson_format: string | null };
type Resource = Listing & { buyer_price: string };
type Profile = { qualifications: { label: string; verification_status: string }[] };

const emptyMetrics = [
  { label: 'Monthly Earnings (Net)', value: '—', detail: 'Earnings are currently unavailable' },
  { label: 'Upcoming Lessons', value: '—', detail: 'Booking data is currently unavailable' },
  { label: 'Resource Downloads', value: '—', detail: 'Sales data is currently unavailable' },
  { label: 'Tutor Rating & Completion', value: '—', detail: 'Review data is currently unavailable' },
];
const formats: Record<string, string> = { online: 'Online', in_person: 'In person', hybrid: 'Hybrid' };

export function TutorDashboardPage() {
  const { accountRequest, user } = useAuth();
  const preview = useRolePreview()?.role === 'tutor';
  const [results, setResults] = useState<{
    profile: Profile | null;
    offers: Offer[];
    resources: Resource[];
    incomplete: boolean;
  }>();
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      accountRequest<Profile | null>('/tutors/me/profile'),
      accountRequest<Offer[]>('/tutors/me/offers'),
      accountRequest<Resource[]>('/tutors/me/resources'),
    ]).then(([profile, offers, resources]) => {
      if (!active) return;
      setResults({
        profile: profile.status === 'fulfilled' ? profile.value : null,
        offers: offers.status === 'fulfilled' ? offers.value : [],
        resources: resources.status === 'fulfilled' ? resources.value : [],
        incomplete: [profile, offers, resources].some(result => result.status === 'rejected'),
      });
    });
    return () => { active = false; };
  }, [accountRequest]);

  const visible = (item: Listing) => item.visibility_status === 'published' || (preview && item.featured);
  const offers = results?.offers.filter(visible) ?? [];
  const resources = results?.resources.filter(item => visible(item) && (!preview || item.featured)) ?? [];
  const qualifications = results?.profile?.qualifications.filter(item => item.verification_status === 'approved') ?? [];
  const firstName = user?.name.trim().split(/\s+/)[0] || 'Tutor';
  const { metrics, sessions, payout, review } = dashboardPreview;
  return (
    <div className="cb-dashboard-page">
      <Navbar />
      <header className="cb-dashboard__banner">
        <div className="cb-dashboard__container cb-dashboard__banner-content">
          <div>
            <h1>Welcome back, {firstName}</h1>
            <p>Manage your tutoring sessions, earnings in PLN, active offers, and study materials.</p>
          </div>
          <div className="cb-dashboard__actions">
            <Link className="cb-btn cb-btn--secondary" to={ROUTES.TUTOR_RESOURCE_NEW}>+ Upload Resource</Link>
            <Link className="cb-btn cb-btn--primary" to={ROUTES.TUTOR_OFFER_NEW}>+ Create New Offer</Link>
          </div>
        </div>
      </header>

      <main className="cb-dashboard__container cb-dashboard__main">
        {results?.incomplete && <p role="status">Some dashboard information could not be loaded.</p>}
        {notice && <p className="cb-dashboard__notice" role="status">{notice}</p>}
        <dl className="cb-dashboard__metrics" aria-label="Tutor performance">
          {(preview ? metrics : emptyMetrics).map(({ label, value, detail }) => (
            <div className="cb-dashboard__card cb-dashboard__metric" key={label}>
              <dt>{label}</dt>
              <dd>{value}<small>{detail}</small></dd>
            </div>
          ))}
        </dl>

        <div className="cb-dashboard__grid">
          <section className="cb-dashboard__card cb-dashboard__sessions">
            <div className="cb-dashboard__card-heading">
              <h2>Upcoming Sessions</h2>
              <Link to={ROUTES.TUTOR_SCHEDULE}>View Full Schedule →</Link>
            </div>
            {preview ? (
              <ul className="cb-dashboard__list">
                {sessions.map(session => (
                  <li key={session.name} className="cb-dashboard__session">
                    <span className="cb-dashboard__avatar" aria-hidden="true">{session.initials}</span>
                    <div className="cb-dashboard__session-info">
                      <strong>{session.name}</strong>
                      <span className="cb-dashboard__pill cb-dashboard__pill--subject">{session.subject}</span>
                      <p>{session.offer} · {session.time} · Online · Zoom</p>
                      {session.topic && <p className="cb-dashboard__topic">Topic: {session.topic}</p>}
                    </div>
                    <div className="cb-dashboard__session-action">
                      {session.topic ? (
                        <Button type="button" onClick={() => setNotice('The sample session does not have a live Zoom link.')}>Start Zoom</Button>
                      ) : <Link className="cb-btn cb-btn--secondary" to={ROUTES.MESSAGES}>Message</Link>}
                      <small>{session.price}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="cb-dashboard__empty">Confirmed sessions will appear here when booking data is available.</p>}
          </section>

          <section className="cb-dashboard__card cb-dashboard__payout">
            <h2>Verification &amp; Payout Balance</h2>
            <span className="cb-dashboard__pill">
              {qualifications.length ? '✓ Verified Tutor' : 'Verification pending'}
            </span>
            {qualifications.length > 0 && <p>{qualifications.map(item => item.label).join(' · ')}</p>}
            {!preview && <Link className="cb-dashboard__text-action" to={ROUTES.TUTOR_VERIFICATION}>View qualifications →</Link>}
            <div className="cb-dashboard__balance">
              <small>Available for Payout</small>
              <strong>{preview ? payout.balance : '—'}</strong>
              <small>{preview ? `Bank account: ${payout.account}` : 'Payout destination unavailable'}</small>
            </div>
            <Button className="cb-dashboard__payout-button" type="button" variant="secondary" disabled={!preview}
              onClick={() => setNotice('This preview does not submit a payout request.')}>Request Payout</Button>
          </section>

          <section className="cb-dashboard__card">
            <h2>Your Active Listings</h2>
            {!results && <p className="cb-dashboard__empty" role="status">Loading your listings…</p>}
            {results && offers.length === 0 && resources.length === 0 && (
              <p className="cb-dashboard__empty">You have no active listings yet.</p>
            )}
            <ul className="cb-dashboard__list cb-dashboard__listings">
              {offers.map(offer => (
                <li key={`offer-${offer.id}`}>
                  <span className="cb-dashboard__listing-icon cb-dashboard__listing-icon--offer" aria-hidden="true">OFFER</span>
                  <div>
                    <strong>{offer.title}</strong>
                    <div className="cb-dashboard__listing-meta">
                      <span className="cb-dashboard__pill">Active</span>
                      {preview && offer.featured && <span className="cb-dashboard__pill cb-dashboard__pill--boosted">Boosted</span>}
                      <small>{Number(offer.hourly_price_amount)} PLN · {formats[offer.lesson_format ?? '']}</small>
                    </div>
                  </div>
                  <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.TUTOR_OFFERS}/${offer.id}`}>Edit Offer</Link>
                </li>
              ))}
              {resources.map(resource => (
                <li key={`resource-${resource.id}`}>
                  <span className="cb-dashboard__listing-icon cb-dashboard__listing-icon--file" aria-hidden="true">{preview ? 'PDF' : 'FILE'}</span>
                  <div>
                    <strong>{resource.title}</strong>
                    <div className="cb-dashboard__listing-meta">
                      <span className="cb-dashboard__pill">Published</span>
                      <small>{Number(resource.buyer_price)} PLN{preview && ' · 142 downloads · 4.9 ★ (18 reviews)'}</small>
                    </div>
                  </div>
                  <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.TUTOR_RESOURCES}/${resource.id}`}>Manage File</Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="cb-dashboard__card cb-dashboard__review">
            <h2>Latest Student Review</h2>
            {preview && user ? (
              <>
                <p className="cb-dashboard__empty">All {review.count} reviews · Not yet available</p>
                <strong className="cb-dashboard__review-rating">{review.rating.toFixed(1)} ★</strong>
                <p>{review.label}</p>
                <small>{review.date}</small>
                <blockquote>“{review.comment}”</blockquote>
              </>
            ) : <p className="cb-dashboard__empty">No student reviews to display.</p>}
          </section>
        </div>
      </main>
    </div>
  );
}
