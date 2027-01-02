import {
  Children,
  cloneElement,
  type ComponentPropsWithRef,
  type MouseEvent,
  type ReactElement,
  type ReactNode
} from 'react';

export type ButtonVariant = 'primary' | 'weak' | 'neutral' | 'secondary' | 'critical' | 'ghost' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl' | 'icon';
export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  bare?: boolean;
  loading?: boolean;
  loadingLabel?: ReactNode;
  asChild?: boolean;
};

type Attributes = Record<string, unknown>;

function halt(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function merge(child: ReactElement<Attributes>, outer: Attributes, halted: Attributes) {
  const inner = child.props;
  const merged: Attributes = { ...outer, ...inner };
  for (const [key, handler] of Object.entries(outer)) {
    const own = inner[key];
    if (/^on[A-Z]/.test(key) && typeof handler === 'function' && typeof own === 'function') {
      merged[key] = (...args: unknown[]) => {
        own(...args);
        handler(...args);
      };
    }
  }
  const className = [outer.className, inner.className].filter(Boolean).join(' ');
  return cloneElement(child, { ...merged, ...halted, className });
}

function content(children: ReactNode, loading: boolean, label: ReactNode) {
  if (!loading && !label) return children;
  return (
    <span className="iknow-ui-button-content">
      <span aria-hidden={(loading && Boolean(label)) || undefined}>{children}</span>
      {label && <span aria-hidden={!loading || undefined}>{label}</span>}
    </span>
  );
}

export function Button({
  variant,
  size,
  block,
  bare,
  loading = false,
  loadingLabel,
  asChild,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const look = {
    className: `iknow-ui-button ${className}`.trim(),
    ...(variant && { 'data-variant': variant }),
    ...(size && { 'data-size': size }),
    ...(block && { 'data-block': '' }),
    ...(bare && { 'data-bare': '' })
  };
  // A natively disabled button drops keyboard focus, so loading blocks activation instead.
  const halted = { 'aria-disabled': true, onClick: halt };
  const busy = loading && { ...halted, 'aria-busy': true, 'data-loading': '' };
  if (asChild) {
    const { disabled, ...rest } = props;
    return merge(
      Children.only(children) as ReactElement<Attributes>,
      { 'data-variant': 'primary', ...rest, ...look },
      { ...(disabled && halted), ...busy }
    );
  }
  return (
    <button {...props} {...busy} {...look} type={type}>
      {content(children, loading, loadingLabel)}
    </button>
  );
}
