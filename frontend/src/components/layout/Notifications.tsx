import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './Notifications.css';

type Item = { id: number; alert_text: string; created_at: string; is_read: boolean };
type Inbox = { items: Item[]; unread_count: number };
type OpenResult = { destination: string | null; message: string | null };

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
        {unread > 0 && <span className="cb-notifications__count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <section id={panel} className="cb-notifications__panel" aria-label="Notifications" hidden={!open}>
        <div className="cb-notifications__header">
          <strong>Notifications</strong>
          <button type="button" aria-disabled={busy || unread === 0} onClick={() => {
            if (unread) void markRead();
          }}>Mark all read</button>
        </div>
        {problem && <p role="alert">{problem}</p>}
        {notice && <p role="status">{notice}</p>}
        {!inbox && !problem && <p role="status">Loading notifications…</p>}
        {inbox?.items.length === 0 && <p>You have no notifications.</p>}
        <ul>
          {inbox?.items.map((item) => (
            <li key={item.id}>
              <button type="button" aria-disabled={busy} onClick={() => { void markRead(item); }}>
                <span>{!item.is_read && <span className="cb-notifications__unread">Unread · </span>}{item.alert_text}</span>
                <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
