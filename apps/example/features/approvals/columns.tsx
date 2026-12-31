import type { Column } from '@inho-team/iknow-ui/table';
import type { Row } from './contract';
import { statusNames } from './client';
const root = '/examples/approvals';
export function columns(q: URLSearchParams): Column<Row>[] {
  return [
    { id: 'title', label: '요청', cell: (r) => <a href={root + '/' + r.id + '?' + q.toString()}>{r.title}</a> },
    { id: 'status', label: '상태', cell: (r) => statusNames[r.status] },
    {
      id: 'amount',
      label: '금액',
      numeric: true,
      sortable: true,
      cell: (r) => r.amountMinor.toLocaleString('ko-KR') + ' ' + r.currency
    },
    { id: 'createdAt', label: '등록일', sortable: true, cell: (r) => new Date(r.createdAt).toISOString().slice(0, 10) }
  ];
}
