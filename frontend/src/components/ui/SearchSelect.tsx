import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SearchSelectOption {
  label: string;
  value: string;
}

interface SearchSelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  resetLabel?: string;
  options: SearchSelectOption[];
  ariaLabel: string;
}

export function SearchSelect({
  value,
  onChange,
  placeholder,
  resetLabel = 'Any',
  options,
  ariaLabel,
}: SearchSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div className="cb-select" ref={containerRef}>
      <button
        type="button"
        className="cb-select__trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span
          className={`cb-select__value ${
            !selectedOption ? 'cb-select__value--placeholder' : ''
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`cb-select__chevron ${open ? 'cb-select__chevron--open' : ''}`}
        />
      </button>

      {open && (
        <div className="cb-select__menu" role="listbox" aria-label={ariaLabel}>
          {value !== '' && (
            <>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="cb-select__option cb-select__option--reset"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                <span>{resetLabel}</span>
              </button>
              <div className="cb-select__divider" />
            </>
          )}

          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`cb-select__option ${
                  isSelected ? 'cb-select__option--selected' : ''
                }`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={15} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}