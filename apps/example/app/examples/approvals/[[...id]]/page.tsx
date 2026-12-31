import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { enabled, proxy } from '../../../../features/approvals/server';
import { page, item } from '../../../../features/approvals/contract';
import { Skeleton } from '@inho-team/iknow-ui/skeleton';
import '@inho-team/iknow-ui/components.css';
export const metadata = { title: '구매 승인 | iKnow' };
type Props = { params: Promise<{ id?: string[] }>; searchParams: Promise<Record<string, string | undefined>> };
export default async function Approvals({ params, searchParams }: Props) {
  if (!enabled()) notFound();
  const { id = [] } = await params;
  if (id.length > 1) notFound();
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === 'string') q.set(key, value);
  if (!q.has('org'))
    return (
      <main>
        <h1>구매 승인</h1>
        <form>
          <label>
            조직 ID
            <input required name="org" />
          </label>
          <button>열기</button>
        </form>
      </main>
    );
  return (
    <Suspense fallback={<Skeleton />}>
      <Initial id={id[0]} query={q} />
    </Suspense>
  );
}
async function Initial({ id, query }: { id?: string; query: URLSearchParams }) {
  const upstream = await proxy('approval-requests' + (id ? '/' + id : ''), query);
  if (process.env.IKNOW_BUILD_APPROVALS !== '1') notFound();
  const { Workspace } = await import('@approval-view');
  if (!upstream.ok)
    return (
      <main>
        <h1>구매 승인</h1>
        <p role="alert">
          {upstream.status === 403
            ? '권한이 없습니다.'
            : upstream.status === 404
              ? '요청을 찾을 수 없습니다.'
              : upstream.status === 401
                ? '로그인이 필요합니다.'
                : '조회를 완료하지 못했습니다.'}
        </p>
        <Link href="/account">계정</Link>
        <a href={'/examples/approvals' + (id ? '/' + encodeURIComponent(id) : '') + '?' + query.toString()}>
          다시 시도
        </a>
      </main>
    );
  const data = (await upstream.json()) as unknown;
  const row = id ? item.required({ role: true }).parse(data) : undefined;
  const initial = row ? { role: row.role, items: [row], nextCursor: null } : page.parse(data);
  return (
    <Workspace
      key={query.toString() + id}
      query={query.toString()}
      initial={initial}
      detail={row}
      etag={upstream.headers.get('etag') ?? ''}
    />
  );
}
