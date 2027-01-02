import { BffError } from './bff-error.js';

export type BffFetchOptions = {
  /** Sends the checked request. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /** Requests must stay under this path, which starts and ends with `/`. Defaults to `/api/v1/`. */
  pathPrefix?: string;
  /** Defaults to 5000. `false` turns the time limit off. */
  timeoutMs?: number | false;
  /** `headers` stops the time limit once the response headers arrive, so a stream can stay open. Defaults to `body`. */
  timeoutUntil?: 'headers' | 'body';
};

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

const requestOf = (input: RequestInfo | URL) => (typeof input !== 'string' && 'url' in input ? input : undefined);

/** Request and URL objects are always absolute, so they must match the origin of the current page. */
function checkTarget(input: RequestInfo | URL, prefix: string): RequestInfo | URL {
  if (typeof input === 'string') return resolveBffPath(input, prefix);
  const url = new URL('url' in input ? input.url : input);
  const page = (globalThis as { location?: Location }).location;
  if (url.origin !== page?.origin) {
    throw new TypeError('[BFF_PATH] Request and URL inputs must use the origin of the current page. Check the caller.');
  }
  resolveBffPath(url.pathname + url.search, prefix);
  return input;
}

/** A Request cannot tell its default cache and redirect modes from chosen ones, so defaults become the BFF policy. */
function policyOf(source: Request | undefined): RequestInit {
  const policy: RequestInit = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' };
  if (!source) return policy;
  policy.credentials = source.credentials;
  if (source.cache !== 'default') policy.cache = source.cache;
  if (source.redirect !== 'follow') policy.redirect = source.redirect;
  // fetch resets both when it receives a Request together with init.
  policy.referrer = source.referrer;
  policy.referrerPolicy = source.referrerPolicy;
  return policy;
}

function startLimit(timeoutMs: number | false) {
  const expired = new AbortController();
  const limit = timeoutMs === false ? undefined : AbortSignal.timeout(timeoutMs);
  const expire = () => expired.abort(limit?.reason);
  limit?.addEventListener('abort', expire);
  return { signal: expired.signal, stop: () => limit?.removeEventListener('abort', expire) };
}

/** Checks the path and starts the time limit. `failure` keeps cancellation and timeouts apart from other errors. */
export function prepareBffRequest(input: RequestInfo | URL, init: RequestInit, options: BffFetchOptions) {
  const { fetch: request = fetch, pathPrefix = '/api/v1/', timeoutMs = 5000 } = options;
  const target = checkTarget(input, pathPrefix);
  const source = requestOf(input);
  const caller = init.signal === undefined ? source?.signal : init.signal;
  caller?.throwIfAborted();

  const limit = startLimit(timeoutMs);
  const signal = caller ? AbortSignal.any([caller, limit.signal]) : limit.signal;

  return {
    signal,
    async send(): Promise<Response> {
      const response = await request(target, { ...policyOf(source), ...init, signal });
      if (options.timeoutUntil === 'headers') limit.stop();
      return response;
    },
    failure(cause: unknown, otherwise: unknown, reading = false): unknown {
      if (caller?.aborted) return caller.reason;
      if (!limit.signal.aborted) return otherwise;
      const method = init.method ?? source?.method ?? 'GET';
      return new BffError(
        'BFF_TIMEOUT',
        `[BFF_TIMEOUT] ${method} exceeded ${timeoutMs} ms${reading ? ' while reading the body' : ''}. Check the BFF route latency.`,
        { cause }
      );
    }
  };
}

/**
 * Creates a `fetch` for API clients that checks the path and returns every response untouched, including HTTP errors.
 * It rejects with the caller abort reason, a `BFF_TIMEOUT` error or the original network error.
 */
export function createBffFetch(options: BffFetchOptions = {}): typeof fetch {
  return async (input, init = {}) => {
    const exchange = prepareBffRequest(input, init, options);
    try {
      return await exchange.send();
    } catch (cause) {
      throw exchange.failure(cause, cause);
    }
  };
}
