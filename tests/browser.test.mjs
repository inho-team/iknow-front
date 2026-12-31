import assert from 'node:assert/strict';
import test from 'node:test';
import { BffError, readBffJson } from '../packages/core/dist/browser.js';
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
