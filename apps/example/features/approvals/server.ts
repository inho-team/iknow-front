import { parseDateRange, resolveDateRangeBounds } from '@inho-team/iknow-ui/range';
import 'server-only';

import { readApiOrigin } from '../../shared/api-origin';
import { page, detail, job, audit, members } from './contract';
import { z } from 'zod';
import { cookies } from 'next/headers';
const uuid = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const valid = new RegExp(
  '^(?:approval-members|approval-requests(?:/' +
    uuid +
    '(?:/(?:audit|transitions))?)?|settlement-reports(?:/' +
    uuid +
    '(?:/result)?)?|audit-events)$'
);
const fields = ['cursor', 'limit', 'sort', 'status', 'category', 'createdBy', 'from', 'to', 'minAmount', 'maxAmount'];
const problem = z.object({
  code: z.string().regex(/^[A-Z_]+$/),
  errors: z
    .array(z.object({ field: z.string().regex(/^[A-Za-z]+$/), code: z.string().regex(/^[A-Z_]+$/) }))
    .max(20)
    .optional(),
  allowedTransitions: z.array(z.string().regex(/^[A-Z]+$/)).optional()
});
function problemResponse(code: string, status: number) {
  return Response.json(
    { code },
    {
      status,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/problem+json', 'X-Problem-Code': code }
    }
  );
}
const empty = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
export function enabled() {
  return (
    process.env.IKNOW_BUILD_APPROVALS === '1' &&
    process.env.EXAMPLE_APPROVALS === '1' &&
    !!process.env.WORKFLOW_WEB_ORIGIN
  );
}
function origin() {
  const config = readApiOrigin();
  if (!config.ok || config.defaultedOrigin || config.ignoredComponents) return;
  const url = config.origin;
  if (url.username || url.password) return;
  if (url.protocol === 'https:' || ['localhost', '[::1]', '127.0.0.1'].includes(url.hostname)) return url;
  return undefined;
}
async function bounded(message: Request | Response, max: number) {
  if (!message.body) return;
  const reader = message.body.getReader();
  const buffer = new Uint8Array(max);
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (size + chunk.value.length > max) {
      await reader.cancel();
      return;
    }
    buffer.set(chunk.value, size);
    size += chunk.value.length;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))) as unknown;
}
async function access(org: string) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(org)) return empty(400);
  const token = (await cookies()).get('__Host-iknow')?.value;
  if (!token || !/^[A-Za-z0-9._~-]{32,256}$/.test(token)) return empty(401);
  return new Headers({
    Authorization: 'Bearer ' + token,
    'X-Organization-Id': org,
    'X-Request-Id': crypto.randomUUID()
  });
}
async function write(request: Request, headers: Headers) {
  if (request.headers.get('origin') !== process.env.WORKFLOW_WEB_ORIGIN) return empty(403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return empty(415);
  for (const name of ['If-Match', 'Idempotency-Key']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('Content-Type', 'application/json');
  try {
    const value = await bounded(request, 16384);
    return value === undefined ? empty(413) : JSON.stringify(value);
  } catch {
    return empty(400);
  }
}
function schema(path: string, method: string) {
  if (method === 'POST' && !path.endsWith('/transitions')) return job;
  if (path === 'approval-members') return members;
  if (path === 'approval-requests') return page;
  if (path.endsWith('/audit') || path === 'audit-events') return audit;
  return path.startsWith('settlement-reports') ? job : detail;
}
async function respond(up: Response, path: string, method: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  for (const name of ['ETag', 'Retry-After', 'X-Request-Id']) {
    const value = up.headers.get(name);
    if (value) headers.set(name, value);
  }
  const status = up.status;
  if (up.ok && path.endsWith('/result')) {
    if (up.headers.get('content-type')?.split(';')[0] !== 'text/csv') return empty(502);
    headers.set('Content-Type', 'text/csv; charset=utf-8');
    headers.set('Content-Disposition', 'attachment; filename="settlement.csv"');
    return new Response(up.body, { headers, status });
  }
  const parsed = (up.ok ? schema(path, method) : problem).safeParse(await bounded(up, up.ok ? 2097152 : 8192));
  if (!parsed.success) return up.ok ? problemResponse('BFF_JSON', 502) : empty(status);
  if (!up.ok) headers.set('Content-Type', 'application/problem+json');
  return Response.json(parsed.data, { headers, status });
}
function readable(path: string, method: string) {
  return path !== 'approval-members' || method === 'GET';
}
export async function proxy(path: string, params: URLSearchParams, request?: Request) {
  if (!enabled() || !valid.test(path)) return empty(404);
  const method = request?.method ?? 'GET';
  if (!readable(path, method)) return empty(405);
  const root = origin();
  if (!root) return empty(503);
  const url = target(root, path, params);
  const headers = await access(params.get('org') ?? '');
  if (headers instanceof Response) return headers;
  const body = request && method !== 'GET' ? await write(request, headers) : undefined;
  if (body instanceof Response) return body;
  return forward({ path, url, headers, method, body, request });
}
function target(root: URL, path: string, params: URLSearchParams) {
  const url = new URL('/api/v1/' + path, root);
  for (const key of fields) {
    const value = params.get(key);
    if (value) url.searchParams.set(key, value);
  }
  if (params.has('range')) {
    const period = resolveDateRangeBounds(parseDateRange(params, 'all'), new Date(), 'UTC');
    for (const key of ['from', 'to'] as const) {
      url.searchParams.delete(key);
      const value = period[key];
      if (value) url.searchParams.set(key, value.slice(0, 10));
    }
  }
  return url;
}
async function forward({
  path,
  url,
  headers,
  method,
  body,
  request
}: {
  path: string;
  url: URL;
  headers: Headers;
  method: string;
  body?: string;
  request?: Request;
}) {
  const timeout = AbortSignal.timeout(path.endsWith('/result') ? 60000 : 10000);
  const signal = request ? AbortSignal.any([timeout, request.signal]) : timeout;
  try {
    const response = await fetch(url, { headers, method, body, cache: 'no-store', redirect: 'error', signal });
    try {
      return await respond(response, path, method);
    } catch (error) {
      if (error instanceof SyntaxError) return problemResponse('BFF_JSON', 502);
      throw error;
    }
  } catch {
    return timeout.aborted ? problemResponse('BFF_TIMEOUT', 504) : problemResponse('BFF_NETWORK', 502);
  }
}
