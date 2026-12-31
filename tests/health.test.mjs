import assert from 'node:assert/strict';
import test from 'node:test';
import { HealthReadError, readHealth, readReadiness } from '../packages/core/dist/index.js';

const origin = new URL('http://localhost:3100');
test('reads the backend contract', async () => {
  const status = await readHealth(origin, async (url) => {
    assert.equal(url.href, 'http://localhost:3100/health');
    return Response.json({ status: 'ok' });
  });
  assert.equal(status, 'ok');
});
test('rejects an unavailable API and an unexpected response', async () => {
  await assert.rejects(
    readHealth(origin, async () => new Response(null, { status: 503 })),
    /HEALTH_HTTP.*503/
  );
  await assert.rejects(
    readHealth(origin, async () => Response.json({})),
    /HEALTH_CONTRACT.*status="ok"/
  );
  await assert.rejects(
    readHealth(origin, async () => new Response('invalid')),
    /HEALTH_JSON/
  );
  await assert.rejects(
    readHealth(origin, async () => {
      throw new TypeError('connection refused');
    }),
    /HEALTH_CONNECT/
  );
});
test('exposes a stable error code and the upstream status', async () => {
  await assert.rejects(
    readReadiness(origin, async () => new Response(null, { status: 503 })),
    (error) => {
      assert.ok(error instanceof HealthReadError);
      assert.equal(error.name, 'HealthReadError');
      assert.equal(error.code, 'READINESS_HTTP');
      assert.equal(error.status, 503);
      return true;
    }
  );
  await assert.rejects(
    readHealth(origin, async () => Response.json({})),
    { code: 'HEALTH_CONTRACT' }
  );
});
test('forwards a valid request ID and rejects malformed IDs before the request', async () => {
  await readReadiness(
    origin,
    async (_url, init) => {
      assert.equal(new Headers(init.headers).get('X-Request-Id'), 'bff-1');
      return Response.json({ status: 'ok' });
    },
    { requestId: 'bff-1' }
  );
  await readReadiness(origin, async (_url, init) => {
    assert.equal(init.headers, undefined);
    return Response.json({ status: 'ok' });
  });
  await assert.rejects(readReadiness(origin, assert.fail, { requestId: 'bad id' }), {
    name: 'TypeError',
    message: /REQUEST_ID/
  });
});

test('strict status checks require 200 while existing callers keep 2xx support', async () => {
  for (const status of [202, 206]) {
    const request = async () => Response.json({ status: 'ok' }, { status });
    assert.equal(await readReadiness(origin, request), 'ok');
    await assert.rejects(readReadiness(origin, request, { requireOkStatus: true }), { code: 'READINESS_HTTP', status });
  }
});
