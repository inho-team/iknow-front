'use client';
import { Children, useId, useState, type ReactNode } from 'react';
import { Button, ErrorState, Panel } from './index.js';
import { Skeleton } from './skeleton.js';
import { parseDateRange, type RangeValue } from './range.js';
export * from './range.js';
export function DeltaBadge({
  ratio,
  goodWhen = 'none',
  compareNote = '전월 대비'
}: {
  ratio: number;
  goodWhen?: 'up' | 'down' | 'none';
  compareNote?: string;
}) {
  if (!Number.isFinite(ratio)) return <span>{compareNote}</span>;
  const direction = ratio > 0 ? 'up' : 'down',
    percent = Math.abs(ratio * 100).toFixed(1) + '%';
  const tone = !ratio || goodWhen === 'none' ? 'neutral' : goodWhen === direction ? 'positive' : 'critical';
  return (
    <span style={{ color: 'var(--iknow-' + tone + ')' }}>
      <span aria-hidden>{ratio === 0 ? '→ 변동 없음' : (ratio > 0 ? '↑ +' : '↓ −') + percent}</span>
      <span className="iknow-sr-only">
        {compareNote} {ratio === 0 ? '변동 없음' : percent + (ratio > 0 ? ' 증가' : ' 감소')}
      </span>
    </span>
  );
}
type StatProps = {
  label: string;
  value: string | number | null;
  unit?: string;
  hint?: string;
  delta?: number;
  href?: string;
  sparkline?: ReactNode;
  state?: 'loading' | 'error' | 'empty' | 'ready';
  onRetry?: () => void;
};
export function StatCard({ label, value, unit, hint, delta, href, sparkline, state = 'ready', onRetry }: StatProps) {
  return (
    <Panel style={{ minHeight: 'var(--iknow-chart-height-sm)' }}>
      {href ? <a href={href}>{label}</a> : label}
      {state === 'loading' ? (
        <Skeleton />
      ) : state === 'error' ? (
        <ErrorState retry={onRetry}>조회 실패</ErrorState>
      ) : state === 'empty' || value === null ? (
        <p>데이터 없음</p>
      ) : (
        <>
          <strong className="iknow-metric iknow-numeric">
            {value}
            {unit}
          </strong>
          {delta !== undefined && <DeltaBadge ratio={delta} />}
          {sparkline}
        </>
      )}
      <small>{hint}</small>
    </Panel>
  );
}
export function KpiGrid({ children, columns = 4 }: { children: ReactNode; columns?: 2 | 3 | 4 }) {
  return (
    <ul className="iknow-kpis" data-columns={columns}>
      {Children.map(children, (c) => (
        <li>{c}</li>
      ))}
    </ul>
  );
}
export function SectionHeader({
  title,
  level = 2,
  id,
  description,
  actions
}: {
  title: string;
  level?: 2 | 3 | 4;
  id?: string;
  description?: string;
  actions?: ReactNode;
}) {
  const Heading = level === 2 ? 'h2' : level === 3 ? 'h3' : 'h4';
  return (
    <div>
      <Heading id={id}>{title}</Heading>
      {description && <p>{description}</p>}
      {actions}
    </div>
  );
}
export function DateRangePreset({
  value,
  hiddenParams = {},
  onChange
}: {
  value: RangeValue;
  hiddenParams?: Record<string, string>;
  onChange?: (next: RangeValue) => void;
}) {
  const id = useId();
  const [error, setError] = useState(false);
  const [custom, set] = useState(value.range === 'custom');
  return (
    <form method="get" onSubmit={(e) => submitRange(e, custom, setError, onChange)}>
      <Hidden params={hiddenParams} />{' '}
      <label>
        기간
        <select
          name="range"
          className="iknow-ui-input"
          defaultValue={value.range}
          onChange={(e) => {
            set(e.target.value === 'custom');
            setError(false);
          }}
        >
          {['24h', '7d', '30d', '90d', '12m', 'ytd', 'all', 'custom'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {custom && (
        <>
          {(['from', 'to'] as const).map((k) => (
            <label key={k}>
              {k === 'from' ? '시작일' : '종료일'}
              <input
                className="iknow-ui-input"
                required
                type="date"
                name={k}
                defaultValue={value[k]}
                aria-invalid={error}
                aria-describedby={error ? id : undefined}
              />
            </label>
          ))}
        </>
      )}
      {error && (
        <p role="alert" id={id}>
          시작일과 종료일을 확인해 주세요.
        </p>
      )}
      <Button type="submit">적용</Button>
    </form>
  );
}

function Hidden({ params: hiddenParams }: { params: Record<string, string> }) {
  return (
    <>
      {' '}
      {Object.entries(hiddenParams)
        .filter(([k]) => !['range', 'cursor', 'from', 'to'].includes(k))
        .map(([k, v]) => (
          <input type="hidden" name={k} key={k} value={v} />
        ))}
    </>
  );
}
function submitRange(
  e: import('react').FormEvent<HTMLFormElement>,
  custom: boolean,
  setError: (v: boolean) => void,
  onChange?: (next: RangeValue) => void
) {
  const data = new FormData(e.currentTarget);
  const q = new URLSearchParams();
  data.forEach((v, k) => {
    if (typeof v === 'string') q.set(k, v);
  });
  const next = parseDateRange(q);
  if (custom && next.range !== 'custom') {
    e.preventDefault();
    setError(true);
    return;
  }
  setError(false);
  if (onChange) {
    e.preventDefault();
    onChange(next);
  }
}
