import { API_URL } from './api';

export class AccountError extends Error {
  readonly fields: Record<string, string>;
  readonly status?: number;

  constructor(
    message: string,
    fields: Record<string, string> = {},
    status?: number,
  ) {
    super(message);
    this.fields = fields;
    this.status = status;
  }
}

export async function identityRequest<T>(
  path: string, payload?: object, token?: string, method = payload ? 'POST' : 'GET',
): Promise<T> {
  const headers = new Headers();
  if (payload) headers.set('Content-Type', payload instanceof Blob ? payload.type : 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: payload instanceof Blob ? payload : payload ? JSON.stringify(payload) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new AccountError('Could not reach Crambridge. Try again in a moment.');
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => undefined);
  if (!response.ok) {
    const fields = Object.fromEntries(
      (body?.error?.fields ?? []).map((field: { path: string; message: string }) =>
        [field.path.replace(/^body\./, ''), field.message]),
    );
    throw new AccountError(
      body?.error?.message ?? body?.detail ?? 'The request could not be completed.',
      fields,
      response.status,
    );
  }
  return body as T;
}
