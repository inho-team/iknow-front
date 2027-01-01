import assert from 'node:assert/strict';
import test from 'node:test';
import { BffError, readBffJson, readBffResult } from '../packages/core/dist/browser.js';
import { standardWebHeaders } from '../packages/core/dist/headers.js';

test('sends same-origin BFF requests and lets the app decode its own payload', async () => {
  const request = async (path, options) => {
    assert.equal(path, '/api/v1/items?q=one');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.redirect, 'error');
    return Response.json({ items: [1] });
  };
  assert.deepEqual(await readBffJson('/api/v1/items?q=one', (body) => body.items, request), [1]);
});

test('rejects paths outside the BFF before making a request', async () => {
  for (const path of ['https://example.com', '//example.com/path', '/api/v1/../admin']) {
    await assert.rejects(
      readBffJson(path, (x) => x, assert.fail),
      { name: 'TypeError', message: /BFF_PATH/ }
    );
  }
});

test('accepts a service path prefix and still rejects paths that leave it', async () => {
  const options = { pathPrefix: '/api/' };
  const sent = [];
  const request = async (path) => {
    sent.push(path);
    return Response.json({ ok: true });
  };
  const allowed = ['/api/items?q=a%2Fb&next=../x', '/api/items/a%2Fb', '/api/items/50%', '/api/v1/../items'];
  for (const path of allowed) await readBffJson(path, (x) => x, request, options);
  assert.deepEqual(sent, [...allowed.slice(0, 3), '/api/items']);

  const rejected = [
    'https://example.com/api/items',
    '//example.com/api/items',
    '/\\example.com/api/items',
    'api/items',
    '/api',
    '/api-other/items',
    '/other/items',
    '/%61pi/items',
    '/api/../admin',
    '/api/..\\admin',
    '/api/.\t./admin',
    '/api/..//example.com/items',
    '/api/%2e%2e/admin',
    '/api/.%2E/admin',
    '/api/..%2fadmin',
    '/api/%2e%2e%2Fadmin',
    '/api/items/..%5c..%5Cadmin',
    '/api/50%/..%2f..%2fadmin'
  ];
  for (const path of rejected) {
    await assert.rejects(
      readBffJson(path, (x) => x, assert.fail, options),
      { name: 'TypeError', message: /BFF_PATH/ },
      path
    );
  }
  await assert.rejects(
    readBffJson('/api/items', (x) => x, assert.fail),
    /starting with \/api\/v1\//
  );
  await assert.rejects(
    readBffResult('/api/../admin', (x) => x, assert.fail, options),
    /BFF_PATH/
  );
});

test('rejects path prefixes that cannot bound a same-origin path', async () => {
  const prefixes = [
    '',
    '/',
    'api/',
    '/api',
    '//example.com/',
    '/api//',
    'https://example.com/',
    '/api/../',
    '/api/./',
    '/%61pi/',
    '/api/%2e%2e/',
    '/api\\v1/',
    '/api/?q=/',
    '/api/#/',
    '/api/\n'
  ];
  for (const pathPrefix of prefixes) {
    await assert.rejects(
      readBffJson(pathPrefix + 'items', (x) => x, assert.fail, { pathPrefix }),
      { name: 'TypeError', message: /BFF_PATH\] pathPrefix/ },
      JSON.stringify(pathPrefix)
    );
  }
});

test('sends a PATCH request with a JSON body', async () => {
  const request = async (_path, { method, body, headers }) => {
    assert.equal(method, 'PATCH');
    assert.equal(body, '{"title":"new"}');
    assert.equal(headers['Content-Type'], 'application/json');
    return new Response(null, { status: 204 });
  };
  const options = { method: 'PATCH', json: { title: 'new' } };
  assert.equal(await readBffJson('/api/v1/items/1', (x) => x, request, options), null);
});

test('returns a fresh header list for each consuming service', () => {
  standardWebHeaders().pop();
  assert.equal(standardWebHeaders().length, 2);
});

test('identifies BFF status and JSON failures without including the request query', async () => {
  const path = '/api/v1/items?private=example';
  await assert.rejects(
    readBffJson(
      path,
      (x) => x,
      async () => new Response(null, { status: 429 })
    ),
    { message: '[BFF_HTTP] GET returned HTTP 429. Check the BFF route and its upstream.' }
  );
  await assert.rejects(
    readBffJson(
      path,
      (x) => x,
      async () => new Response('invalid')
    ),
    /BFF_JSON/
  );
});

test('rethrows the caller abort reason so replaced requests can be ignored', async () => {
  const controller = new AbortController();
  const reason = new DOMException('Replaced by a newer search', 'AbortError');
  const request = (_path, options) =>
    new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason));
    });
  const pending = readBffJson('/api/v1/items', (x) => x, request, { signal: controller.signal });
  controller.abort(reason);
  await assert.rejects(pending, (error) => error === reason);
  await assert.rejects(
    readBffJson('/api/v1/items', (x) => x, assert.fail, { signal: controller.signal }),
    (error) => error === reason
  );
});

test('separates timeouts and network failures with error codes', async () => {
  const hang = (_path, options) =>
    new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason));
    });
  await assert.rejects(
    readBffJson('/api/v1/items', (x) => x, hang, { timeoutMs: 10 }),
    { name: 'BffError', code: 'BFF_TIMEOUT', message: /exceeded 10 ms/ }
  );
  await assert.rejects(
    readBffJson(
      '/api/v1/items',
      (x) => x,
      async () => {
        throw new TypeError('offline');
      }
    ),
    (error) => error instanceof BffError && error.code === 'BFF_NETWORK' && error.cause.message === 'offline'
  );
});

test('exposes the status and problem details of a failed BFF response', async () => {
  const problem = {
    type: 'https://iknow.run/problems/validation',
    title: 'Invalid request',
    status: 422,
    code: 'VALIDATION_FAILED',
    errors: [{ field: 'title', code: 'REQUIRED', message: '제목을 입력하세요.' }, { field: 1 }],
    secret: 'not copied'
  };
  const request = async () =>
    Response.json(problem, {
      status: 422,
      headers: { 'Content-Type': 'application/problem+json' }
    });
  await assert.rejects(
    readBffJson('/api/v1/items', (x) => x, request),
    (error) => {
      assert.equal(error.code, 'BFF_HTTP');
      assert.equal(error.status, 422);
      assert.equal(
        error.message,
        '[BFF_HTTP] GET returned HTTP 422 (VALIDATION_FAILED). Check the BFF route and its upstream.'
      );
      assert.deepEqual(error.problem, {
        type: problem.type,
        title: problem.title,
        status: 422,
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'title', code: 'REQUIRED', message: '제목을 입력하세요.' }]
      });
      return true;
    }
  );
  await assert.rejects(
    readBffJson(
      '/api/v1/items',
      (x) => x,
      async () => Response.json({ code: 'X' }, { status: 500 })
    ),
    (error) => error.status === 500 && error.problem === undefined
  );
});
