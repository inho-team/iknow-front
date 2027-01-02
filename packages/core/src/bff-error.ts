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

/**
 * Reads a failed response into a `BFF_HTTP` error and consumes its body.
 * `parse` maps JSON that is not `application/problem+json`. A failure while receiving the body is rethrown as is.
 */
export async function readBffError(
  response: Response,
  parse?: (body: unknown) => BffProblem | undefined
): Promise<BffError> {
  return httpError('The request', response, await readProblem(response, parse));
}

export function httpError(subject: string, response: Response, problem: BffProblem | undefined): BffError {
  return new BffError(
    'BFF_HTTP',
    `[BFF_HTTP] ${subject} returned HTTP ${response.status}${problem?.code ? ` (${problem.code})` : ''}. Check the BFF route and its upstream.`,
    { status: response.status, problem, retryAfter: Number(response.headers.get('Retry-After')) || undefined }
  );
}

export async function readProblem(
  response: Response,
  parse?: (body: unknown) => BffProblem | undefined
): Promise<BffProblem | undefined> {
  const type = response.headers.get('Content-Type')?.toLowerCase() ?? '';
  const standard = type.startsWith('application/problem+json');
  if (!standard && !(parse && /^application\/(?:[\w.+-]+\+)?json\s*(?:;|$)/.test(type))) return undefined;
  let body: unknown;
  try {
    body = await response.json();
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'SyntaxError') return undefined;
    throw cause;
  }
  return standard ? pickProblem(body) : parse?.(body);
}

function pickProblem(body: unknown): BffProblem | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const record = body as Record<string, unknown>;
  const problem: BffProblem = {};
  for (const key of ['type', 'title', 'detail', 'code'] as const) {
    const value = record[key];
    if (typeof value === 'string') problem[key] = value;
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
