import type { ComponentPropsWithoutRef } from 'react';

export { TextField, type TextFieldProps } from './text-field.js';

export function Button({ className = '', type = 'button', ...props }: ComponentPropsWithoutRef<'button'>) {
  return <button {...props} type={type} className={`iknow-ui-button ${className}`.trim()} />;
}

export function Panel({ className = '', ...props }: ComponentPropsWithoutRef<'section'>) {
  return <section {...props} className={`iknow-ui-panel ${className}`.trim()} />;
}

export type StatusTone = 'neutral' | 'positive' | 'critical';

type StatusIndicatorProps = ComponentPropsWithoutRef<'span'> & { tone?: StatusTone };

export function StatusIndicator({ className = '', tone = 'neutral', ...props }: StatusIndicatorProps) {
  return <span {...props} data-tone={tone} className={`iknow-ui-status ${className}`.trim()} />;
}

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function ErrorState({
  children,
  retry,
  contact
}: {
  children: React.ReactNode;
  retry?: () => void;
  contact?: string;
}) {
  return (
    <div role="alert">
      {children}
      {retry && <Button onClick={retry}>다시 시도</Button>}
      {contact && <p>{contact}</p>}
    </div>
  );
}

export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warning'; children: React.ReactNode }) {
  return (
    <div role={tone === 'warning' ? 'alert' : 'status'} data-tone={tone}>
      {children}
    </div>
  );
}
