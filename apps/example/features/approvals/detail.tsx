import { useSyncExternalStore, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ErrorState } from '@inho-team/iknow-ui';
import { ConfirmDialog } from '@inho-team/iknow-ui/dialog';
import { Timeline } from './records';
import { api, details, offline, reason, statusNames } from './client';
import { Editor, type Conflict } from './editor';
import { item, type Draft, type Row } from './contract';
const path = (row: Row) => 'approval-requests/' + row.id;
function useDraft(row: Row, org: string) {
  const [busy, set] = useState(false);
  const [error, fail] = useState('');
  const [conflict, compare] = useState<Conflict>();
  async function save(data: Draft, tag: string) {
    set(true);
    fail('');
    try {
      const response = await api(org, path(row), 'PATCH', data, tag);
      if (response.ok) {
        location.reload();
        return;
      }
      if (response.status === 412) {
        const latest = await api(org, path(row));
        if (!latest.ok) {
          fail(reason(latest));
          return;
        }
        compare({ mine: data, latest: item.parse(await latest.json()), tag: latest.headers.get('etag') ?? '' });
      }
      fail(reason(response));
    } catch {
      fail(offline);
    } finally {
      set(false);
    }
  }
  return { busy, save, error, conflict, reload: () => location.reload() };
}
function actions(row: Row): Row['status'][] {
  if (row.role === 'REQUESTER' && row.status === 'DRAFT') return ['SUBMITTED', 'CANCELLED'];
  if (row.role === 'APPROVER' && row.status === 'SUBMITTED') return ['APPROVED', 'REJECTED'];
  if (row.role === 'ADMIN' && row.status === 'APPROVED') return ['PAID'];
  return [];
}
const verbs = { ...statusNames, SUBMITTED: '제출', APPROVED: '승인', PAID: '지급' };
type Props = { row: Row; org: string; etag: string };
function useDetail({ row, org, etag }: Props) {
  const draft = useDraft(row, org);
  const [status, set] = useState(row.status);
  const [target, choose] = useState<Row['status']>();
  const [comment, write] = useState('');
  const [error, fail] = useState('');
  const router = useRouter();
  async function transition(to: Row['status']) {
    set(to);
    fail('');
    try {
      const res = await api(org, path(row) + '/transitions', 'POST', { to, comment }, etag);
      if (res.ok) {
        location.reload();
        return;
      }
      set(row.status);
      const extra = res.status === 409 ? ((await res.json()) as { allowedTransitions?: string[] }) : undefined;
      fail(reason(res) + ' ' + (extra?.allowedTransitions ?? []).join(', '));
      if (res.status === 409 || res.status === 412) router.refresh();
    } catch {
      set(row.status);
      fail(offline);
    }
  }
  return { draft, status, target, choose, comment, write, error, transition };
}
// A server-rendered form must not accept input until React owns its value.
const subscribe = () => () => undefined;
export function Detail(props: Props) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const { row, org, etag } = props;
  const { draft, status, target, choose, comment, write, error, transition } = useDetail(props);
  return (
    <section className="iknow-stack">
      <h2>{row.title}</h2>
      <p>{details(row)}</p>
      <p role="status">{statusNames[status]}</p>
      {row.role === 'REQUESTER' && row.status === 'DRAFT' && <Editor row={row} tag={etag} {...draft} />}
      {row.role === 'APPROVER' && row.status === 'SUBMITTED' && (
        <label>
          의견 (필수)
          <textarea
            disabled={!ready}
            className="iknow-ui-input"
            required
            maxLength={1000}
            value={comment}
            onChange={(e) => write(e.target.value)}
          />
        </label>
      )}
      {actions(row).map((to) => (
        <Button
          key={to}
          disabled={!ready || status !== row.status || (row.role === 'APPROVER' && !comment.trim())}
          onClick={() => choose(to)}
        >
          {verbs[to]}
        </Button>
      ))}
      <ConfirmDialog
        target={row.title}
        action={target ? verbs[target] : ''}
        open={!!target}
        onClose={() => choose(undefined)}
        onConfirm={() => {
          if (target) void transition(target);
        }}
      />
      {error && <ErrorState retry={() => location.reload()}>{error}</ErrorState>}
      {(row.role === 'ADMIN' || row.role === 'AUDITOR') && <Timeline row={row} org={org} />}
    </section>
  );
}
