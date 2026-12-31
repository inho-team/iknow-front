import { readUpstreamConfig } from './features/health/config';

// Report configuration problems once at startup instead of on the first request.
export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const config = readUpstreamConfig();
  if (!config.ok) {
    console.error(config.message);
  } else if (config.ignoredComponents) {
    console.warn(
      '[API_ORIGIN_COMPONENTS] The path, query and fragment are ignored. Set API_ORIGIN to the origin only.'
    );
  } else if (config.defaultedOrigin && process.env.NODE_ENV === 'production') {
    console.warn(
      `[API_ORIGIN_DEFAULT] API_ORIGIN is not set, so the server uses ${config.origin.origin}. Set API_ORIGIN for deployed environments.`
    );
  }
}
