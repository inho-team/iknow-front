import { useId, type ComponentPropsWithoutRef } from 'react';
export function Select({ label, id, ...props }: ComponentPropsWithoutRef<'select'> & { label: string }) {
  const fallback = useId();
  return (
    <label htmlFor={id ?? fallback}>
      {label}
      <select className="iknow-ui-input" {...props} id={id ?? fallback} />
    </label>
  );
}
