import { useEffect, useState, type SubmitEvent } from 'react';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { AccountError, identityRequest } from '../config/identity';
import { useAuth } from '../context/AuthContext';
import './TutorProfilePage.css';

type Choice = { id: number; name: string };
type Options = { subjects: Choice[]; levels: Choice[] };
type Draft = {
  title: string;
  description: string;
  subject_ids: number[];
  education_level_id: number | null;
  stored_file_id: number | null;
  access_type: 'free' | 'paid';
  base_amount: string;
};
type Saved = Draft & { id: number; platform_markup: string; buyer_price: string; visibility_status: string };
const MY_RESOURCES = '/tutors/me/resources';
const EMPTY: Draft = {
  title: '', description: '', subject_ids: [], education_level_id: null,
  stored_file_id: null, access_type: 'free', base_amount: '0.00',
};

function draftFrom(resource: Saved): Draft {
  const { title, description, subject_ids, education_level_id, stored_file_id, access_type, base_amount } = resource;
  return { title, description, subject_ids, education_level_id, stored_file_id, access_type, base_amount };
}

export function ResourceDraftPage() {
  const { accountRequest } = useAuth();
  const [options, setOptions] = useState<Options>();
  const [resources, setResources] = useState<Saved[]>([]);
  const [current, setCurrent] = useState<Saved>();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      identityRequest<Options>('/catalogue/lesson-options'), accountRequest<Saved[]>(MY_RESOURCES),
    ]).then(([choices, records]) => {
      if (active) { setOptions(choices); setResources(records); }
    }).catch(() => { if (active) setError('Could not load your resources. Reload to try again.'); });
    return () => { active = false; };
  }, [accountRequest]);

  const edit = (values: Partial<Draft>) => {
    setDraft((previous) => ({ ...previous, ...values }));
    setSaved(false);
  };
  const select = (record?: Saved) => {
    setCurrent(record);
    setDraft(record ? draftFrom(record) : EMPTY);
    setSaved(false);
    setError('');
    setFileError('');
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setFileError('');
    try {
      const attachment = await accountRequest<{ id: number }>(
        `${MY_RESOURCES}/files?${new URLSearchParams({ name: file.name })}`, file,
      );
      edit({ stored_file_id: attachment.id });
    } catch (problem) {
      setFileError(problem instanceof AccountError ? problem.fields.file ?? problem.message : 'Could not upload the file.');
    } finally {
      setBusy(false);
    }
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await accountRequest<Saved>(
        current ? `${MY_RESOURCES}/${current.id}` : MY_RESOURCES,
        { ...draft, base_amount: draft.base_amount || '0.00' },
        current ? 'PUT' : 'POST',
      );
      setResources((previous) => [result, ...previous.filter((resource) => resource.id !== result.id)]);
      setCurrent(result);
      setDraft(draftFrom(result));
      setSaved(true);
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.fields.base_amount ?? problem.message : 'Could not save your resource.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="cb-container cb-tutor">
        <h1>My resources</h1>
        {error && <p role="alert" className="cb-tutor__error">{error}</p>}
        {!options && !error && <p role="status">Loading resources…</p>}
        {options && (
          <>
            <Button type="button" disabled={busy} onClick={() => select()}>New draft</Button>
            <ul className="cb-tutor__slots">
              {resources.filter((record) => record.visibility_status === 'draft').map((record) => (
                <li key={record.id}>
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => select(record)}>
                    Edit {record.title || 'untitled resource'}
                  </Button>
                  <span>{record.buyer_price} PLN</span>
                </li>
              ))}
            </ul>
            <form className="cb-tutor__form" onSubmit={save}>
              <h2>{current ? 'Edit resource draft' : 'New resource draft'}</h2>
              <label htmlFor="resource-title">Title</label>
              <input id="resource-title" maxLength={120} value={draft.title} onChange={(event) => edit({ title: event.target.value })} />
              <label htmlFor="resource-description">Description</label>
              <textarea id="resource-description" rows={4} maxLength={5000} value={draft.description}
                onChange={(event) => edit({ description: event.target.value })} />
              <fieldset>
                <legend>Subjects</legend>
                {options.subjects.map((subject) => (
                  <label key={subject.id}>
                    <input type="checkbox" checked={draft.subject_ids.includes(subject.id)} onChange={(event) => edit({
                      subject_ids: event.target.checked
                        ? [...draft.subject_ids, subject.id] : draft.subject_ids.filter((id) => id !== subject.id),
                    })} />
                    {' '}{subject.name}
                  </label>
                ))}
              </fieldset>
              <label htmlFor="resource-level">Education level</label>
              <select id="resource-level" value={draft.education_level_id ?? ''}
                onChange={(event) => edit({ education_level_id: event.target.value ? Number(event.target.value) : null })}>
                <option value="">Select a level</option>
                {options.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
              </select>
              <label htmlFor="resource-file">Study file</label>
              <input id="resource-file" type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy}
                onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
              {fileError && <p role="alert" className="cb-tutor__error">{fileError}</p>}
              {draft.stored_file_id && (
                <div className="cb-tutor__row">
                  <span>Study file attached</span>
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => edit({ stored_file_id: null })}>Remove file</Button>
                </div>
              )}
              <label htmlFor="resource-access">Access</label>
              <select id="resource-access" value={draft.access_type} onChange={(event) => {
                if (event.target.value === 'free') edit({ access_type: 'free', base_amount: '0.00' });
                else edit({ access_type: 'paid' });
              }}>
                <option value="free">Free</option>
                <option value="paid">Paid</option>
              </select>
              {draft.access_type === 'paid' && (
                <>
                  <label htmlFor="resource-price">Base price in PLN</label>
                  <input id="resource-price" type="number" min="0" step="0.01" value={draft.base_amount}
                    onChange={(event) => edit({ base_amount: event.target.value })} />
                </>
              )}
              {current && current.access_type === draft.access_type && current.base_amount === draft.base_amount && (
                <output>Base {current.base_amount} PLN · Markup {current.platform_markup} PLN · Buyer pays {current.buyer_price} PLN</output>
              )}
              {saved && <p role="status">Resource draft saved.</p>}
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</Button>
            </form>
          </>
        )}
      </main>
    </>
  );
}
