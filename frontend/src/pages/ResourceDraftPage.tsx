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
  stored_file_id: number | null;
  access_type: 'free' | 'paid';
  base_amount: string;
};
type Saved = Draft & {
  id: number; platform_markup: string; buyer_price: string; visibility_status: string;
  stored_file_name?: string | null; stored_file_size?: number | null; featured?: boolean;
};
const MY_RESOURCES = '/tutors/me/resources';
const EMPTY: Draft = {
  title: '', description: '', subject_ids: [], education_level_id: null,
  stored_file_id: null, access_type: 'free', base_amount: '0.00',
};

function formatFileSize(bytes: number) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes} B`;
}

function draftFrom(resource: Saved): Draft {
  const { title, description, subject_ids, education_level_id, stored_file_id, access_type, base_amount } = resource;
  return { title, description, subject_ids, education_level_id, stored_file_id, access_type, base_amount };
}

export function TutorResourcesPage() {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role === 'tutor';
  const [resources, setResources] = useState<Saved[]>();
  const [options, setOptions] = useState<Options>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState<number>();
  const location = useLocation();
  useEffect(() => {
    let active = true;
    Promise.all([accountRequest<Saved[]>(MY_RESOURCES), accountRequest<Options>('/catalogue/lesson-options')])
      .then(([result, choices]) => { if (active) { setResources(result); setOptions(choices); } })
      .catch(() => { if (active) setError('Could not load your resources.'); });
    return () => { active = false; };
  }, [accountRequest]);

  const removeDraft = async (resource: Saved) => {
    if (!window.confirm(`Delete "${resource.title || 'Untitled resource'}"?`)) return;
    setDeleting(resource.id);
    setError('');
    setNotice('');
    try {
      await accountRequest(`${MY_RESOURCES}/${resource.id}`, undefined, 'DELETE');
      setResources(items => items?.filter(item => item.id !== resource.id));
      setNotice('Resource draft deleted.');
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.message : 'Could not delete the draft.');
    } finally {
      setDeleting(undefined);
    }
  };
  const setVisibility = async (resource: Saved, visibility_status: 'published' | 'draft') => {
    try {
      const saved = await accountRequest<Saved>(`${MY_RESOURCES}/${resource.id}`, { visibility_status, featured: false }, 'PUT');
      setResources(items => items?.map(item => item.id === saved.id ? saved : item));
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.message : 'Could not change publication status.');
    }
  };
  const message = notice || location.state?.notice;
  return (
    <WorkspacePage title="My Study Resources" description="Upload, price, and manage your PDF, PNG, and JPG learning materials."
      action={<Link className="cb-btn cb-btn--primary" to={ROUTES.TUTOR_RESOURCE_NEW}>+ Upload Resource</Link>}>
      <div className="cb-workspace__columns">
      <section className="cb-dashboard__card cb-workspace__card">
        <h2>Published &amp; Draft Resources{resources ? ` (${resources.length})` : ''}</h2>
        {message && <p className="cb-tutor__feedback" role="status">{message}</p>}
        {error && <p role="alert" className="cb-tutor__error">{error}</p>}
        {!resources && !error && <p role="status">Loading resources…</p>}
        {resources?.length === 0 && <p>You have no resources yet.</p>}
        <ul className="cb-workspace__records">
          {resources?.map(resource => {
            const status = preview && resource.featured ? 'published' : resource.visibility_status;
            const subjects = options?.subjects.filter(option => resource.subject_ids.includes(option.id)).map(option => option.name) ?? [];
            const level = options?.levels.find(option => option.id === resource.education_level_id)?.name;
            return <li className="cb-workspace__record" key={resource.id}>
              <div>
              <strong>{resource.title || 'Untitled resource'}</strong>
              <div className="cb-workspace__choices">
                <span className="cb-dashboard__pill cb-tutor__status">{status}</span>
                {resource.stored_file_name && <span className="cb-dashboard__pill">{resource.stored_file_name.split('.').at(-1)?.toUpperCase()}</span>}
              </div>
              <p>{[resource.stored_file_size && formatFileSize(resource.stored_file_size), ...subjects, level].filter(Boolean).join(' · ')}</p>
              {preview && resource.featured && <p>142 downloads · 4.9 ★ (18)</p>}
              <strong>{resource.access_type === 'free' ? 'Free' : `${resource.base_amount} PLN base (${resource.buyer_price} PLN listed)`}</strong>
              </div>
              <div className="cb-workspace__record-actions">
                <Link className="cb-btn cb-btn--secondary" to={`${ROUTES.TUTOR_RESOURCES}/${resource.id}`}>Edit Resource</Link>
                <button className="cb-workspace__text-action" type="button" disabled={!preview}
                  onClick={() => { void setVisibility(resource, status === 'published' ? 'draft' : 'published'); }}>
                  {status === 'published' ? 'Unpublish' : 'Publish'}
                </button>
                {status === 'draft' && <button className="cb-workspace__text-action" type="button" disabled={deleting !== undefined}
                  onClick={() => { void removeDraft(resource); }}>Delete draft</button>}
              </div>
            </li>;
          })}
        </ul>
      </section>
      <aside className="cb-dashboard__card cb-workspace__card">
        <h2>Resource Earnings &amp; Fee Rules</h2>
        <h3 className="cb-workspace__kicker">Monetization Summary</h3>
        <strong className="cb-workspace__amount">{preview ? '2,840.00 PLN' : '—'}</strong>
        <p>{preview ? 'Total net resource earnings' : 'Resource earnings are currently unavailable.'}</p>
        <hr />
        <h3>Platform Fee Policy</h3>
        <p>Free resources carry 0 PLN fees. Paid resources automatically add a 10% buyer markup fee on top of your base price.</p>
      </aside>
      </div>
    </WorkspacePage>
  );
}

function priceBreakdown(draft: Draft) {
  const amount = draft.access_type === 'free' ? '0' : draft.base_amount;
  if (!/^\d{0,10}(?:\.\d{0,2})?$/.test(amount)) return null;
  const [whole, cents = ''] = amount.split('.');
  // Calculate in grosze so the preview rounds the same way as the backend.
  const base = Number(whole) * 100 + Number(cents.padEnd(2, '0'));
  const markup = Math.round(base / 10);
  return { base: (base / 100).toFixed(2), markup: (markup / 100).toFixed(2), total: ((base + markup) / 100).toFixed(2) };
}

export function ResourceDraftPage({ resourceId }: { resourceId?: string }) {
  const { accountRequest } = useAuth();
  const preview = useRolePreview()?.role === 'tutor';
  const navigate = useNavigate();
  const [options, setOptions] = useState<Options>();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [fileName, setFileName] = useState<string | null>();
  const [fileSize, setFileSize] = useState<number | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const [published, setPublished] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Options>('/catalogue/lesson-options'),
      resourceId ? accountRequest<Saved>(`${MY_RESOURCES}/${resourceId}`) : Promise.resolve(undefined),
    ]).then(([choices, resource]) => {
      if (!active) return;
      if (resource && resource.visibility_status !== 'draft' && !preview) {
        setError('This resource is not an editable draft.');
        return;
      }
      if (resource) {
        setDraft(draftFrom(resource));
        setFileName(resource.stored_file_name);
        setFileSize(resource.stored_file_size);
        setPublished(resource.visibility_status === 'published' || Boolean(resource.featured));
      }
      setOptions(choices);
    }).catch(() => { if (active) setError('Could not load the resource editor.'); });
    return () => { active = false; };
  }, [accountRequest, resourceId, preview]);

  const edit = (values: Partial<Draft>) => {
    setDraft((previous) => ({ ...previous, ...values }));
    setDirty(true);
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setFileError('');
    try {
      const attachment = await accountRequest<{ id: number; file_name: string; size_bytes?: number }>(
        `${MY_RESOURCES}/files?${new URLSearchParams({ name: file.name })}`, file,
      );
      edit({ stored_file_id: attachment.id });
      setFileName(attachment.file_name);
      setFileSize(attachment.size_bytes ?? file.size);
    } catch (problem) {
      setFileError(problem instanceof AccountError ? problem.fields.file ?? problem.message : 'Could not upload the file.');
    } finally {
      setBusy(false);
    }
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (published && (!draft.title.trim() || !draft.subject_ids.length || !draft.education_level_id
      || !draft.stored_file_id || (draft.access_type === 'paid' && Number(draft.base_amount) <= 0))) {
      setError('To publish, enter a title, subject and target level, attach a file and set the price for a paid resource.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await accountRequest<Saved>(
        resourceId ? `${MY_RESOURCES}/${resourceId}` : MY_RESOURCES,
        { ...draft, base_amount: draft.base_amount || '0.00',
          ...(preview ? { visibility_status: published ? 'published' : 'draft', featured: false } : {}) },
        resourceId ? 'PUT' : 'POST',
      );
      navigate(ROUTES.TUTOR_RESOURCES, { replace: true, state: { notice: published ? 'Resource saved.' : 'Resource draft saved.' } });
    } catch (problem) {
      setError(problem instanceof AccountError ? problem.fields.base_amount ?? problem.message : 'Could not save your resource.');
    } finally {
      setBusy(false);
    }
  };
  const prices = priceBreakdown(draft);

  return (
    <WorkspacePage title={resourceId ? 'Edit Learning Resource' : 'Upload Learning Resource'}
      description="Manage study material details, file upload, access pricing, and publication status."
      back={{ to: ROUTES.TUTOR_RESOURCES, label: 'Back to My Resources',
        onClick: event => { if (dirty && !window.confirm('Discard unsaved changes?')) event.preventDefault(); } }}>
        {error && <p role="alert" className="cb-tutor__error">{error}</p>}
        {!options && !error && <p role="status">Loading the resource editor…</p>}
        {options && (
            <form className="cb-workspace__columns" onSubmit={save}>
              <div className="cb-dashboard__card cb-workspace__editor">
              <div className="cb-workspace__field">
              <label htmlFor="resource-title">Resource Title</label>
              <input id="resource-title" maxLength={120} value={draft.title} onChange={(event) => edit({ title: event.target.value })} />
              </div>
              <SubjectPicker choices={options.subjects} selected={draft.subject_ids} onChange={value => edit({ subject_ids: value })} />
              <div className="cb-workspace__field">
              <label htmlFor="resource-level">Target Level</label>
              <select id="resource-level" value={draft.education_level_id ?? ''}
                onChange={(event) => edit({ education_level_id: event.target.value ? Number(event.target.value) : null })}>
                <option value="">Select a level</option>
                {options.levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
              </select>
              </div>
              <div className="cb-workspace__field">
              <label htmlFor="resource-description">Description</label>
              <textarea id="resource-description" rows={4} maxLength={5000} value={draft.description}
                onChange={(event) => edit({ description: event.target.value })} />
              </div>
              <fieldset className="cb-workspace__field">
              <legend>Resource File (PDF, PNG, JPG · max 25 MB)</legend>
              <div className="cb-workspace__file">
              <span className="cb-dashboard__pill">{fileName?.split('.').at(-1)?.toUpperCase() ?? 'FILE'}</span>
              <span>{fileName || 'Choose a learning resource'}{fileSize != null && <small className="cb-workspace__file-size">{formatFileSize(fileSize)}</small>}</span>
              <input id="resource-file" type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy}
                onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
              <label className="cb-btn cb-btn--secondary" htmlFor="resource-file">{fileName ? 'Replace File' : 'Choose File'}</label>
              {draft.stored_file_id && <button type="button" className="cb-workspace__text-action" disabled={busy}
                onClick={() => { edit({ stored_file_id: null }); setFileName(null); setFileSize(null); }}>Remove file</button>}
              </div>
              {fileError && <p role="alert" className="cb-tutor__error">{fileError}</p>}
              </fieldset>
              <fieldset className="cb-workspace__field">
              <legend>Access Type &amp; Base Tutor Price (PLN)</legend>
              <div className="cb-workspace__choices cb-workspace__access">
                <label className="cb-workspace__option"><input type="radio" name="access" checked={draft.access_type === 'free'}
                  onChange={() => edit({ access_type: 'free', base_amount: '0.00' })} /> Free</label>
                <label className="cb-workspace__option"><input type="radio" name="access" checked={draft.access_type === 'paid'}
                  onChange={() => edit({ access_type: 'paid' })} /> Paid</label>
              {draft.access_type === 'paid' && (
                  <input aria-label="Base price in PLN" type="number" min="0" step="0.01" value={draft.base_amount}
                    onChange={(event) => edit({ base_amount: event.target.value })} />
              )}
              </div>
              {draft.access_type === 'paid' && <small>10% platform markup fee is added automatically.</small>}
              </fieldset>
              <fieldset className="cb-workspace__field">
                <legend>Publication Status</legend>
                <label className="cb-workspace__switch"><input type="checkbox" role="switch" checked={published} disabled={!preview}
                  onChange={event => { setPublished(event.target.checked); setDirty(true); }} /> Published (Visible to Learners)</label>
              </fieldset>
              </div>
              <aside className="cb-dashboard__card cb-workspace__card">
              <span className="cb-workspace__kicker">Resource Preview &amp; Pricing</span>
              <h3 className="cb-workspace__preview-title">{draft.title || 'Untitled resource'}</h3>
              <div className="cb-workspace__choices">
                {options.subjects.filter(option => draft.subject_ids.includes(option.id)).map(option => <span className="cb-dashboard__pill" key={option.id}>{option.name}</span>)}
                {draft.education_level_id && <span className="cb-dashboard__pill">{options.levels.find(option => option.id === draft.education_level_id)?.name}</span>}
                {fileName && <span className="cb-dashboard__pill">{fileName.split('.').at(-1)?.toUpperCase()}{fileSize != null && ` · ${formatFileSize(fileSize)}`}</span>}
              </div>
              <hr />
              {prices && (
                <output>
                  <p className="cb-workspace__price-row">Tutor Base Price: <span>{prices.base} PLN</span></p>
                  <p className="cb-workspace__price-row">Platform Markup (10%): <span>+{prices.markup} PLN</span></p>
                  <strong className="cb-workspace__price-row">Listed Buyer Price: <span>{prices.total} PLN</span></strong>
                </output>
              )}
              <p>Status: {published ? 'Published' : 'Draft'}</p>
              <div className="cb-workspace__side-actions">
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : published ? 'Save & Publish Changes' : 'Save draft'}</Button>
                <Link className="cb-btn cb-btn--secondary" to={ROUTES.TUTOR_RESOURCES}
                  onClick={event => { if (dirty && !window.confirm('Discard unsaved changes?')) event.preventDefault(); }}>Cancel</Link>
              </div>
              </aside>
            </form>
        )}
    </WorkspacePage>
  );
}

export function EditResourceDraftPage() {
  const { resourceId } = useParams();
  return <ResourceDraftPage key={resourceId} resourceId={resourceId} />;
}
