import './FormError.css';

interface FormErrorBannerProps {
  message: string | null;
  onDismiss?: () => void;
}

export function FormErrorBanner({ message, onDismiss }: FormErrorBannerProps) {
  if (!message) return null;

  return (
    <div className="cb-form-banner" role="alert">
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          className="cb-form-banner__dismiss"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          ×
        </button>
      )}
    </div>
  );
}

interface FieldErrorProps {
  id?: string;
  message?: string;
}

export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) return null;

  return (
    <p id={id} className="cb-field-error" role="alert">
      {message}
    </p>
  );
}