import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';

export type TextFieldProps = Omit<ComponentPropsWithRef<'input'>, 'children' | 'type'> & {
  id?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';
};

type FieldProps = Pick<TextFieldProps, 'label' | 'hint' | 'error' | 'aria-describedby' | 'aria-invalid'> & {
  id: string;
  children: (wiring: Pick<TextFieldProps, 'id' | 'aria-describedby' | 'aria-invalid'>) => ReactNode;
};

export function Field({
  id,
  label,
  hint,
  error,
  'aria-describedby': description,
  'aria-invalid': invalid,
  children
}: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [description, hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="iknow-ui-field">
      <label className="iknow-ui-field-label" htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': errorId ? true : invalid })}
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
  const fallback = useId();
  return (
    <Field {...{ label, hint, error }} id={id ?? fallback} aria-describedby={description} aria-invalid={invalid}>
      {(wiring) => <input {...inputProps} {...wiring} type={type} className={`iknow-ui-input ${className}`.trim()} />}
    </Field>
  );
}
