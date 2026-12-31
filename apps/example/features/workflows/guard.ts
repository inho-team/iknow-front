// Resource names come from the fixed route list, never from a URL or account.
export function createGuard(clock = Date.now) {
  const groups = new Map<string, { active: number; failures: number; until: number; probe: boolean }>();
  return async (
    key: string,
    method: string,
    client: AbortSignal,
    call: (signal: AbortSignal) => Promise<Response>
  ): Promise<Response> => {
    const state = groups.get(key) ?? { active: 0, failures: 0, until: 0, probe: false };
    groups.set(key, state);
    const unavailable = () => new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    if (state.active >= 32 || state.until > clock() || state.probe) return unavailable();
    const probe = state.until !== 0;
    state.probe = probe;
    state.active++;
    const signal = AbortSignal.any([client, AbortSignal.timeout(3000)]);
    try {
      const attempt = async () => {
        if (signal.aborted) return unavailable();
        try {
          return await call(signal);
        } catch {
          return unavailable();
        }
      };
      let response = await attempt();
      if (
        !probe &&
        (method === 'GET' || method === 'HEAD') &&
        [502, 503, 504].includes(response.status) &&
        !response.headers.has('Retry-After') &&
        !signal.aborted
      ) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 50 + Math.random() * 50));
        response = await attempt();
      }
      if (!client.aborted && (probe || state.until === 0)) {
        state.failures = response.status >= 500 ? state.failures + 1 : 0;
        state.until = state.failures >= 5 ? clock() + 10000 : 0;
      }
      return response;
    } finally {
      state.active--;
      if (probe) state.probe = false;
    }
  };
}
