import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { Field } from './text-field.js';
export type SelectProps = ComponentPropsWithRef<'select'> & { label: ReactNode } & (
    | { layout?: undefined; hint?: undefined; error?: undefined }
    | { layout: 'field'; hint?: ReactNode; error?: ReactNode }
  );
export function Select({ label, id, layout, hint, error, ...props }: SelectProps) {
  const fallback = useId();
  const name = id ?? fallback;
  if (layout) {
    const { className = '', ...rest } = props;
    return (
      <Field
        {...{ label, hint, error }}
        id={name}
        aria-describedby={props['aria-describedby']}
        aria-invalid={props['aria-invalid']}
      >
        {(wiring) => <select {...rest} {...wiring} className={`iknow-ui-input ${className}`.trim()} />}
      </Field>
    );
  }
  return (
    <label htmlFor={name}>
      {label}
      <select className="iknow-ui-input" {...props} id={name} />
    </label>
  );
}
