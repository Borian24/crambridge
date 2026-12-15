import { useEffect, useState, type SubmitEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { WorkspacePage } from '../components/layout/WorkspacePage';
import { Button } from '../components/ui/Button';
import { AccountError, identityRequest } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import { useRolePreview } from '../context/RolePreview';
import { ROUTES } from '../routes/paths';
import { dashboardPreview } from '../context/tutorDashboardPreview';
import './TutorProfilePage.css';

type Slot = { id: number; starts_at: string; ends_at: string; status: 'free' | 'reserved' | 'booked' };
const MY_AVAILABILITY = '/tutors/me/availability';
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const displayTime = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  timeZoneName: 'short',
});
const displayDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function addDays(date: Date, count: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}

function monday(date: Date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return addDays(day, -(day.getDay() + 6) % 7);
}

function repeatOnDate(value: string, days: number) {
  const date = addDays(new Date(`${value.slice(0, 10)}T12:00`), days);
  return `${localInput(date).slice(0, 10)}${value.slice(10)}`;
}

function slotLabel(slot: Slot) {
  const start = new Date(slot.starts_at);
  const end = new Date(slot.ends_at);
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  return `${displayTime.format(start)} – ${displayTime.format(end)} · ${minutes} min`;
}

function localInput(date: Date) {
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return adjusted.toISOString().slice(0, 16);
}

function toInstant(value: string, original?: string) {
  // An unchanged field keeps its original offset when the clocks go back.
  if (original && localInput(new Date(original)) === value) return original;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || localInput(parsed) !== value) {
    throw new AccountError('Choose a local time that exists in your time zone.');
  }
  return parsed.toISOString();
}

export function TutorAvailabilityPage() {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role === 'tutor';
  const [slots, setSlots] = useState<Slot[]>();
  const [current, setCurrent] = useState<Slot>();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [week, setWeek] = useState(() => monday(new Date()));
  const [occurrences, setOccurrences] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [reschedule, setReschedule] = useState<string>();
  useEffect(() => {
    let active = true;
    accountRequest<Slot[]>(MY_AVAILABILITY)
      .then((result) => { if (active) setSlots(result); })
      .catch(() => { if (active) setError('Could not load your availability. Reload to try again.'); });
    return () => { active = false; };
  }, [accountRequest]);

  const updateForm = (slot?: Slot, day?: Date) => {
    setEditing(Boolean(slot || day));
    setCurrent(slot);
    const date = day && localInput(day).slice(0, 10);
    setStart(slot ? localInput(new Date(slot.starts_at)) : date ? `${date}T09:00` : '');
    setEnd(slot ? localInput(new Date(slot.ends_at)) : date ? `${date}T10:00` : '');
    setOccurrences(1);
    setError('');
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const interval = { starts_at: toInstant(start, current?.starts_at), ends_at: toInstant(end, current?.ends_at) };
      const saved = !current && occurrences > 1
        ? await accountRequest<Slot[]>(`${MY_AVAILABILITY}/batch`, {
          windows: Array.from({ length: occurrences }, (_, index) => ({
            starts_at: toInstant(repeatOnDate(start, index * 7)),
            ends_at: toInstant(repeatOnDate(end, index * 7)),
          })),
        })
        : [await accountRequest<Slot>(
          current ? `${MY_AVAILABILITY}/${current.id}` : MY_AVAILABILITY,
          interval, current ? 'PUT' : 'POST',
        )];
      setSlots((previous) => [
        ...(previous ?? []).filter((slot) => slot.id !== current?.id), ...saved,
      ].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)));
      setWeek(monday(new Date(interval.starts_at)));
      updateForm();
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.fields.ends_at ?? problem.message : 'Could not save this window.');
    } finally {
      setBusy(false);
    }
  };
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  const remove = async (slot: Slot) => {
    setBusy(true);
    setError('');
    try {
      await accountRequest(`${MY_AVAILABILITY}/${slot.id}`, undefined, 'DELETE');
      setSlots((previous) => previous?.filter((item) => item.id !== slot.id));
      if (current?.id === slot.id) updateForm();
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.message : 'Could not remove this window.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <WorkspacePage title="Schedule & Availability" description="Manage your weekly tutoring slots, confirmed 1:1 sessions, and reschedule requests."
      action={<Button type="button" disabled={busy || !slots} onClick={() => updateForm(undefined, week)}>+ Add Availability Slot</Button>}>
        {error && <p className="cb-tutor__error" role="alert">{error}</p>}
        {!slots && !error && <p role="status">Loading your schedule…</p>}
        {slots && (
          <div className="cb-workspace__columns">
            <section className="cb-dashboard__card cb-workspace__card" aria-label="Weekly schedule">
              <div className="cb-dashboard__card-heading">
                <h2>Weekly Availability &amp; Sessions</h2>
                <strong>{displayDay.format(week)} – {displayDay.format(days[6])}</strong>
              </div>
              <div className="cb-dashboard__card-heading">
                <h3>Weekly Recurring Availability</h3>
                <button className="cb-workspace__text-action" type="button" onClick={() => updateForm(undefined, week)}>Edit Hours</button>
              </div>
              <div className="cb-tutor__row">
                <Button type="button" variant="secondary" onClick={() => setWeek(addDays(week, -7))}>Previous week</Button>
                <Button type="button" variant="secondary" onClick={() => setWeek(addDays(week, 7))}>Next week</Button>
                <label>Jump to date{' '}
                  <input type="date" value={localInput(week).slice(0, 10)} onChange={(event) => {
                    if (event.target.value) setWeek(monday(new Date(`${event.target.value}T12:00`)));
                  }} />
                </label>
              </div>
              <div className="cb-tutor__week">
                {days.map((day) => {
                  const tomorrow = addDays(day, 1);
                  const windows = slots.filter((slot) => Date.parse(slot.starts_at) < tomorrow.getTime()
                    && Date.parse(slot.ends_at) > day.getTime());
                  return (
                    <section key={day.toISOString()} className="cb-tutor__day" data-has-hours={windows.length > 0}>
                      <strong>{weekday.format(day)}</strong>
                      {windows.length === 0 && <button className="cb-tutor__window" type="button"
                        aria-label={`Add hours for ${displayDay.format(day)}`} onClick={() => updateForm(undefined, day)}>Off</button>}
                      {windows.map((slot) => {
                        // Overnight availability is shown up to midnight on each day it spans.
                        const start = Math.max(Date.parse(slot.starts_at), day.getTime());
                        const end = Date.parse(slot.ends_at);
                        const label = `${clock.format(start)} - ${end >= tomorrow.getTime() ? '24:00' : clock.format(end)}`;
                        return slot.status === 'free' ? (
                          <button key={slot.id} className="cb-tutor__window" type="button" disabled={busy}
                            aria-label={`Edit ${weekday.format(day)} ${label}`} onClick={() => updateForm(slot)}>{label}</button>
                        ) : (
                          <span key={slot.id} className="cb-tutor__window cb-tutor__status" data-status={slot.status}
                            title={slot.status}>{label}</span>
                        );
                      })}
                    </section>
                  );
                })}
              </div>
            {editing && <form className="cb-tutor__form" onSubmit={save}>
              <h2>{current ? 'Edit availability' : 'Add availability'}</h2>
              <label htmlFor="slot-start">Start</label>
              <input id="slot-start" type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} required />
              <label htmlFor="slot-end">End</label>
              <input id="slot-end" type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} required />
              {!current && (
                <>
                  <label htmlFor="slot-repeat">Repeat weekly</label>
                  <select id="slot-repeat" value={occurrences} onChange={(event) => setOccurrences(Number(event.target.value))}>
                    <option value={1}>Once</option>
                    <option value={4}>4 weeks</option>
                    <option value={8}>8 weeks</option>
                    <option value={12}>12 weeks</option>
                  </select>
                </>
              )}
              <div className="cb-tutor__row">
                <Button type="submit" disabled={busy}>Save availability</Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={() => updateForm()}>Cancel</Button>
                {current && <Button type="button" variant="secondary" disabled={busy}
                  onClick={() => { void remove(current); }}>Remove</Button>}
              </div>
            </form>}
            <hr />
            <h2>Confirmed Sessions This Week{preview ? ' (2)' : ''}</h2>
            {preview ? <ul className="cb-dashboard__list">{dashboardPreview.sessions.map(session => (
              <li className="cb-dashboard__session" key={session.name}>
                <span className="cb-dashboard__avatar" aria-hidden="true">{session.initials}</span>
                <div className="cb-dashboard__session-info"><strong>{session.name}</strong>
                  <span className="cb-dashboard__pill">{session.subject}</span><p>{session.offer} · {session.time} · Online · Zoom</p></div>
                <div className="cb-dashboard__session-action">
                  {session.topic ? <Button type="button" disabled>Start Zoom</Button>
                    : <Link className="cb-btn cb-btn--secondary" to={ROUTES.MESSAGES}>Message</Link>}
                  <small>{session.price}</small>
                </div>
              </li>
            ))}</ul> : <p>Confirmed bookings will appear here when available.</p>}
            </section>
            <aside className="cb-workspace__stack">
              <section className="cb-dashboard__card cb-workspace__card">
                <h2>Reschedule Request{preview && !reschedule ? ' (1)' : ''}</h2>
                {preview && !reschedule ? <>
                  <div className="cb-settings__sample-request"><strong>Zuzanna W.</strong><p>Request within &lt;48h window</p>
                    <p>From Tue, Dec 1 · 17:00</p><strong>→ Mon, Dec 7 · 17:00–18:00</strong></div>
                  <div className="cb-tutor__row">
                    <Button type="button" onClick={() => setReschedule('Sample request accepted.')}>Accept</Button>
                    <Button type="button" variant="secondary" onClick={() => setReschedule('Sample request declined.')}>Decline</Button>
                  </div>
                </> : <p role="status">{reschedule ?? 'No requests to display.'}</p>}
              </section>
              <section className="cb-dashboard__card cb-workspace__card">
                <h2>Calendar &amp; Meeting Sync</h2>
                <h3>{preview ? '✓ Google Calendar Synced' : 'Google Calendar'}</h3>
                <p>{preview ? 'Auto-blocks busy slots' : 'Sync is currently unavailable.'}</p>
                <h3>{preview ? '✓ Zoom Connected' : 'Zoom'}</h3>
                <p>{preview ? 'Auto-generates lesson links' : 'Zoom integration is currently unavailable.'}</p>
                <Link className="cb-btn cb-btn--secondary" to={ROUTES.SETTINGS}>Sync Settings</Link>
              </section>
            </aside>
          </div>
        )}
    </WorkspacePage>
  );
}

function TutorSlotPicker({ tutorId, onSelect }: { tutorId: string; onSelect: (slot: Slot) => void }) {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role != null && tutorId === 'preview-tutor';
  const [slots, setSlots] = useState<Slot[]>();
  const [selected, setSelected] = useState<number>();
  const [selectedDate, setSelectedDate] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const request = preview ? accountRequest : identityRequest;
    request<Slot[]>(`/tutors/${encodeURIComponent(tutorId)}/availability`)
      .then((result) => { if (active) setSlots(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [accountRequest, preview, tutorId]);
  if (error) return <p role="alert">Could not load availability.</p>;
  if (!slots) return <p role="status">Loading availability…</p>;
  if (slots.length === 0) return <p>No free windows in the next 30 days.</p>;
  const firstWeek = monday(new Date(slots[0].starts_at));
  const shownDays = Array.from({ length: 7 }, (_, index) => addDays(firstWeek, weekOffset * 7 + index));
  const dayKey = (date: Date) => localInput(date).slice(0, 10);
  const hours = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
  const activeDate = selectedDate || dayKey(new Date(slots[0].starts_at));
  const slotsForDay = (day: Date) => slots.filter(slot => dayKey(new Date(slot.starts_at)) === dayKey(day));
  const changeWeek = (offset: number) => {
    setWeekOffset(offset);
    setSelectedDate('');
  };
  return (
    <fieldset className="cb-workspace__field">
      <legend>2. Select Date &amp; Time</legend>
      <div className="cb-dashboard__card-heading">
        <small>Times in {timezone}</small>
        <span className="cb-tutor__row">
          <button type="button" className="cb-workspace__text-action" aria-label="Previous week" disabled={weekOffset === 0}
            onClick={() => changeWeek(weekOffset - 1)}>←</button>
          <strong>{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(shownDays[0])}</strong>
          <button type="button" className="cb-workspace__text-action" aria-label="Next week"
            disabled={addDays(shownDays[0], 7).getTime() > Date.parse(slots.at(-1)!.starts_at)}
            onClick={() => changeWeek(weekOffset + 1)}>→</button>
        </span>
      </div>
      <div className="cb-booking__week">
        {shownDays.map(day => {
          const windows = slotsForDay(day);
          const active = dayKey(day) === activeDate;
          return (
            <div key={dayKey(day)}>
              <button type="button" className="cb-booking__day" aria-pressed={active}
                onClick={() => setSelectedDate(dayKey(day))}>{displayDay.format(day)}</button>
              {windows.length === 0 && <small>Unavailable</small>}
              {windows.map(slot => (
                <label key={slot.id} className="cb-workspace__option">
                  <input type="radio" name="available-slot" checked={selected === slot.id} onChange={() => {
                    setSelected(slot.id);
                    setSelectedDate(dayKey(day));
                    onSelect(slot);
                  }} />
                  {hours.format(new Date(slot.starts_at))}
                </label>
              ))}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function PublicAvailabilityPage() {
  const { tutorId = '' } = useParams();
  const [search] = useSearchParams();
  const offerId = search.get('offer');
  const [slot, setSlot] = useState<Slot>();
  const [format, setFormat] = useState('online');
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role != null && tutorId === 'preview-tutor';
  const [summary, setSummary] = useState<{
    name: string; verified: boolean; offer?: { title: string; hourly_price_amount: string } | null;
  }>();
  useEffect(() => {
    let active = true;
    const request = preview ? accountRequest : identityRequest;
    const query = offerId ? `?${new URLSearchParams({ offer_id: offerId })}` : '';
    request<NonNullable<typeof summary>>(`/tutors/${encodeURIComponent(tutorId)}/profile${query}`)
      .then(result => { if (active) setSummary(result); }).catch(() => undefined);
    return () => { active = false; };
  }, [accountRequest, offerId, preview, tutorId]);
  return (
    <WorkspacePage title="Book a 1:1 Lesson" description="Select your preferred date, time, and session details."
      back={{ to: `/tutors/${encodeURIComponent(tutorId)}${offerId ? `?offer=${encodeURIComponent(offerId)}` : ''}`, label: 'Back to Tutor Profile' }}>
      <div className="cb-workspace__columns">
        <section className="cb-dashboard__card cb-workspace__editor">
          <fieldset className="cb-workspace__field">
            <legend>1. Session Format &amp; Length</legend>
            <div className="cb-workspace__choices">
              <label className="cb-workspace__option"><input type="radio" name="mode" checked={format === 'online'} onChange={() => setFormat('online')} /> Online · Zoom</label>
              <label className="cb-workspace__option"><input type="radio" name="mode" checked={format === 'in-person'} onChange={() => setFormat('in-person')} /> In-Person</label>
            </div>
          </fieldset>
          <TutorSlotPicker key={tutorId} tutorId={tutorId} onSelect={setSlot} />
          <div className="cb-workspace__field"><label htmlFor="lesson-notes">3. Lesson Topic &amp; Notes (Optional)</label>
            <textarea id="lesson-notes" rows={3} placeholder="What would you like to cover in this lesson?" /></div>
        </section>
        <aside className="cb-dashboard__card cb-workspace__card">
          <h2>{summary?.name ?? 'Lesson Summary'}</h2>
          {summary?.verified && <span className="cb-dashboard__pill">✓ Verified</span>}
          {summary?.offer && <h3>{summary.offer.title}</h3>}
          <hr />
          <p className="cb-workspace__price-row">Date <span>{slot ? new Date(slot.starts_at).toLocaleDateString() : 'Select a time'}</span></p>
          {slot && <p className="cb-workspace__price-row">Time <span>{slotLabel(slot)}</span></p>}
          <p className="cb-workspace__price-row">Format <span>{format === 'online' ? 'Online · Zoom' : 'In-Person'}</span></p>
          <hr />
          {summary?.offer && <p className="cb-workspace__price-row"><strong>Hourly rate</strong><strong>{summary.offer.hourly_price_amount} PLN</strong></p>}
          <div className="cb-workspace__side-actions"><Button type="button" disabled>Confirm &amp; Proceed to Payment</Button></div>
          <p>Booking and payment are currently unavailable.</p>
        </aside>
      </div>
    </WorkspacePage>
  );
}
