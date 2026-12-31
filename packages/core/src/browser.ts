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
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  json?: object;
};

const DEFAULT_TIMEOUT_MS = 5000;

export async function readBffJson<T>(
  path: string,
  decode: (body: unknown) => T,
  request: typeof fetch = fetch,
  { signal, method = 'GET', json, timeoutMs = DEFAULT_TIMEOUT_MS }: BffReadOptions = {}
): Promise<T> {
  const base = 'https://bff.invalid';
  if (!path.startsWith('/api/v1/')) {
    throw new TypeError('[BFF_PATH] Expected a relative path starting with /api/v1/. Check the caller.');
  }
  const url = new URL(path, base);
  if (url.origin !== base || !url.pathname.startsWith('/api/v1/')) {
    throw new TypeError('[BFF_PATH] The normalized path must stay under /api/v1/. Check the caller.');
  }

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
    response = await request(url.pathname + url.search, {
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
