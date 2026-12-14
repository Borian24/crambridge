import { useEffect, useState, type SubmitEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { AccountError, identityRequest } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import './TutorProfilePage.css';

type Slot = { id: number; starts_at: string; ends_at: string; status: 'free' | 'reserved' | 'booked' };
const MY_AVAILABILITY = '/tutors/me/availability';
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const displayTime = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  timeZoneName: 'short',
});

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
  const [slots, setSlots] = useState<Slot[]>();
  const [current, setCurrent] = useState<Slot>();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    accountRequest<Slot[]>(MY_AVAILABILITY)
      .then((result) => { if (active) setSlots(result); })
      .catch(() => { if (active) setError('Could not load your availability. Reload to try again.'); });
    return () => { active = false; };
  }, [accountRequest]);

  const updateForm = (slot?: Slot) => {
    setCurrent(slot);
    setStart(slot ? localInput(new Date(slot.starts_at)) : '');
    setEnd(slot ? localInput(new Date(slot.ends_at)) : '');
    setError('');
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await accountRequest<Slot>(
        current ? `${MY_AVAILABILITY}/${current.id}` : MY_AVAILABILITY,
        { starts_at: toInstant(start, current?.starts_at), ends_at: toInstant(end, current?.ends_at) },
        current ? 'PUT' : 'POST',
      );
      setSlots((previous) => [
        ...(previous ?? []).filter((slot) => slot.id !== saved.id), saved,
      ].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)));
      updateForm();
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.fields.ends_at ?? problem.message : 'Could not save this window.');
    } finally {
      setBusy(false);
    }
  };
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
    <>
      <Navbar />
      <main className="cb-container cb-tutor">
        <h1>My schedule</h1>
        <p>Times are shown in {timezone}.</p>
        {error && <p className="cb-tutor__error" role="alert">{error}</p>}
        {!slots && !error && <p role="status">Loading your schedule…</p>}
        {slots && (
          <>
            <form className="cb-tutor__form" onSubmit={save}>
              <h2>{current ? 'Edit availability' : 'Add availability'}</h2>
              <label htmlFor="slot-start">Start</label>
              <input id="slot-start" type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} required />
              <label htmlFor="slot-end">End</label>
              <input id="slot-end" type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} required />
              <div className="cb-tutor__row">
                <Button type="submit" disabled={busy}>Save availability</Button>
                {current && <Button type="button" variant="secondary" disabled={busy} onClick={() => updateForm()}>Cancel</Button>}
              </div>
            </form>
            <h2>Availability windows</h2>
            {slots.length === 0 && <p>No availability windows yet.</p>}
            <ul className="cb-tutor__slots">
              {slots.map((slot) => (
                <li key={slot.id}>
                  <strong className="cb-tutor__status" data-status={slot.status}>{slot.status}</strong>
                  <span>{slotLabel(slot)}</span>
                  {slot.status === 'free' && (
                    <div className="cb-tutor__row">
                      <Button type="button" variant="secondary" disabled={busy} onClick={() => updateForm(slot)}>Edit</Button>
                      <Button type="button" variant="secondary" disabled={busy} onClick={() => { void remove(slot); }}>Remove</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}

export function TutorSlotPicker({ tutorId }: { tutorId: string }) {
  const [slots, setSlots] = useState<Slot[]>();
  const [selected, setSelected] = useState<number>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    identityRequest<Slot[]>(`/tutors/${encodeURIComponent(tutorId)}/availability`)
      .then((result) => { if (active) setSlots(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [tutorId]);
  if (error) return <p role="alert">Could not load availability.</p>;
  if (!slots) return <p role="status">Loading availability…</p>;
  if (slots.length === 0) return <p>No free windows in the next 30 days.</p>;
  return (
    <fieldset className="cb-tutor__picker">
      <legend>Free windows in {timezone}</legend>
      {slots.map((slot) => (
        <label key={slot.id}>
          <input type="radio" name="available-slot" checked={selected === slot.id} onChange={() => setSelected(slot.id)} />
          {slotLabel(slot)}
        </label>
      ))}
    </fieldset>
  );
}

export function PublicAvailabilityPage() {
  const { tutorId = '' } = useParams();
  return (
    <>
      <Navbar />
      <main className="cb-container cb-tutor">
        <h1>Tutor availability</h1>
        <TutorSlotPicker key={tutorId} tutorId={tutorId} />
      </main>
    </>
  );
}
