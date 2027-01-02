'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './index.js';
export type Notice = {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
  icon?: ReactNode;
  action?: { label: string; onClick: () => void };
};
export type ToastProps = {
  items: readonly Notice[];
  onDismiss: (id: string) => void;
  duration?: number;
  variant?: 'inverse';
  placement?: 'bottom';
  closeButton?: boolean;
  pauseWhenHidden?: boolean;
};
function useHidden(enabled: boolean) {
  const [hidden, set] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const sync = () => set(document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [enabled]);
  return enabled && hidden;
}
function useTimer(paused: boolean, duration: number, id: string, onDismiss: ToastProps['onDismiss']) {
  const remaining = useRef(duration);
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = setTimeout(() => onDismiss(id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - start;
    };
  }, [paused, id, onDismiss]);
}
function Message({
  notice,
  onDismiss,
  duration = 6000,
  variant,
  closeButton = true,
  pauseWhenHidden = false
}: Omit<ToastProps, 'items' | 'placement'> & { notice: Notice }) {
  const { action, icon } = notice;
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const hidden = useHidden(pauseWhenHidden);
  const held = [hover, focus, hidden, duration <= 0, action].some(Boolean);
  useTimer(held, duration, notice.id, onDismiss);
  const look = variant && ({ variant: 'ghost', size: 'sm' } as const);
  return (
    <div
      className="iknow-toast"
      {...(variant && { 'data-variant': variant, 'data-tone': notice.tone })}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.message}</span>
      {action && (
        <Button {...look} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
      {(closeButton || action) && (
        <Button {...look} aria-label={notice.message + ' 닫기'} onClick={() => onDismiss(notice.id)}>
          닫기
        </Button>
      )}
    </div>
  );
}
export function Toast({ items, placement, ...props }: ToastProps) {
  return (
    <div className="iknow-stack" data-placement={placement}>
      {items.slice(-3).map((notice) => (
        <Message key={notice.id} notice={notice} {...props} />
      ))}
    </div>
  );
}
