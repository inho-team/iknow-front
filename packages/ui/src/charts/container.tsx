import { useRef, useState, useEffect, useId, type ReactNode } from 'react';
import { Button, EmptyState, ErrorState } from '../index.js';
import { Skeleton } from '../skeleton.js';
export type Point = { label: string; value: number };
export type Series = { label: string; values: number[] };
export type ChartProps = {
  title: string;
  labels: string[];
  series: Series[];
  state?: 'loading' | 'ready' | 'error' | 'empty';
  onRetry?: () => void;
};
export function buildChartTable(labels: string[], series: Series[]) {
  const count = Math.min(200, labels.length);
  return Array.from({ length: count }, (_, n) => {
    const i = count < 2 ? 0 : Math.round((n * (labels.length - 1)) / (count - 1));
    return { label: labels[i], values: series.map((s) => s.values[i]) };
  });
}
function Table({ title, labels, series }: ChartProps) {
  const [open, set] = useState(false);
  const id = useId();
  return (
    <>
      <Button aria-expanded={open} aria-controls={id} onClick={() => set(!open)}>
        {open ? '표 접기' : '표로 보기'}
      </Button>
      <div
        id={id}
        role="region"
        aria-label={title + ' 데이터'}
        tabIndex={open ? 0 : undefined}
        className={open ? 'iknow-scroll' : 'iknow-sr-only'}
      >
        <table>
          <caption>
            {title}
            {labels.length > 200 ? ' 200개 표본' : ''}
          </caption>
          <thead>
            <tr>
              <th scope="col">구분</th>
              {series.map((s) => (
                <th key={s.label} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buildChartTable(labels, series).map((row, i) => (
              <tr key={i}>
                <th scope="row">{row.label}</th>
                {row.values.map((v, n) => (
                  <td key={n} className="iknow-numeric">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, set] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => set(entry.contentRect.width));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { width, ref };
}
function activePoint(key: string, current: number, length: number) {
  const positions: Record<string, number> = {
    Home: 0,
    End: length - 1,
    ArrowLeft: current - 1,
    ArrowRight: current + 1,
    PageUp: current - 10,
    PageDown: current + 10
  };
  if (!Object.hasOwn(positions, key)) return null;
  return Math.max(0, Math.min(length - 1, positions[key]));
}
type Draw = (width: number, visible: number[], active: number) => ReactNode;
export function ChartContainer(props: ChartProps & { draw: Draw }) {
  const { width, ref } = useWidth();
  const id = useId();
  const [hidden, hide] = useState<number[]>([]);
  const [index, set] = useState(0);
  const { title, labels, series, state } = props;
  const visible = series.map((_, i) => i).filter((i) => !hidden.includes(i));
  const active = Math.min(index, labels.length - 1);
  const ready = (!state || state === 'ready') && labels.length > 0;
  return (
    <figure className="iknow-figure" aria-labelledby={id}>
      <figcaption id={id}>{title}</figcaption>
      <div
        className="iknow-plot"
        ref={ref}
        role="group"
        aria-roledescription="차트"
        aria-label={title}
        tabIndex={ready ? 0 : -1}
        onKeyDown={(e) => {
          const next = activePoint(e.key, active, labels.length);
          if (next !== null) {
            e.preventDefault();
            set(next);
          }
        }}
      >
        {ready ? width > 0 && props.draw(width, visible, active) : <Placeholder {...props} />}
      </div>
      {ready && (
        <>
          <p aria-live="polite">
            {labels[active]} {visible.map((i) => series[i].label + ' ' + series[i].values[active]).join(' · ')}
          </p>
          {series.map((s, i) => (
            <Button
              key={s.label}
              aria-pressed={!hidden.includes(i)}
              onClick={() => hide(hidden.includes(i) ? hidden.filter((v) => v !== i) : [...hidden, i])}
            >
              {s.label}
            </Button>
          ))}
          <Table {...props} />
        </>
      )}
    </figure>
  );
}
function Placeholder({ state, onRetry }: ChartProps) {
  if (state === 'loading') return <Skeleton />;
  if (state === 'error') return <ErrorState retry={onRetry}>차트를 불러오지 못했습니다.</ErrorState>;
  return <EmptyState title="데이터 없음" description="조회 기간을 변경해 주세요." />;
}
