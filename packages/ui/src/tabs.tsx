'use client';
import { useId, type ReactNode } from 'react';
export type Tab = { id: string; label: string; panel: ReactNode };
export function Tabs({
  items,
  value,
  onChange,
  label
}: {
  items: readonly Tab[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const base = useId();
  const active = items.find((t) => t.id === value) ?? items[0];
  return (
    <div className="iknow-tabs">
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
              const next: Record<string, number> = {
                ArrowRight: i + 1,
                ArrowLeft: i - 1,
                Home: 0,
                End: items.length - 1
              };
              if (!Object.hasOwn(next, event.key)) return;
              event.preventDefault();
              const index = (next[event.key] + items.length) % items.length;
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
