import { useState, useEffect, type ReactNode } from 'react';
import { BulkActionBar, MasterDetail } from '@inho-team/iknow-ui/admin-shell';
import { ErrorState } from '@inho-team/iknow-ui';
import { Detail } from './detail';
import { api, offline, reason } from './client';
import { item, type Row } from './contract';
function Preview({ id, org }: { id: string; org: string }) {
  const [state, set] = useState<
    { kind: 'ready'; row: Row; tag: string } | { kind: 'loading' } | { kind: 'error'; message: string }
  >({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    async function load() {
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error();
      const res = await api(org, 'approval-requests/' + id);
      const row = res.ok ? item.parse(await res.json()) : null;
      if (active)
        set(row ? { kind: 'ready', row, tag: res.headers.get('etag') ?? '' } : { kind: 'error', message: reason(res) });
    }
    void load().catch(() => {
      if (active) set({ kind: 'error', message: offline });
    });
    return () => {
      active = false;
    };
  }, [org, id]);
  if (state.kind === 'loading') return <p role="status">조회 중…</p>;
  if (state.kind === 'error') return <ErrorState retry={() => location.reload()}>{state.message}</ErrorState>;
  return <Detail row={state.row} org={org} etag={state.tag} />;
}
function select(id: string) {
  const url = new URL(location.href);
  url.searchParams.set('selected', id);
  history.pushState(null, '', url);
  dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}
function useBulk(org: string) {
  const [selected, choose] = useState<Row[]>([]);
  const [comment, write] = useState('');
  const [busy, wait] = useState(false);
  const [failures, fail] = useState<string[]>([]);
  async function run(to: string) {
    wait(true);
    const errors: string[] = [];
    for (const r of selected) {
      try {
        const res = await api(
          org,
          'approval-requests/' + r.id + '/transitions',
          'POST',
          { to, comment },
          '"' + r.version + '"'
        );
        if (!res.ok) errors.push(r.title + ' (' + res.status + ') ' + reason(res));
      } catch {
        errors.push(r.title + ' ' + offline);
      }
    }
    wait(false);
    choose([]);
    fail(errors);
    if (!errors.length) location.reload();
  }
  return { selected, choose, comment, write, busy, failures, run };
}
type Props = { org: string; role: Row['role']; children: (actions?: (row: Row) => ReactNode) => ReactNode };
export function Review({ org, role, children }: Props) {
  const { selected, choose, comment, write, busy, failures, run } = useBulk(org);
  if (role === 'REQUESTER') return children();
  function action(r: Row) {
    const checked = selected.some((i) => i.id === r.id);
    return (
      <>
        <button onClick={() => select(r.id)}>{r.title} 미리보기</button>
        {role === 'APPROVER' && r.status === 'SUBMITTED' && (
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={checked}
              onChange={() => choose(checked ? selected.filter((i) => i.id !== r.id) : [...selected, r])}
            />
            {r.title} 선택
          </label>
        )}
      </>
    );
  }
  return (
    <>
      {role === 'APPROVER' && (
        <>
          <label>
            일괄 처리 의견
            <input value={comment} maxLength={1000} disabled={busy} onChange={(e) => write(e.target.value)} />
          </label>
          {(['APPROVED', 'REJECTED'] as const).map((to) => (
            <BulkActionBar
              key={to}
              action={to === 'APPROVED' ? '일괄 승인' : '일괄 반려'}
              count={busy || !comment.trim() ? 0 : selected.length}
              onConfirm={() => {
                void run(to);
              }}
            />
          ))}
          {failures.length > 0 && <ErrorState retry={() => location.reload()}>{failures.join(', ')}</ErrorState>}
        </>
      )}
      <MasterDetail
        title="요청 미리보기"
        list={children(action)}
        detail={(id) => <Preview key={id} id={id} org={org} />}
      />
    </>
  );
}
