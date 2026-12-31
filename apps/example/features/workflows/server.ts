import 'server-only';
import {
  CredentialsSchema,
  IdSchema,
  JobSchema,
  MemberInputSchema,
  NoteInputSchema,
  NoteSchema,
  OrganizationCreatedSchema,
  OrganizationsSchema,
  ProblemSchema,
  ReportInputSchema,
  ReportSchema,
  SessionResponseSchema,
  TeamInputSchema
} from '@inho-team/iknow-front/contracts';
import { MemberNameSchema, parseJobId, parseNoteId, parseOrganizationId } from '@inho-team/iknow-front/ids';
import { createGuard } from './guard';
import { isIP } from 'node:net';
import type { NextRequest } from 'next/server';
import { readApiOrigin } from '../../shared/api-origin';

const guarded = createGuard();

function empty(status: number) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

const problemLimit = 4096;

async function readProblem(response: Response) {
  const length = response.headers.get('content-length');
  if (!response.body || (length !== null && Number(length) > problemLimit)) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(problemLimit);
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.byteLength > problemLimit) {
        await reader.cancel();
        return null;
      }
      bytes.set(chunk.value, size);
      size += chunk.value.byteLength;
    }
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
    const parsed = ProblemSchema.safeParse(data);
    if (!parsed.success) return null;
    const { type, title, status, code, errors = [] } = parsed.data;
    if (status !== undefined && status !== response.status) return null;
    return { type, title, status: response.status, code, errors: errors.map(({ field, code }) => ({ field, code })) };
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function forward(
  request: NextRequest,
  collection: 'notes' | 'report-jobs' | 'session' | 'accounts' | 'organizations',
  id?: string,
  detail?: { member: string } | 'result'
) {
  const webOrigin = process.env.WORKFLOW_WEB_ORIGIN;
  const parseId =
    collection === 'organizations' ? parseOrganizationId : collection === 'report-jobs' ? parseJobId : parseNoteId;
  if (!webOrigin || (id !== undefined && !parseId(id).ok)) return empty(404);
  const token = request.cookies.get('__Host-iknow')?.value;
  const head = request.method === 'HEAD';
  const read = request.method === 'GET' || head;
  const login = collection === 'session' && request.method === 'POST';
  const anonymous = login || collection === 'accounts';
  if (!anonymous && (!token || !/^[a-zA-Z0-9._~-]{32,256}$/.test(token))) return empty(401);
  const member = typeof detail === 'object' ? detail.member : undefined;
  if (member !== undefined && !MemberNameSchema.safeParse(member).success) return empty(404);
  const config = readApiOrigin();
  if (
    !config.ok ||
    config.defaultedOrigin ||
    config.ignoredComponents ||
    config.origin.username ||
    config.origin.password ||
    (config.origin.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(config.origin.hostname))
  ) {
    return empty(503);
  }
  const requestId = crypto.randomUUID();
  const headers = new Headers({ 'X-Request-Id': requestId });
  // Only enable this behind an ingress that overwrites the configured address header.
  const source = process.env.WORKFLOW_TRUSTED_IP_HEADER;
  if (anonymous && source) {
    const ip = request.headers.get(source);
    if (!ip || ip.includes('%') || !isIP(ip)) return empty(400);
    headers.set('X-Workflow-Client-IP', isIP(ip) === 6 ? new URL('http://[' + ip + ']').hostname.slice(1, -1) : ip);
  }
  if (!anonymous) headers.set('Authorization', 'Bearer ' + token);
  const org = request.headers.get('X-Organization-Id');
  if (org !== null && (collection === 'notes' || collection === 'report-jobs')) {
    if (!parseOrganizationId(org).ok) return empty(400);
    headers.set('X-Organization-Id', org);
  }
  let body: BodyInit | undefined;
  if (!read) {
    if (request.headers.get('origin') !== webOrigin) return empty(403);
  }
  if (!read && request.method !== 'DELETE') {
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return empty(415);
    }
    const name = request.method === 'POST' ? 'Idempotency-Key' : 'If-Match';
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
    headers.set('Content-Type', 'application/json');
    const reader = request.body?.getReader();
    if (!reader) return empty(400);
    const bytes = new Uint8Array(4096);
    let size = 0;
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        if (chunk.value.length + size > bytes.length) {
          await reader.cancel();
          return empty(413);
        }
        bytes.set(chunk.value, size);
        size += chunk.value.length;
      }
      const schema = {
        accounts: CredentialsSchema,
        session: CredentialsSchema,
        notes: NoteInputSchema,
        'report-jobs': ReportInputSchema,
        organizations: member ? MemberInputSchema : TeamInputSchema
      }[collection];
      const parsed = schema.safeParse(
        JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))
      );
      if (!parsed.success) return empty(400);
      body = JSON.stringify(parsed.data);
    } catch {
      return empty(400);
    }
  }
  const suffix = member ? '/members/' + member : detail === 'result' ? '/result' : '';
  const path = '/api/v1/' + collection + (id ? '/' + id : '') + suffix;
  function contractError() {
    console.error('[BFF_CONTRACT] Invalid Spring response', { collection, method: request.method, requestId });
    return empty(502);
  }
  const started = performance.now();
  const trace = crypto.randomUUID().replaceAll('-', '');
  let attempts = 0;
  const result = await guarded(collection, request.method, request.signal, async (signal) => {
    attempts++;
    headers.set('traceparent', '00-' + trace + '-' + crypto.randomUUID().replaceAll('-', '').slice(0, 16) + '-01');
    const response = await fetch(new URL(path, config.origin), {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'error',
      signal
    });
    if (!response.ok) {
      const error = empty(response.status);
      const delay = response.headers.get('Retry-After');
      if ((response.status === 429 || response.status === 503) && delay && /^[1-9][0-9]{0,5}$/.test(delay)) {
        error.headers.set('Retry-After', delay);
      }
      const media = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      if (response.status < 500 && media === 'application/problem+json') {
        if (head) {
          error.headers.set('Content-Type', media);
          return error;
        }
        const problem = await readProblem(response);
        if (problem) {
          error.headers.set('Content-Type', media);
          return Response.json(problem, { status: response.status, headers: error.headers });
        }
      } else await response.body?.cancel();
      return error;
    }
    if (collection === 'session') {
      let value = '';
      let maxAge = 0;
      if (login) {
        const session = SessionResponseSchema.safeParse(await response.json().catch(() => null));
        if (!session.success) return contractError();
        value = session.data.token;
        maxAge = session.data.expiresIn;
      }
      const result = empty(204);
      result.headers.set(
        'Set-Cookie',
        '__Host-iknow=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge
      );
      return result;
    }
    if (collection === 'accounts') return response.status === 201 ? empty(201) : contractError();
    if (member) return response.status === 204 ? empty(204) : contractError();
    const output = new Headers({ 'Cache-Control': 'no-store' });
    const tag = response.headers.get('etag');
    if (tag) output.set('etag', tag);
    if (head) {
      output.set('Content-Type', 'application/json');
      return new Response(null, { headers: output, status: response.status });
    }
    const schema = {
      notes: NoteSchema,
      organizations: read ? OrganizationsSchema : OrganizationCreatedSchema,
      'report-jobs': detail === 'result' ? ReportSchema : read ? JobSchema : IdSchema
    }[collection];
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) return contractError();
    return Response.json(parsed.data, { headers: output, status: response.status });
  });
  result.headers.set('X-Request-Id', requestId);
  if (process.env.WORKFLOW_TELEMETRY === '1') {
    console.info(
      JSON.stringify({
        event: 'workflow',
        collection,
        method: request.method,
        attempts,
        trace,
        requestId: headers.get('X-Request-Id'),
        status: result.status,
        elapsedMs: Math.round(performance.now() - started)
      })
    );
  }
  return result;
}
