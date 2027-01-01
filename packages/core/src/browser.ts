import { err, ok, type Result } from './result.js';
export { err, ok, settled, type Result } from './result.js';

export type AsyncState<T, E = BffError> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: E };

export type BffErrorCode = 'BFF_HTTP' | 'BFF_JSON' | 'BFF_NETWORK' | 'BFF_TIMEOUT';

/** RFC 9457 fields that a BFF may return with `application/problem+json`. */
export type BffProblem = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: { field: string; code: string; message?: string }[];
};

export class BffError extends Error {
  override name = 'BffError';
  readonly code: BffErrorCode;
  readonly status: number | undefined;
  readonly retryAfter: number | undefined;
  readonly problem: BffProblem | undefined;

  constructor(
    code: BffErrorCode,
    message: string,
    options: ErrorOptions & { status?: number; retryAfter?: number; problem?: BffProblem } = {}
  ) {
    super(message, options);
    this.code = code;
    this.status = options.status;
    this.retryAfter = options.retryAfter;
    this.problem = options.problem;
  }
}

export type BffReadOptions = {
  /** Cancels the request, for example when a newer search replaces it. The abort reason is rethrown. */
  signal?: AbortSignal;
  timeoutMs?: number;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  json?: object;
  /** Requests must stay under this path, which starts and ends with `/`. Defaults to `/api/v1/`. */
  pathPrefix?: string;
};

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_PATH_PREFIX = '/api/v1/';
const BASE = 'https://bff.invalid';

function resolveBffPath(path: string, prefix: string): string {
  if (!/^\/(?:[\w.~-]+\/)+$/.test(prefix) || new URL(prefix, BASE).pathname !== prefix) {
    throw new TypeError(
      '[BFF_PATH] pathPrefix must start and end with / and contain only plain path segments, such as /api/. Check the option.'
    );
  }
  if (!path.startsWith(prefix)) {
    throw new TypeError(`[BFF_PATH] Expected a relative path starting with ${prefix}. Check the caller.`);
  }
  const url = new URL(path, BASE);
  // URL keeps %2F and %5C, but a proxy or server may decode them into separators and then resolve dot segments.
  const decoded = new URL(url.pathname.replace(/%2f|%5c/gi, '/'), BASE);
  if ([url, decoded].some(({ origin, pathname }) => origin !== BASE || !pathname.startsWith(prefix))) {
    throw new TypeError(`[BFF_PATH] The normalized path must stay under ${prefix}. Check the caller.`);
  }
  return url.pathname + url.search;
}

export async function readBffJson<T>(
  path: string,
  decode: (body: unknown) => T,
  request: typeof fetch = fetch,
  {
    signal,
    method = 'GET',
    json,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    pathPrefix = DEFAULT_PATH_PREFIX
  }: BffReadOptions = {}
): Promise<T> {
  const target = resolveBffPath(path, pathPrefix);

  signal?.throwIfAborted();
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const failure = (cause: unknown, reading: boolean): unknown => {
    if (signal?.aborted) return signal.reason;
    if (timeout.aborted) {
      return new BffError(
        'BFF_TIMEOUT',
        `[BFF_TIMEOUT] ${method} exceeded ${timeoutMs} ms${reading ? ' while reading the body' : ''}. Check the BFF route latency.`,
        { cause }
      );
    }
    return reading
      ? new BffError('BFF_JSON', '[BFF_JSON] Cannot read the BFF response as JSON. Check the route response.', {
          cause
        })
      : new BffError(
          'BFF_NETWORK',
          '[BFF_NETWORK] ' + method + ' received no response. Check the network and the BFF server.',
          { cause }
        );
  };

  let response: Response;
  try {
    response = await request(target, {
      method,
      headers: {
        Accept: 'application/json, application/problem+json',
        ...(json ? { 'Content-Type': 'application/json' } : {})
      },
      body: json ? JSON.stringify(json) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: combined
    });
  } catch (cause) {
    throw failure(cause, false);
  }

  if (!response.ok) {
    const problem = await readProblem(response);
    if (combined.aborted) throw failure(combined.reason, true);
    throw new BffError(
      'BFF_HTTP',
      `[BFF_HTTP] ${method} returned HTTP ${response.status}${problem?.code ? ` (${problem.code})` : ''}. Check the BFF route and its upstream.`,
      { status: response.status, problem, retryAfter: Number(response.headers.get('Retry-After')) || undefined }
    );
  }
  let body: unknown;
  try {
    body =
      response.status === 204 || (method !== 'GET' && response.status === 201 && !response.headers.has('content-type'))
        ? null
        : await response.json();
  } catch (cause) {
    throw failure(cause, true);
  }
  return decode(body);
}

async function readProblem(response: Response): Promise<BffProblem | undefined> {
  if (!response.headers.get('Content-Type')?.toLowerCase().startsWith('application/problem+json')) return undefined;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return undefined;
  }
  if (typeof body !== 'object' || body === null) return undefined;
  const record = body as Record<string, unknown>;
  const text = (key: string) => (typeof record[key] === 'string' ? record[key] : undefined);
  const problem: BffProblem = {};
  for (const key of ['type', 'title', 'detail', 'code'] as const) {
    const value = text(key);
    if (value !== undefined) problem[key] = value;
  }
  if (typeof record.status === 'number') problem.status = record.status;
  if (Array.isArray(record.errors)) {
    problem.errors = record.errors.flatMap((item: unknown) => {
      if (typeof item !== 'object' || item === null) return [];
      const { field, code, message } = item as Record<string, unknown>;
      if (typeof field !== 'string' || typeof code !== 'string') return [];
      return [typeof message === 'string' ? { field, code, message } : { field, code }];
    });
  }
  return problem;
}

export async function readBffResult<T>(
  path: string,
  decode: (body: unknown) => T,
  request: typeof fetch = fetch,
  options: BffReadOptions = {}
): Promise<Result<T, BffError>> {
  try {
    return ok(await readBffJson(path, decode, request, options));
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!(error instanceof BffError)) throw error;
    return err(error);
  }
}
