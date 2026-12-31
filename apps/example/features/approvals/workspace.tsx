'use client';
import dynamic from 'next/dynamic';
import { Review } from './review';
import { columns } from './columns';
import { useRef, useState, useEffect } from 'react';
import { AppShell } from '@inho-team/iknow-ui/app-shell';
import { AdminShell, AdminToolbar, PermissionMatrix } from '@inho-team/iknow-ui/admin-shell';
import { DataTable } from '@inho-team/iknow-ui/table';
import { DateRangePreset, parseDateRange } from '@inho-team/iknow-ui/dashboard';
import { api, statusNames, offline, reason } from './client';
import { page, job, type Row, type Draft, type ResultPage } from './contract';
import { Timeline, Members } from './records';
import { Detail } from './detail';
import { Editor } from './editor';
import { Report } from './report';
const Charts = dynamic(() => import('./summary'), {
  ssr: false,
  loading: () => <div style={{ minHeight: 650 }}>집계 중…</div>
});
const root = '/examples/approvals';
type Props = { initial: ResultPage; query: string; detail?: Row; etag: string };
function Create({ org }: { org: string }) {
  const [busy, set] = useState(false);
  const [error, fail] = useState('');
  async function save(data: Draft, key: string) {
    set(true);
    fail('');
    try {
      const res = await api(org, 'approval-requests', 'POST', data, key);
      if (res.ok) location.assign(root + '/' + job.parse(await res.json()).id + '?org=' + org);
      else fail(reason(res));
    } catch {
      fail(offline);
    } finally {
      set(false);
    }
  }
  return <Editor tag="" save={save} busy={busy} error={error} reload={() => location.reload()} />;
}
function Filters({ q }: { q: URLSearchParams }) {
  const hidden = new URLSearchParams(q);
  hidden.delete('cursor');
  return (
    <>
      <DateRangePreset value={parseDateRange(q, 'all')} hiddenParams={Object.fromEntries(hidden)} />
      <form>
        {[...hidden]
          .filter(([k]) => !['category', 'status', 'createdBy', 'minAmount', 'maxAmount'].includes(k))
          .map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
        <label>
          상태
          <select name="status" defaultValue={q.get('status') ?? ''}>
            <option value="">전체</option>
            {Object.entries(statusNames).map(([key, v]) => (
              <option key={key} value={key}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {Object.entries({ category: '분류', createdBy: '요청자', minAmount: '최소 금액', maxAmount: '최대 금액' }).map(
          ([k, v]) => (
            <label key={k}>
              {v}
              <input name={k} defaultValue={q.get(k) ?? ''} type={k.endsWith('Amount') ? 'number' : 'text'} />
            </label>
          )
        )}
        <button>필터 적용</button>
      </form>
    </>
  );
}
function useList({ initial, query }: Props) {
  const q = new URLSearchParams(query);
  const org = q.get('org') ?? '';
  const sort = q.get('sort') ?? '-createdAt';
  const first = q.get('cursor') ?? '';
  const [current, activate] = useState(first);
  const cache = useRef(new Map([[first, initial]]));
  const [data, set] = useState(initial);
  if (current) q.set('cursor', current);
  else q.delete('cursor');
  useEffect(() => {
    const sync = () => {
      const key = new URL(location.href).searchParams.get('cursor') ?? '';
      const entry = cache.current.get(key);
      if (!entry) {
        location.reload();
        return;
      }
      activate(key);
      set(entry);
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [initial, query]);
  const [error, fail] = useState('');
  const [busy, load] = useState(false);
  async function more(cursor: string) {
    q.set('cursor', cursor);
    load(true);
    fail('');
    try {
      const res = await api(org, 'approval-requests?' + q.toString());
      if (!res.ok) {
        fail(reason(res));
        return;
      }
      const next = page.parse(await res.json());
      if (next.role !== initial.role) {
        location.reload();
        return;
      }
      const combined = {
        ...next,
        items: Array.from(new Map([...data.items, ...next.items].map((r) => [r.id, r])).values())
      };
      cache.current.set(cursor, combined);
      activate(cursor);
      set(combined);
      history.pushState(null, '', '?' + q.toString());
    } catch {
      fail(offline);
    } finally {
      load(false);
    }
  }
  return { q, org, sort, data, error, busy, more };
}
function List(props: Props) {
  const { initial } = props;
  const { q, org, sort, data, error, busy, more } = useList(props);
  return (
    <div className="iknow-stack">
      <AdminToolbar filters={<Filters q={q} />} actions={initial.role === 'REQUESTER' ? <Create org={org} /> : null} />
      <Review org={org} role={initial.role}>
        {(actions) => (
          <DataTable
            actions={actions}
            rows={data.items}
            caption="구매 요청"
            rowKey={(r) => r.id}
            columns={columns(q)}
            loading={busy}
            error={error}
            onRetry={() => {
              if (data.nextCursor) void more(data.nextCursor);
            }}
            nextCursor={data.nextCursor ?? undefined}
            onMore={(cursor) => {
              void more(cursor);
            }}
            sort={{ column: sort.replace('-', ''), direction: sort.startsWith('-') ? 'descending' : 'ascending' }}
            onSort={({ column, direction }) => {
              q.delete('cursor');
              q.set('sort', (direction === 'ascending' ? '' : '-') + column);
              location.assign('?' + q.toString());
            }}
          />
        )}
      </Review>
      <Charts data={data} />
      {['ADMIN', 'AUDITOR'].includes(initial.role) && (
        <>
          <Report org={org} />
          <Timeline org={org} />
        </>
      )}
      {initial.role === 'ADMIN' && (
        <>
          <Members org={org} />
          <PermissionMatrix
            roles={{ REQUESTER: ['작성'], APPROVER: ['승인'], ADMIN: ['지급', '정산'], AUDITOR: ['정산'] }}
            permissions={['작성', '승인', '지급', '정산']}
          />
        </>
      )}
    </div>
  );
}
export function Workspace(props: Props) {
  const { initial, query, detail, etag } = props;
  const q = new URLSearchParams(query);
  const org = q.get('org') ?? '';
  const nav = [{ key: 'list', label: '요청 목록', href: root + '?' + query }];
  const content = (
    <>
      <h1>구매 승인</h1>
      {detail ? <Detail row={detail} org={org} etag={etag} /> : <List {...props} />}
    </>
  );
  if (initial.role === 'REQUESTER')
    return (
      <AppShell brand="iKnow" contentWidth="wide" activeKey="list" nav={nav}>
        {content}
      </AppShell>
    );
  return (
    <AdminShell
      brand="iKnow"
      groups={[
        {
          label: initial.role,
          items: [...nav, { key: 'csv', href: root + '?' + query + '#report', label: '정산', permission: 'csv' }]
        }
      ]}
      permissions={initial.role === 'APPROVER' ? [] : ['csv']}
      activeKey="list"
    >
      {content}
    </AdminShell>
  );
}
