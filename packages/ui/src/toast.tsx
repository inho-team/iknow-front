'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from './index.js';
export type Notice = { id: string; message: string; tone: 'info' | 'success' | 'error' };
function Message({
  notice,
  onDismiss,
  duration
}: {
  notice: Notice;
  onDismiss: (id: string) => void;
  duration: number;
}) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const remaining = useRef(duration);
  useEffect(() => {
    if (hover || focus || duration <= 0) return;
    const start = performance.now();
    const timer = setTimeout(() => onDismiss(notice.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - start;
    };
  }, [hover, focus, notice.id, onDismiss, duration]);
  return (
    <div
      className="iknow-toast"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
    >
      <span role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.message}</span>
      <Button aria-label={notice.message + ' 닫기'} onClick={() => onDismiss(notice.id)}>
        닫기
      </Button>
    </div>
  );
}
export function Toast({
  items,
  onDismiss,
  duration = 6000
}: {
  items: readonly Notice[];
  onDismiss: (id: string) => void;
  duration?: number;
}) {
  return (
    <div className="iknow-stack">
      {items.slice(-3).map((notice) => (
        <Message key={notice.id} notice={notice} onDismiss={onDismiss} duration={duration} />
      ))}
    </div>
  );
}
