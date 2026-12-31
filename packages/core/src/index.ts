import { UpstreamHealthSchema } from './contracts.js';

export type HealthReadErrorCode = `${'HEALTH' | 'READINESS'}_${'CONNECT' | 'TIMEOUT' | 'HTTP' | 'JSON' | 'CONTRACT'}`;

export class HealthReadError extends Error {
  override name = 'HealthReadError';
  readonly code: HealthReadErrorCode | undefined;
  readonly status: number | undefined;

  constructor(message: string, options: ErrorOptions & { code?: HealthReadErrorCode; status?: number } = {}) {
    super(message, options);
    this.code = options.code;
    this.status = options.status;
  }
}

export type StatusReadOptions = {
  /** Sent as X-Request-Id so the backend logs the same ID. Must match REQUEST_ID_PATTERN. */
  requestId?: string;
  /** Require HTTP 200 instead of accepting any successful response. */
  requireOkStatus?: boolean;
};

/** The X-Request-Id values that iknow-back-web-mvc accepts from a trusted caller. */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export async function readHealth(
  origin: URL,
  request: typeof fetch = fetch,
  options: StatusReadOptions = {}
): Promise<'ok'> {
  return readServiceStatus(origin, '/health', 'HEALTH', request, options);
}

export async function readReadiness(
  origin: URL,
  request: typeof fetch = fetch,
  options: StatusReadOptions = {}
): Promise<'ok'> {
  return readServiceStatus(origin, '/ready', 'READINESS', request, options);
}

async function readServiceStatus(
  origin: URL,
  path: '/health' | '/ready',
  code: 'HEALTH' | 'READINESS',
  request: typeof fetch,
  { requestId, requireOkStatus }: StatusReadOptions
): Promise<'ok'> {
  if (requestId !== undefined && !REQUEST_ID_PATTERN.test(requestId)) {
    throw new TypeError(
      '[REQUEST_ID] Expected 1-128 letters, digits, ".", "_", ":" or "-" starting with a letter or digit. Check the caller.'
    );
  }
  const signal = AbortSignal.timeout(3000);
  let response: Response;
  try {
    response = await request(new URL(path, origin), {
      cache: 'no-store',
      redirect: 'error',
      signal,
      ...(requestId === undefined ? {} : { headers: { 'X-Request-Id': requestId } })
    });
  } catch (cause) {
    throw signal.aborted
      ? new HealthReadError(`[${code}_TIMEOUT] GET ${path} exceeded 3000 ms. Check upstream latency.`, {
          cause,
          code: `${code}_TIMEOUT`
        })
      : new HealthReadError(
          `[${code}_CONNECT] GET ${path} received no response. Check API_ORIGIN and upstream connectivity.`,
          { cause, code: `${code}_CONNECT` }
        );
  }

  if (!response.ok || (requireOkStatus && response.status !== 200)) {
    throw new HealthReadError(
      `[${code}_HTTP] GET ${path} returned HTTP ${response.status}. Check the upstream service.`,
      { code: `${code}_HTTP`, status: response.status }
    );
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch (cause) {
    throw signal.aborted
      ? new HealthReadError(
          `[${code}_TIMEOUT] GET ${path} exceeded 3000 ms while reading the body. Check upstream latency.`,
          { cause, code: `${code}_TIMEOUT` }
        )
      : new HealthReadError(`[${code}_JSON] Cannot read GET ${path} as JSON. Check the upstream response body.`, {
          cause,
          code: `${code}_JSON`
        });
  }
  if (!UpstreamHealthSchema.safeParse(body).success) {
    throw new HealthReadError(
      `[${code}_CONTRACT] GET ${path} must return an object with status="ok". Check the upstream response schema.`,
      { code: `${code}_CONTRACT` }
    );
  }
  return 'ok';
}
