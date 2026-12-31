import { PieChart as Circle, Pie } from 'recharts';
import { type ChartProps, ChartContainer, type Point } from './container.js';
export function toDonutData(points: Point[]) {
  const sorted = points.filter((p) => Number.isFinite(p.value) && p.value > 0).sort((a, b) => b.value - a.value);
  const rows =
    sorted.length <= 5
      ? sorted
      : [...sorted.slice(0, 4), { label: '기타', value: sorted.slice(4).reduce((sum, v) => sum + v.value, 0) }];
  const total = rows.reduce((sum, p) => sum + p.value, 0);
  const raw = rows.map((p) => (p.value / total) * 1000);
  const ticks = raw.map(Math.floor);
  const order = raw.map((v, i) => ({ i, r: v - ticks[i] })).sort((a, b) => b.r - a.r);
  for (const { i } of order.slice(0, 1000 - ticks.reduce((a, b) => a + b, 0))) ticks[i]++;
  return rows.map((p, i) => ({
    ...p,
    percent: ticks[i] / 10,
    fill: 'var(--iknow-chart-' + (sorted.length > 5 && i === 4 ? 'other' : i + 1) + ')'
  }));
}
type Props = Pick<ChartProps, 'title' | 'state' | 'onRetry'> & { data: Point[] };
function Round({ data, hole, ...props }: Props & { hole: boolean }) {
  const points = toDonutData(data);
  return (
    <ChartContainer
      {...props}
      labels={points.map((p) => p.label)}
      series={[{ label: '비율 (%)', values: points.map((p) => p.percent) }]}
      draw={(width, visible) => (
        <Circle width={width} height={220} accessibilityLayer={false}>
          <Pie
            data={visible.length ? points : []}
            dataKey="value"
            nameKey="label"
            innerRadius={hole ? '55%' : 0}
            label={width > 480}
            isAnimationActive={false}
          />
        </Circle>
      )}
    />
  );
}
export function DonutChart(props: Props) {
  return <Round {...props} hole />;
}
export function PieChart(props: Props) {
  return <Round {...props} hole={false} />;
}
