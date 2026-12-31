import {
  Line,
  LineChart as Lines,
  Area,
  AreaChart as Areas,
  Bar,
  BarChart as Bars,
  XAxis,
  YAxis,
  ReferenceLine
} from 'recharts';
import { type ChartProps, ChartContainer } from './container.js';
type Props = ChartProps & { stacked?: boolean; orientation?: 'columns' | 'rows' };
type Mark = { dataKey: string; isAnimationActive: false; stroke: string; fill: string; style: { stroke: string } };
function Plot({
  Chart,
  mark,
  ...props
}: Props & {
  Chart: typeof Lines | typeof Areas | typeof Bars;
  mark: (i: number, props: Mark) => import('react').ReactNode;
}) {
  const rows = props.orientation === 'rows';
  const data = props.labels.map((label, n) => ({
    label,
    ...Object.fromEntries(props.series.map((s, i) => ['v' + i, s.values[n]]))
  }));
  return (
    <ChartContainer
      {...props}
      draw={(width, visible, index) => (
        <Chart
          width={width}
          height={225}
          layout={rows ? 'vertical' : 'horizontal'}
          data={data}
          accessibilityLayer={false}
        >
          <XAxis
            dataKey={rows ? undefined : 'label'}
            type={rows ? 'number' : 'category'}
            interval={Math.floor((data.length * 72) / width)}
            stroke="var(--iknow-muted)"
          />
          <YAxis dataKey={rows ? 'label' : undefined} type={rows ? 'category' : 'number'} stroke="var(--iknow-muted)" />
          <ReferenceLine
            {...(rows ? { y: props.labels[index] } : { x: props.labels[index] })}
            stroke="var(--iknow-focus)"
          />
          {visible.map((i) => {
            const color = 'var(--iknow-chart-' + ((i % 6) + 1) + ')';
            return mark(i, {
              dataKey: 'v' + i,
              isAnimationActive: false,
              stroke: color,
              fill: color,
              style: { stroke: color }
            });
          })}
        </Chart>
      )}
    />
  );
}
export function LineChart(props: ChartProps) {
  return <Plot {...props} Chart={Lines} mark={(i, p) => <Line key={i} {...p} dot={false} />} />;
}
export function AreaChart(props: ChartProps) {
  return <Plot {...props} Chart={Areas} mark={(i, p) => <Area key={i} {...p} />} />;
}
export function BarChart(props: Props) {
  return (
    <Plot
      {...props}
      Chart={Bars}
      mark={(i, p) => <Bar key={i} {...p} stackId={props.stacked ? 'total' : undefined} />}
    />
  );
}
export function Sparkline({ values }: { values: number[] }) {
  return (
    <span aria-hidden="true">
      <Lines data={values.map((value) => ({ value }))} width={96} height={32} accessibilityLayer={false}>
        <Line dataKey="value" dot={false} stroke="var(--iknow-chart-1)" isAnimationActive={false} />
      </Lines>
    </span>
  );
}
