import 'server-only';
import { HealthReadError, readHealth, readReadiness } from '@inho-team/iknow-front';
import { readUpstreamConfig, type UpstreamConfig } from './config';

type Probe = Promise<{ online: boolean; requestId: string }>;

// Next can load separate module instances for the page and Route Handler in one worker.
const worker: typeof globalThis & { iknowHealthProbes?: Map<string, Probe> } = globalThis;
const pending = (worker.iknowHealthProbes ??= new Map<string, Probe>());

export async function getServiceHealth(): Probe {
  const config = readUpstreamConfig();
  if (!config.ok) {
    const requestId = crypto.randomUUID();
    console.error(`${config.message} requestId=${requestId}`);
    return { online: false, requestId };
  }

  const key = config.mode + ':' + config.origin.origin;
  const active = pending.get(key);
  if (active) return active;

  const probe = check(config).finally(() => pending.delete(key));
  pending.set(key, probe);
  return probe;
}

async function check(config: Extract<UpstreamConfig, { ok: true }>): Probe {
  const requestId = crypto.randomUUID();
  try {
    const readStatus = config.mode === 'liveness' ? readHealth : readReadiness;
    await readStatus(config.origin, fetch, { requestId, requireOkStatus: config.mode === 'readiness' });
    return { online: true, requestId };
  } catch (error) {
    console.error(
      `${
        error instanceof HealthReadError
          ? error.message
          : '[HEALTH_UNEXPECTED] The health check failed unexpectedly. Check the server logs.'
      } requestId=${requestId}`
    );
    return { online: false, requestId };
  }
}
