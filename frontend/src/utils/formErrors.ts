export interface ApiFieldError {
  path: string;
  code: string;
  message: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    fields?: ApiFieldError[];
  };
}

export interface MappedFormErrors {
  formError: string | null;
  fieldErrors: Record<string, string>;
}

const DEFAULT_ERROR_MESSAGE = 'Something went wrong on the server. Please try again.';

function normalizeFieldPath(rawPath: string): string {
  // FastAPI prefixes JSON body paths with "body." (e.g. "body.hourly_price_amount")
  const withoutLocation = rawPath.replace(/^(body|query|path)\./, '');
  // Map list-item paths like "subject_ids.0" back to the parent field "subject_ids"
  return withoutLocation.replace(/\.\d+$/, '');
}

export function mapApiError(
  payload: unknown,
  fallbackMessage = DEFAULT_ERROR_MESSAGE,
): MappedFormErrors {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof (payload as ApiErrorResponse).error === 'object' &&
    (payload as ApiErrorResponse).error !== null
  ) {
    const { message, fields } = (payload as ApiErrorResponse).error;

    if (Array.isArray(fields) && fields.length > 0) {
      const fieldErrors: Record<string, string> = {};
      for (const field of fields) {
        if (!field.path) continue;
        const key = normalizeFieldPath(field.path);
        if (!fieldErrors[key]) {
          fieldErrors[key] = field.message;
        }
      }

      if (Object.keys(fieldErrors).length > 0) {
        return { formError: null, fieldErrors };
      }
    }

    return {
      formError: message || fallbackMessage,
      fieldErrors: {},
    };
  }

  return {
    formError: fallbackMessage,
    fieldErrors: {},
  };
}

export async function parseApiErrorResponse(
  response: Response,
  fallbackMessage = DEFAULT_ERROR_MESSAGE,
): Promise<MappedFormErrors> {
  const json = await response.json().catch(() => null);
  return mapApiError(json, fallbackMessage);
}