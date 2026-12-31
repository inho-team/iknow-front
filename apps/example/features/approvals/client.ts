import type { Row } from './contract';
export function api(org: string, path: string, method = 'GET', body?: unknown, tag?: string) {
  const url = new URL('/api/v1/approvals/' + path, location.origin);
  url.searchParams.set('org', org);
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (tag) headers.set(method === 'POST' && !path.endsWith('transitions') ? 'Idempotency-Key' : 'If-Match', tag);
  return fetch(url, {
    headers,
    method,
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000)
  });
}
export function reason(response: Response) {
  const code = response.headers.get('X-Problem-Code');
  if (code === 'BFF_JSON') return '잘못된 응답 형식입니다.';
  if (code === 'BFF_NETWORK') return offline;
  if (response.status === 429) return (response.headers.get('retry-after') ?? '잠시') + '초 후 다시 시도해 주세요.';
  return (
    (
      {
        401: '로그인이 필요합니다.',
        403: '권한이 없습니다.',
        404: '요청을 찾을 수 없습니다.',
        409: '현재 상태에서는 처리할 수 없습니다.',
        412: '버전이 변경되었습니다.',
        504: '응답 시간이 초과되었습니다. 다시 시도해 주세요.'
      } as Record<number, string>
    )[response.status] ?? '요청을 완료하지 못했습니다. 다시 시도해 주세요.'
  );
}
export const offline = '네트워크 연결을 확인하고 다시 시도해 주세요.';
export const statusNames: Record<Row['status'], string> = {
  DRAFT: '초안',
  SUBMITTED: '승인 대기',
  APPROVED: '승인 완료',
  REJECTED: '반려',
  CANCELLED: '취소',
  PAID: '지급 완료'
};
export function details(row: Pick<Row, 'title' | 'amountMinor' | 'currency' | 'category' | 'evidence'>) {
  return (
    row.title +
    ' · ' +
    row.amountMinor.toLocaleString('ko-KR') +
    ' ' +
    row.currency +
    ' · ' +
    row.category +
    ' · ' +
    row.evidence
  );
}
