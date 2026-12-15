import { AccountError } from '../config/identity';
import { ROUTES } from '../routes/paths';

type PreviewRecord = Record<string, unknown> & { id: number };

export function createPreviewRequest() {
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7);
  const weeklyHours = [[0, 16, 20], [1, 17, 20], [3, 16, 20], [4, 15, 20], [5, 10, 14]];
  const records = new Map<string, PreviewRecord[]>([
    ['/tutors/me/offers', [{
      id: 1, title: 'High School & University Calculus / Linear Algebra', subject_ids: [1], education_level_id: 1,
      lesson_format: 'online', hourly_price_amount: '85.00', visibility_status: 'draft', featured: true,
      description: 'Practice equations and functions.', lesson_conditions: 'Bring your class notes.',
    }, {
      id: 2, title: 'Matura Mathematics – Basic & Extended Exam Prep (Wrocław)',
      subject_ids: [1], education_level_id: 1, lesson_format: 'hybrid', hourly_price_amount: '65.00',
      visibility_status: 'draft', featured: true, description: 'Prepare for the Matura examination.',
      lesson_conditions: 'Bring a calculator and your previous papers.',
    }, {
      id: 3, title: 'University Linear Algebra & Proofs Workshop', subject_ids: [1], education_level_id: 2,
      lesson_format: 'online', hourly_price_amount: '95.00', visibility_status: 'draft',
      description: 'Practice proofs and matrix operations.', lesson_conditions: '',
    }]],
    ['/tutors/me/resources', [{
      id: 1, title: 'Calculus I – Exam Formula & Derivative Guide', subject_ids: [1], education_level_id: 2,
      stored_file_id: 10, stored_file_name: 'calculus-1-formula-guide.pdf', stored_file_size: 1_400_000,
      access_type: 'paid', base_amount: '20.00', buyer_price: '22.00', platform_markup: '2.00',
      description: 'A short worksheet for the first lesson.', visibility_status: 'draft', featured: true,
    }, {
      id: 2, title: 'Matura Extended Math — Geometry Cheat Sheet', subject_ids: [1], education_level_id: 1,
      stored_file_id: 11, stored_file_name: 'matura-geometry.png', stored_file_size: 2_800_000, access_type: 'free', base_amount: '0.00',
      buyer_price: '0.00', description: 'Geometry formulas at a glance.', visibility_status: 'published',
    }, {
      id: 3, title: 'Linear Algebra — Eigenvalues & Matrix Proofs', subject_ids: [1], education_level_id: 2,
      stored_file_id: 12, stored_file_name: 'linear-algebra.pdf', stored_file_size: 3_100_000, access_type: 'paid', base_amount: '25.00',
      buyer_price: '27.50', description: 'Worked matrix proofs and exam practice.', visibility_status: 'draft',
    }]],
    ['/tutors/me/availability', weeklyHours.map(([day, from, to], index) => ({
      id: index + 1,
      starts_at: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + day, from).toISOString(),
      ends_at: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + day, to).toISOString(),
      status: 'free',
    }))],
  ]);
  let nextId = 100;
  const fileNames = new Map([[10, 'calculus-1-formula-guide.pdf'], [11, 'matura-geometry.png'], [12, 'linear-algebra.pdf']]);
  const fileSizes = new Map([[10, 1_400_000], [11, 2_800_000], [12, 3_100_000]]);
  const linkedChildren = [{ id: 'preview-child', name: 'Maja Kowalska' }];
  const notifications = [
    { type: 'booking', alert_text: 'Alex Majewski booked 1:1 Calculus for Thu, Dec 3 at 17:00.', minutes: 12, destination: ROUTES.TUTOR_SCHEDULE },
    { type: 'reschedule', alert_text: 'Anna Majewska (Parent) requested to reschedule Alex’s Friday lesson.', minutes: 60, destination: ROUTES.TUTOR_SCHEDULE },
    { type: 'message', alert_text: 'Piotr Zieliński: “Do you have availability for Matura prep?”', minutes: 180, destination: ROUTES.MESSAGES },
    { type: 'purchase', alert_text: 'Calculus I — Exam Formula & Derivative Guide purchased (22.00 PLN).', minutes: 1440, destination: ROUTES.TUTOR_RESOURCES },
    { type: 'qualification', alert_text: 'Your mathematics diploma was approved by a moderator.', minutes: 43200, destination: ROUTES.TUTOR_VERIFICATION },
  ].map((item, index) => ({ ...item, id: index + 1, created_at: new Date(Date.now() - item.minutes * 60_000).toISOString(), is_read: index >= 3 }));
  let profile: PreviewRecord = {
    id: 1, experience_description: 'I teach algebra and help students prepare for exams.',
    profile_image_id: null, qualifications: [{
      id: 1, label: 'MSc in Mathematics — University of Wrocław', verification_status: 'approved', proof_file_id: null,
    }],
  };

  async function request(path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<unknown> {
    const [url, query] = path.split('?');
    if (url === '/users/me/children') return structuredClone(linkedChildren);
    if (url === '/parents/children/link') return { message: 'Approval link requested in developer preview.' };
    if (url === '/auth/register' && body && 'name' in body && typeof body.name === 'string') {
      linkedChildren.push({ id: `preview-child-${nextId++}`, name: body.name });
      return;
    }
    if (url === '/notifications') return {
      items: structuredClone(notifications),
      unread_count: notifications.filter(item => !item.is_read).length,
    };
    if (url === '/notifications/read-all') { notifications.forEach(item => { item.is_read = true; }); return; }
    if (url.startsWith('/notifications/') && url.endsWith('/read')) {
      const notice = notifications.find(item => item.id === Number(url.split('/')[2]));
      if (!notice) throw new AccountError('Notification not found.', {}, 404);
      notice.is_read = true;
      return { destination: notice.destination };
    }
    if (url === '/tutors/preview-tutor/profile') {
      const offers = records.get('/tutors/me/offers')!.filter(item => item.featured || item.visibility_status === 'published')
        .map(item => ({ ...item, subject_names: ['Mathematics'], education_level: item.id === 1 ? 'High School – University' : 'High School' }));
      const resources = records.get('/tutors/me/resources')!.filter(item => item.featured || item.visibility_status === 'published')
        .map(item => ({ ...item, subject_names: ['Mathematics'], education_level: 'University' }));
      return {
        name: 'Katarzyna Nowak', experience_description: profile.experience_description, verified: true,
        offer: offers.find(item => item.id === Number(new URLSearchParams(query).get('offer_id'))) ?? null,
        offers, resources,
        qualifications: [{ label: 'MSc in Mathematics — University of Wrocław', verified: true }],
      };
    }
    if (url === '/tutors/preview-tutor/availability') return structuredClone(records.get('/tutors/me/availability'));
    if (url === '/catalogue/lesson-options') {
      return {
        subjects: [{ id: 1, name: 'Mathematics' }, { id: 2, name: 'Computer Science' }, { id: 3, name: 'Physics' }],
        levels: [{ id: 1, name: 'High School' }, { id: 2, name: 'University' }, { id: 3, name: 'High School – University' }],
      };
    }
    if (url.endsWith('/files') && body instanceof File) {
      const id = nextId++;
      fileNames.set(id, body.name);
      fileSizes.set(id, body.size);
      return { id, file_name: body.name, size_bytes: body.size };
    }
    if (url === '/tutors/me/profile') {
      if (method === 'PUT') {
        const changes = body as {
          profile_image_id?: number; qualifications: (Partial<PreviewRecord> & { label: string; proof_file_id?: number })[];
        };
        profile = {
          ...profile, ...changes,
          profile_image_name: fileNames.get(changes.profile_image_id ?? 0),
          qualifications: changes.qualifications.map((claim) => ({
            ...claim, id: claim.id ?? nextId++, verification_status: 'pending',
            proof_file_name: fileNames.get(claim.proof_file_id ?? 0),
          })),
        };
      }
      return structuredClone(profile);
    }
    if (url === '/tutors/me/availability/batch') {
      const windows = (body as { windows: { starts_at: string; ends_at: string }[] }).windows;
      const list = records.get('/tutors/me/availability')!;
      const newSlots = windows.map(window => ({ ...window, id: nextId++, status: 'free' }));
      const all = [...list, ...newSlots];
      if (newSlots.some(slot => Date.parse(slot.starts_at) >= Date.parse(slot.ends_at)
        || all.some(other => other.id !== slot.id && Date.parse(String(other.starts_at)) < Date.parse(slot.ends_at)
          && Date.parse(String(other.ends_at)) > Date.parse(slot.starts_at)))) {
        throw new AccountError('The series contains invalid or overlapping availability.');
      }
      list.push(...newSlots);
      return structuredClone(newSlots);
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
      entry.stored_file_name = fileNames.get(Number(entry.stored_file_id));
      entry.stored_file_size = fileSizes.get(Number(entry.stored_file_id));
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
