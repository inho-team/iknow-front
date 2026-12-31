import type { ComponentPropsWithRef } from 'react';

export type TextFieldProps = Omit<ComponentPropsWithRef<'input'>, 'children' | 'type'> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';
};

export function TextField({
  id,
  label,
  hint,
  error,
  type = 'text',
  className = '',
  'aria-describedby': description,
  'aria-invalid': invalid,
  ...inputProps
}: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [description, hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="iknow-ui-field">
      <label className="iknow-ui-field-label" htmlFor={id}>
        {label}
      </label>
      <input
        {...inputProps}
        id={id}
        type={type}
        className={`iknow-ui-input ${className}`.trim()}
        aria-describedby={describedBy}
        aria-invalid={errorId ? true : invalid}
      />
      {hintId && (
        <p id={hintId} className="iknow-ui-field-hint">
          {hint}
        </p>
      )}
      {errorId && (
        <p id={errorId} className="iknow-ui-field-error">
          {error}
        </p>
      )}
    </div>
  );
}
