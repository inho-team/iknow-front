import 'server-only';
const DEFAULT_API_ORIGIN = 'http://127.0.0.1:3100';

export type Environment = Readonly<Record<string, string | undefined>>;

export function readApiOrigin(env: Environment = process.env) {
  const configured = env.API_ORIGIN;
  if (configured !== undefined && !URL.canParse(configured)) {
    return {
      ok: false as const,
      message: 'Cannot construct the API request. Check that API_ORIGIN is an absolute URL.'
    };
  }
  const origin = new URL(configured ?? DEFAULT_API_ORIGIN);
  if (origin.protocol !== 'http:' && origin.protocol !== 'https:') {
    return {
      ok: false as const,
      message: 'API_ORIGIN must use http or https. Check the server configuration.'
    };
  }
  const ignoredComponents = origin.pathname !== '/' || Boolean(origin.search || origin.hash);
  return { ok: true as const, origin, defaultedOrigin: configured === undefined, ignoredComponents };
}
