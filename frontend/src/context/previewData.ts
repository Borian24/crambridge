import { AccountError } from '../config/identity';

type PreviewRecord = Record<string, unknown> & { id: number };

export function createPreviewRequest() {
  const tomorrow = Date.now() + 86_400_000;
  const records = new Map<string, PreviewRecord[]>([
    ['/tutors/me/offers', [{
      id: 1, title: 'Algebra for high school', subject_ids: [1], education_level_id: 1,
      lesson_format: 'online', hourly_price_amount: '75.00', visibility_status: 'draft',
      description: 'Practice equations and functions.', lesson_conditions: 'Bring your class notes.',
    }]],
    ['/tutors/me/resources', [{
      id: 1, title: 'Algebra worksheet', subject_ids: [1], education_level_id: 1, stored_file_id: null,
      access_type: 'free', base_amount: '0.00', buyer_price: '0.00', platform_markup: '0.00',
      description: 'A short worksheet for the first lesson.', visibility_status: 'draft',
    }]],
    ['/tutors/me/availability', [{
      id: 1, starts_at: new Date(tomorrow).toISOString(),
      ends_at: new Date(tomorrow + 3_600_000).toISOString(), status: 'free',
    }]],
  ]);
  let nextId = 100;
  let profile: PreviewRecord = {
    id: 1, experience_description: 'I teach algebra and help students prepare for exams.',
    profile_image_id: null, qualifications: [{ id: 1, label: 'Mathematics degree', verification_status: 'pending', proof_file_id: null }],
  };

  async function request(path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<unknown> {
    const url = path.split('?')[0];
    if (url === '/users/me/children') return [{ id: 'preview-child', name: 'Maja Kowalska' }];
    if (url === '/notifications') return { items: [], unread_count: 0 };
    if (url === '/catalogue/lesson-options') {
      return { subjects: [{ id: 1, name: 'Mathematics' }], levels: [{ id: 1, name: 'High School' }] };
    }
    if (url.endsWith('/files') && body instanceof File) return { id: nextId++, file_name: body.name };
    if (url === '/tutors/me/profile') {
      if (method === 'PUT') {
        const changes = body as { qualifications: (Partial<PreviewRecord> & { label: string })[] };
        profile = {
          ...profile, ...changes,
          qualifications: changes.qualifications.map((claim) => ({
            ...claim, id: claim.id ?? nextId++, verification_status: 'pending',
          })),
        };
      }
      return structuredClone(profile);
    }
    const match = url.match(/^(\/tutors\/me\/(?:offers|resources|availability))(?:\/(\d+))?$/);
    const list = match && records.get(match[1]);
    if (!list || !match) throw new AccountError('This operation is unavailable in the developer preview.');
    const id = match[2] ? Number(match[2]) : undefined;
    const index = list.findIndex((entry) => entry.id === id);
    if (id !== undefined && index === -1) throw new AccountError('Preview item not found.', {}, 404);
    if (method === 'GET') return structuredClone(index === -1 ? list : list[index]);
    if (method === 'DELETE') {
      if (index !== -1) list.splice(index, 1);
      return;
    }
    const entry: PreviewRecord = {
      status: 'free', visibility_status: 'draft', ...list[index], ...body, id: id ?? nextId++,
    };
    if (match[1].endsWith('/resources')) {
      const base = entry.access_type === 'paid' ? Math.round(Number(entry.base_amount) * 100) : 0;
      const fee = Math.round(base / 10);
      entry.base_amount = (base / 100).toFixed(2);
      entry.platform_markup = (fee / 100).toFixed(2);
      entry.buyer_price = ((base + fee) / 100).toFixed(2);
    }
    if (index === -1) list.unshift(entry);
    else list[index] = entry;
    return structuredClone(entry);
  }

  return async <T>(path: string, body?: object, method?: string): Promise<T> =>
    await request(path, body, method) as T;
}
