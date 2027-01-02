import { BffError, httpError, readProblem } from './bff-error.js';
import { prepareBffRequest } from './bff-fetch.js';
import { err, ok, type Result } from './result.js';
export { BffError, BffErrorCode, BffProblem, readBffError } from './bff-error.js';
export { BffFetchOptions, createBffFetch } from './bff-fetch.js';
export { err, ok, settled, type Result } from './result.js';

export type AsyncState<T, E = BffError> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: E };

export type BffReadOptions = {
  /** Cancels the request, for example when a newer search replaces it. The abort reason is rethrown. */
  signal?: AbortSignal;
  timeoutMs?: number;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  json?: object;
  /** Requests must stay under this path, which starts and ends with `/`. Defaults to `/api/v1/`. */
  pathPrefix?: string;
};

export async function readBffJson<T>(
  path: string,
  decode: (body: unknown) => T,
  request: typeof fetch = fetch,
  { signal, method = 'GET', json, timeoutMs, pathPrefix }: BffReadOptions = {}
): Promise<T> {
  const init: RequestInit = {
    method,
    headers: {
      Accept: 'application/json, application/problem+json',
      ...(json ? { 'Content-Type': 'application/json' } : {})
    },
    body: json ? JSON.stringify(json) : undefined,
    signal
  };
  const exchange = prepareBffRequest(path, init, { fetch: request, pathPrefix, timeoutMs });
  let response: Response;
  try {
    response = await exchange.send();
  } catch (cause) {
    const message = `[BFF_NETWORK] ${method} received no response. Check the network and the BFF server.`;
    throw exchange.failure(cause, new BffError('BFF_NETWORK', message, { cause }));
  }

  if (!response.ok) {
    // The HTTP status is still useful when the connection drops while the problem body is read.
    const problem = await readProblem(response).catch(() => undefined);
    const error = httpError(method, response, problem);
    throw exchange.signal.aborted ? exchange.failure(exchange.signal.reason, error, true) : error;
  }
  let body: unknown;
  try {
    body =
      response.status === 204 || (method !== 'GET' && response.status === 201 && !response.headers.has('content-type'))
        ? null
        : await response.json();
  } catch (cause) {
    const message = '[BFF_JSON] Cannot read the BFF response as JSON. Check the route response.';
    throw exchange.failure(cause, new BffError('BFF_JSON', message, { cause }), true);
  }
  return decode(body);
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
