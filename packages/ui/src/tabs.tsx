'use client';
import { useId, type ReactNode } from 'react';
export type Tab = { id: string; label: ReactNode; panel: ReactNode };
function destination(key: string, index: number, count: number) {
  const next: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: count - 1 };
  return Object.hasOwn(next, key) ? (next[key] + count) % count : undefined;
}
export function Tabs({
  items,
  value,
  onChange,
  label,
  variant,
  className = ''
}: {
  items: readonly Tab[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  variant?: 'line';
  className?: string;
}) {
  const base = useId();
  const active = items.find((t) => t.id === value) ?? items[0];
  return (
    <div className={`iknow-tabs ${className}`.trim()} data-variant={variant}>
      <div role="tablist" aria-label={label}>
        {items.map((item, i) => (
          <button
            type="button"
            key={item.id}
            role="tab"
            id={base + 't' + i}
            aria-selected={active === item}
            aria-controls={base + 'p' + i}
            tabIndex={active === item ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => {
              const index = destination(event.key, i, items.length);
              if (index === undefined) return;
              event.preventDefault();
              document.getElementById(base + 't' + index)?.focus();
              onChange(items[index].id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <div
          role="tabpanel"
          key={item.id}
          id={base + 'p' + i}
          aria-labelledby={base + 't' + i}
          hidden={active !== item}
          tabIndex={0}
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}
