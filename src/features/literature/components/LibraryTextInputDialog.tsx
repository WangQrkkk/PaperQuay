import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface LibraryTextInputDialogProps {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  initialValue: string;
  placeholder?: string;
  suggestions?: string[];
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  validate?: (trimmedValue: string) => string | null;
  onClose: () => void;
  onSubmit: (value: string) => void;
}

export default function LibraryTextInputDialog({
  open,
  title,
  description,
  label,
  initialValue,
  placeholder,
  suggestions,
  confirmLabel,
  cancelLabel,
  busy = false,
  validate,
  onClose,
  onSubmit,
}: LibraryTextInputDialogProps) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const suggestionsId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    setValue(initialValue);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [initialValue, open]);

  if (!open) {
    return null;
  }

  const trimmedValue = value.trim();
  const validationError = trimmedValue && validate ? validate(trimmedValue) : null;
  const canSubmit = Boolean(trimmedValue) && !validationError && !busy;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/28 px-4 backdrop-blur-[2px] dark:bg-black/45"
      onMouseDown={() => {
        if (!busy) {
          onClose();
        }
      }}
    >
      <div
        className="pq-floating-canvas w-full max-w-md p-5 shadow-[var(--pq-shadow-dialog)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--pq-text)]">
              {title}
            </h2>
            {description ? (
              <p className="mt-1.5 text-[13px] leading-5 text-[var(--pq-text-muted)]">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="pq-icon-button h-8 w-8 shrink-0 disabled:opacity-60"
          >
            <X className="h-4 w-4" strokeWidth={1.9} />
          </button>
        </div>

        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-medium text-[var(--pq-text-muted)]">
            {label}
          </span>
          <input
            ref={inputRef}
            value={value}
            placeholder={placeholder}
            list={suggestions?.length ? suggestionsId : undefined}
            aria-invalid={Boolean(validationError)}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !busy) {
                onClose();
              }

              if (event.key === 'Enter' && canSubmit) {
                onSubmit(trimmedValue);
              }
            }}
            className={[
              'pq-input h-10 w-full rounded-[12px] px-3 text-sm placeholder:text-[var(--pq-text-faint)]',
              validationError ? 'border-[var(--pq-error)] focus:border-[var(--pq-error)]' : '',
            ].join(' ')}
          />
          {validationError ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--pq-error)]">
              {validationError}
            </p>
          ) : null}
          {suggestions?.length ? (
            <datalist id={suggestionsId}>
              {suggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}
            </datalist>
          ) : null}
        </label>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="inline-flex h-9 items-center rounded-full px-4 text-xs font-medium text-[var(--pq-text-muted)] transition hover:bg-[var(--pq-hover)] hover:text-[var(--pq-text)] disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              if (canSubmit) {
                onSubmit(trimmedValue);
              }
            }}
            disabled={!canSubmit}
            className="pq-button-primary h-9 px-5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
