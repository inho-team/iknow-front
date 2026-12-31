import 'server-only';
import { readApiOrigin, type Environment } from '../../shared/api-origin.ts';

export type HealthMode = 'readiness' | 'liveness';

export type UpstreamConfig =
  | { ok: true; origin: URL; mode: HealthMode; defaultedOrigin: boolean; ignoredComponents: boolean }
  | { ok: false; code: 'HEALTH_MODE' | 'HEALTH_ORIGIN'; message: string };

export function readUpstreamConfig(env: Environment = process.env): UpstreamConfig {
  const mode = env.API_HEALTH_MODE ?? 'readiness';
  if (mode !== 'readiness' && mode !== 'liveness') {
    return {
      ok: false,
      code: 'HEALTH_MODE',
      message: '[HEALTH_MODE] API_HEALTH_MODE must be readiness or liveness. Check the server configuration.'
    };
  }
  const config = readApiOrigin(env);
  return config.ok
    ? { ...config, mode }
    : { ok: false, code: 'HEALTH_ORIGIN', message: `[HEALTH_ORIGIN] ${config.message}` };
}
