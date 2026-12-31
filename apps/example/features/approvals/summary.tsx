import { KpiGrid, StatCard } from '@inho-team/iknow-ui/dashboard';
import { Sparkline, BarChart, AreaChart, LineChart, DonutChart } from '@inho-team/iknow-ui/charts';
import { statusNames } from './client';
import type { ResultPage, Row } from './contract';
function day(r: Row) {
  return new Date(r.createdAt).toISOString().slice(0, 10);
}
function Amounts({ data, currency }: { data: ResultPage; currency: string }) {
  const rows = data.items.filter((r) => r.currency === currency);
  const labels = [...new Set(rows.map(day))].sort();
  function values(status: Row['status']) {
    return labels.map((d) =>
      rows.filter((r) => r.status === status && day(r) === d).reduce((n, r) => n + r.amountMinor, 0)
    );
  }
  const title = '등록일별 금액 (' + currency + ', 최소 단위)';
  if (data.role === 'REQUESTER')
    return (
      <AreaChart
        title={title}
        labels={labels}
        series={['SUBMITTED', 'APPROVED'].map((s) => ({
          label: statusNames[s as Row['status']],
          values: values(s as Row['status'])
        }))}
      />
    );
  const paid = rows.filter((r) => r.status === 'PAID');
  return (
    <>
      <LineChart title={title} labels={labels} series={[{ label: '지급', values: values('PAID') }]} />
      <DonutChart
        title={'분류별 지급 비율 · ' + currency}
        data={[...new Set(paid.map((r) => r.category))].map((label) => ({
          label,
          value: paid.filter((r) => r.category === label).reduce((n, r) => n + r.amountMinor, 0)
        }))}
      />
    </>
  );
}
function week(r: Row) {
  const date = new Date(r.createdAt);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
export default function Summary({ data }: { data: ResultPage }) {
  const labels = [...new Set(data.items.map(week))].sort();
  return (
    <>
      <Metrics data={data} />
      {data.role === 'REQUESTER' && (
        <DonutChart
          title="상태 분포"
          data={Object.entries(statusNames).map(([s, label]) => ({
            label,
            value: data.items.filter((r) => r.status === s).length
          }))}
        />
      )}
      {['ADMIN', 'APPROVER'].includes(data.role) && (
        <BarChart
          stacked
          title="등록 주별 처리 건수"
          labels={labels}
          series={(['APPROVED', 'REJECTED'] as const).map((s) => ({
            label: statusNames[s],
            values: labels.map((d) => data.items.filter((r) => r.status === s && week(r) === d).length)
          }))}
        />
      )}
      {data.role !== 'APPROVER' &&
        [...new Set(data.items.map((r) => r.currency))].map((currency) => (
          <Amounts key={currency} currency={currency} data={data} />
        ))}
    </>
  );
}

function Metrics({ data }: { data: ResultPage }) {
  const latest = data.items.map(day).sort().at(-1);
  const dates = latest
    ? Array.from({ length: 7 }, (_, i) => new Date(Date.parse(latest) - (6 - i) * 86400000).toISOString().slice(0, 10))
    : [];
  const statuses: Row['status'][] =
    data.role === 'REQUESTER'
      ? ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']
      : ['SUBMITTED', 'APPROVED', 'REJECTED', 'PAID'];
  return (
    <section>
      <h2>현재 목록 요약</h2>
      <KpiGrid>
        {statuses.map((status) => {
          const rows = data.items.filter((r) => r.status === status);
          const values = dates.map((date) => rows.filter((row) => day(row) === date).length);
          return (
            <StatCard
              key={status}
              label={statusNames[status]}
              value={rows.length}
              unit="건"
              hint={latest ? '등록일 기준 ' + latest + '까지 7일' : undefined}
              sparkline={
                latest ? (
                  <>
                    <Sparkline values={values} />
                    <span className="iknow-sr-only">
                      {dates.map((date, i) => date + ' ' + values[i] + '건').join(', ')}
                    </span>
                  </>
                ) : undefined
              }
            />
          );
        })}
      </KpiGrid>
    </section>
  );
}
