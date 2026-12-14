import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, Clock, FileCheck, MessageSquare, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './Notifications.css';

type Item = { id: number; type?: string; title?: string; alert_text: string; created_at: string; is_read: boolean };
type Inbox = { items: Item[]; unread_count: number };
type OpenResult = { destination: string | null; message: string | null };
const notificationTypes = {
  booking: { label: 'New Lesson Booking', Icon: CalendarDays },
  reschedule: { label: 'Reschedule Request', Icon: Clock },
  message: { label: 'New Message from Learner', Icon: MessageSquare },
  purchase: { label: 'Study Resource Purchased', Icon: FileCheck },
  qualification: { label: 'Qualification Verified', Icon: ShieldCheck },
};

function notificationTime(value: string) {
  const date = new Date(value);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 60) return minutes === 0 ? 'Just now' : `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 2880) return 'Yesterday';
  return date.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

export function Notifications() {
  const { accountRequest } = useAuth();
  const navigate = useNavigate();
  const [inbox, setInbox] = useState<Inbox>();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const panel = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const unread = inbox?.unread_count ?? 0;

  useEffect(() => {
    let active = true;
    accountRequest<Inbox>('/notifications')
      .then((result) => { if (active) setInbox(result); })
      .catch(() => { if (active) setProblem('Could not load notifications.'); });
    return () => { active = false; };
  }, [accountRequest]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !anchor.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  const refresh = async () => {
    setProblem('');
    try {
      setInbox(await accountRequest<Inbox>('/notifications'));
    } catch {
      setProblem('Could not load notifications.');
    }
  };
  const markRead = async (item?: Item) => {
    if (busy) return;
    setNotice('');
    setProblem('');
    setBusy(true);
    try {
      if (!item) {
        await accountRequest('/notifications/read-all', {});
        await refresh();
        return;
      }
      const result = await accountRequest<OpenResult>(`/notifications/${item.id}/read`, {});
      await refresh();
      if (result.destination) {
        setOpen(false);
        navigate(result.destination);
      } else {
        setNotice(result.message ?? 'This notification’s destination is unavailable.');
      }
    } catch {
      setProblem('Could not update notifications. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cb-notifications" ref={anchor}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <button ref={trigger} type="button" className="cb-navbar__bell"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open} aria-controls={panel}
        onClick={() => {
          setOpen(!open);
          if (!open) { setNotice(''); void refresh(); }
        }}>
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && <span className="cb-notifications__count" aria-hidden="true" />}
      </button>
      <section id={panel} className="cb-notifications__panel" aria-label="Notifications" hidden={!open}>
        <div className="cb-notifications__header">
          <div><strong>Notifications</strong>{unread > 0 && <span className="cb-notifications__badge">{unread} Unread</span>}</div>
          <button type="button" aria-disabled={busy || unread === 0} onClick={() => {
            if (unread) void markRead();
          }}>Mark all as read</button>
        </div>
        {problem && <p role="alert">{problem}</p>}
        {notice && <p role="status">{notice}</p>}
        {!inbox && !problem && <p role="status">Loading notifications…</p>}
        {inbox?.items.length === 0 && <p>You have no notifications.</p>}
        <ul>
          {inbox?.items.map((item) => {
            const category = notificationTypes[item.type as keyof typeof notificationTypes];
            const Icon = category?.Icon ?? Bell;
            return <li key={item.id} data-unread={!item.is_read}>
              <button type="button" aria-disabled={busy} onClick={() => { void markRead(item); }}>
                <span className="cb-notifications__icon"><Icon size={20} aria-hidden="true" /></span>
                <span className="cb-notifications__item">
                  <strong>{item.title ?? category?.label ?? 'Account update'}</strong>
                  <span>{item.alert_text}</span>
                  <time dateTime={item.created_at}>{notificationTime(item.created_at)}</time>
                </span>
                {!item.is_read && <span className="cb-notifications__unread" aria-label="Unread" />}
              </button>
            </li>;
          })}
        </ul>
      </section>
    </div>
  );
}
