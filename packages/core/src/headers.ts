export function standardWebHeaders({ permissions = false } = {}) {
  return [
    ...(permissions ? [{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }] : []),
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
  ];
}
