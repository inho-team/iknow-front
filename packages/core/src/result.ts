export type Result<T, E> = { ok: true; data: T } | { ok: false; error: E };

export const ok = <T>(data: T): Result<T, never> => ({ ok: true, data });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

export function settled<T, E>(result: Result<T, E>) {
  return result.ok
    ? { status: 'success' as const, data: result.data }
    : { status: 'error' as const, error: result.error };
}
