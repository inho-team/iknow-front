import { useEffect, useState } from 'react';
import { Button, ErrorState } from '@inho-team/iknow-ui';
import { ActivityPanel } from '@inho-team/iknow-ui/admin-shell';
import { DataTable } from '@inho-team/iknow-ui/table';
import { api, reason, offline } from './client';
import { audit, members, type Row } from './contract';

type Batch<T> = { items: T[]; nextCursor: string | null };
function useRecords<T>(org: string, path: string, schema: { parse: (input: unknown) => Batch<T> }) {
  const [cursor, advance] = useState('');
  const [data, set] = useState<Batch<T>>({ items: [], nextCursor: null });
  const [error, fail] = useState('');
  const [loading, wait] = useState(true);
  useEffect(() => {
    let active = true;
    async function read() {
      const response = await api(org, path + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
      if (!response.ok) {
        if (active) fail(reason(response));
        return;
      }
      const next = schema.parse(await response.json());
      if (active) set((prev) => (cursor ? { ...next, items: [...prev.items, ...next.items] } : next));
    }
    void read()
      .catch(() => {
        if (active) fail(offline);
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [org, path, schema, cursor]);
  function more() {
    if (data.nextCursor && !loading) {
      wait(true);
      advance(data.nextCursor);
    }
  }
  return { ...data, loading, error, more };
}
export function Members({ org }: { org: string }) {
  const records = useRecords(org, 'approval-members', members);
  return (
    <section>
      <h2>구성원 관리</h2>
      <DataTable
        caption="조직 구성원"
        rowKey={(r) => r.actor}
        rows={records.items}
        loading={records.loading}
        error={records.error}
        onRetry={() => location.reload()}
        columns={[
          { id: 'actor', label: '계정 ID', cell: (r) => r.actor },
          { id: 'role', label: '역할', cell: (r) => r.role }
        ]}
      />
      {records.nextCursor && (
        <Button disabled={records.loading} onClick={records.more}>
          구성원 더 보기
        </Button>
      )}
    </section>
  );
}
export function Timeline({ row, org }: { row?: Row; org: string }) {
  const { items, loading, error, more, nextCursor } = useRecords(
    org,
    row ? 'approval-requests/' + row.id + '/audit' : 'audit-events',
    audit
  );
  return (
    <ActivityPanel
      title="감사 기록"
      onRetry={() => location.reload()}
      state={items.length ? 'ready' : error ? 'error' : loading ? 'loading' : 'empty'}
    >
      <ol>
        {items.map((e, i) => (
          <li key={i}>{[e.actor, e.action, e.comment].filter(Boolean).join(' · ')}</li>
        ))}
      </ol>
      {error && <ErrorState retry={() => location.reload()}>{error}</ErrorState>}
      {nextCursor && (
        <Button disabled={loading} onClick={more}>
          이력 더 보기
        </Button>
      )}
    </ActivityPanel>
  );
}
