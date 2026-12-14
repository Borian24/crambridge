import { useState, type FormEvent } from 'react';
import { API_URL } from '../config/api';
import { Button } from '../components/ui/Button';
import { FieldError, FormErrorBanner } from '../components/ui/FormError';
import { mapApiError, parseApiErrorResponse } from '../utils/formErrors';

interface OfferFormValues {
  title: string;
  description: string;
  hourly_price_amount: string;
  lesson_format: 'online' | 'in_person' | 'hybrid';
  education_level_id: string;
  subject_ids: string;
}

const INITIAL_VALUES: OfferFormValues = {
  title: '',
  description: 'One-on-one exam prep sessions tailored to the student.',
  hourly_price_amount: '-5',
  lesson_format: 'online',
  education_level_id: '1',
  subject_ids: '1',
};

export function SampleOfferFormPage() {
  const [values, setValues] = useState<OfferFormValues>(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFieldChange = <K extends keyof OfferFormValues>(
    field: K,
    value: OfferFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setSuccessMessage(null);

    // Clear only the corrected field's error while preserving all other inputs and errors
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    setSuccessMessage(null);

    const parsedSubjectIds = values.subject_ids
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);

    const payload = {
      title: values.title,
      description: values.description,
      hourly_price_amount: Number(values.hourly_price_amount),
      lesson_format: values.lesson_format,
      education_level_id: Number(values.education_level_id),
      subject_ids: parsedSubjectIds,
      visibility_status: 'draft',
    };

    try {
      const response = await fetch(`${API_URL}/examples/tutoring-offers/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const mapped = await parseApiErrorResponse(response);
        setFormError(mapped.formError);
        setFieldErrors(mapped.fieldErrors);
        return;
      }

      setFieldErrors({});
      setFormError(null);
      setSuccessMessage('Offer validated successfully.');
    } catch {
      const mapped = mapApiError(null, 'Unable to reach the server. Check your connection and retry.');
      setFormError(mapped.formError);
    } finally {
      setSubmitting(false);
    }
  };

  const simulateServerError = () => {
    const mapped = mapApiError({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Temporary server error while saving offer. Your inputs were kept — please retry.',
        fields: [],
      },
    });
    setSuccessMessage(null);
    setFieldErrors(mapped.fieldErrors);
    setFormError(mapped.formError);
  };

  const inputStyle = {
    width: '100%',
    minHeight: '42px',
    padding: '8px 12px',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    backgroundColor: 'var(--color-bg-surface)',
    marginTop: '6px',
  };

  return (
    <main className="cb-container" style={{ paddingBlock: '40px', maxWidth: '640px' }}>
      <h1 style={{ marginTop: 0 }}>Sample Tutoring Offer Form (F-041)</h1>
      <p style={{ marginBottom: '24px', color: 'var(--color-text-secondary, #4b5563)' }}>
        Validates against <code>POST /examples/tutoring-offers/validate</code>.
      </p>

      <FormErrorBanner message={formError} onDismiss={() => setFormError(null)} />

      {successMessage && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            marginBottom: '20px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: '#ecfdf3',
            border: '1px solid #abefc6',
            color: '#067647',
          }}
        >
          {successMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate style={{ display: 'grid', gap: '18px' }}>
        <div>
          <label htmlFor="offer-title" style={{ fontWeight: 600 }}>
            Offer Title
          </label>
          <input
            id="offer-title"
            type="text"
            value={values.title}
            onChange={(e) => handleFieldChange('title', e.target.value)}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? 'offer-title-error' : undefined}
            className={fieldErrors.title ? 'cb-input--invalid' : undefined}
            style={inputStyle}
          />
          <FieldError id="offer-title-error" message={fieldErrors.title} />
        </div>

        <div>
          <label htmlFor="offer-price" style={{ fontWeight: 600 }}>
            Hourly Price (PLN)
          </label>
          <input
            id="offer-price"
            type="number"
            value={values.hourly_price_amount}
            onChange={(e) => handleFieldChange('hourly_price_amount', e.target.value)}
            aria-invalid={Boolean(fieldErrors.hourly_price_amount)}
            aria-describedby={fieldErrors.hourly_price_amount ? 'offer-price-error' : undefined}
            className={fieldErrors.hourly_price_amount ? 'cb-input--invalid' : undefined}
            style={inputStyle}
          />
          <FieldError id="offer-price-error" message={fieldErrors.hourly_price_amount} />
        </div>

        <div>
          <label htmlFor="offer-format" style={{ fontWeight: 600 }}>
            Lesson Format
          </label>
          <select
            id="offer-format"
            value={values.lesson_format}
            onChange={(e) =>
              handleFieldChange('lesson_format', e.target.value as OfferFormValues['lesson_format'])
            }
            aria-invalid={Boolean(fieldErrors.lesson_format)}
            aria-describedby={fieldErrors.lesson_format ? 'offer-format-error' : undefined}
            className={fieldErrors.lesson_format ? 'cb-input--invalid' : undefined}
            style={inputStyle}
          >
            <option value="online">Online</option>
            <option value="in_person">In person</option>
            <option value="hybrid">Hybrid</option>
          </select>
          <FieldError id="offer-format-error" message={fieldErrors.lesson_format} />
        </div>

        <div>
          <label htmlFor="offer-subjects" style={{ fontWeight: 600 }}>
            Subject IDs (comma-separated)
          </label>
          <input
            id="offer-subjects"
            type="text"
            value={values.subject_ids}
            onChange={(e) => handleFieldChange('subject_ids', e.target.value)}
            aria-invalid={Boolean(fieldErrors.subject_ids)}
            aria-describedby={fieldErrors.subject_ids ? 'offer-subjects-error' : undefined}
            className={fieldErrors.subject_ids ? 'cb-input--invalid' : undefined}
            style={inputStyle}
          />
          <FieldError id="offer-subjects-error" message={fieldErrors.subject_ids} />
        </div>

        <div>
          <label htmlFor="offer-description" style={{ fontWeight: 600 }}>
            Description
          </label>
          <textarea
            id="offer-description"
            rows={3}
            value={values.description}
            onChange={(e) => handleFieldChange('description', e.target.value)}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={fieldErrors.description ? 'offer-description-error' : undefined}
            className={fieldErrors.description ? 'cb-input--invalid' : undefined}
            style={{ ...inputStyle, minHeight: '88px', fontFamily: 'inherit' }}
          />
          <FieldError id="offer-description-error" message={fieldErrors.description} />
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '4px' }}>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Validating...' : 'Validate Offer'}
          </Button>
          <Button type="button" variant="secondary" onClick={simulateServerError}>
            Simulate Server Error
          </Button>
        </div>
      </form>
    </main>
  );
}