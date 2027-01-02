import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { Button } from './button.js';

export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from './button.js';
export { TextField, type TextFieldProps } from './text-field.js';

export function Panel({ className = '', ...props }: ComponentPropsWithoutRef<'section'>) {
  return <section {...props} className={`iknow-ui-panel ${className}`.trim()} />;
}

export type StatusTone = 'neutral' | 'positive' | 'critical';

type StatusIndicatorProps = ComponentPropsWithoutRef<'span'> & { tone?: StatusTone };

export function StatusIndicator({ className = '', tone = 'neutral', ...props }: StatusIndicatorProps) {
  return <span {...props} data-tone={tone} className={`iknow-ui-status ${className}`.trim()} />;
}

export type BadgeTone = StatusTone | 'info' | 'warning';

export function Badge({
  className = '',
  tone = 'neutral',
  ...props
}: ComponentPropsWithoutRef<'span'> & { tone?: BadgeTone }) {
  return <span {...props} data-tone={tone} className={`iknow-ui-badge ${className}`.trim()} />;
}

export type StateVariant = 'card' | 'center';
export type StateTitle = 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p';

const stateLook = (variant?: StateVariant) => variant && { className: 'iknow-ui-state', 'data-variant': variant };

export function EmptyState({
  title,
  description,
  action,
  variant,
  titleAs: Title = 'h2'
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  variant?: StateVariant;
  titleAs?: StateTitle;
}) {
  return (
    <div {...stateLook(variant)}>
      <Title>{title}</Title>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({
  children,
  retry,
  contact,
  title,
  action,
  retryLabel = '다시 시도',
  variant,
  titleAs: Title = 'h2'
}: {
  children?: ReactNode;
  retry?: () => void;
  contact?: string;
  title?: ReactNode;
  action?: ReactNode;
  retryLabel?: string;
  variant?: StateVariant;
  titleAs?: StateTitle;
}) {
  const actions = (
    <>
      {retry && <Button onClick={retry}>{retryLabel}</Button>}
      {action}
    </>
  );
  return (
    <div role="alert" {...stateLook(variant)}>
      {title && <Title>{title}</Title>}
      {variant && children ? <div>{children}</div> : children}
      {variant && (retry || action) ? <div className="iknow-ui-actions">{actions}</div> : actions}
      {contact && <p>{contact}</p>}
    </div>
  );
}

export function Banner({
  tone = 'info',
  title,
  icon,
  action,
  children
}: {
  tone?: 'info' | 'warning' | 'critical';
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const role = tone === 'info' ? 'status' : 'alert';
  if (tone !== 'critical' && !title && !icon && !action) {
    return (
      <div role={role} data-tone={tone}>
        {children}
      </div>
    );
  }
  return (
    <div role={role} data-tone={tone} className="iknow-ui-banner">
      {icon && <span aria-hidden="true">{icon}</span>}
      <div className="iknow-ui-banner-text">
        {title && <p className="iknow-ui-banner-title">{title}</p>}
        {children}
      </div>
      {action && <div className="iknow-ui-actions">{action}</div>}
    </div>
  );
}
