import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { BffError, createBffFetch, readBffError } from '../packages/core/dist/browser.js';

let origin;
let server;
const original = Object.getOwnPropertyDescriptor(globalThis, 'location');

before(async () => {
  server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/api/v1/hang') return;
    if (pathname === '/api/v1/moved') return response.writeHead(302, { Location: '/api/v1/echo' }).end();
    if (pathname === '/api/v1/stream') {
      response.writeHead(200, { 'Content-Type': 'text/plain' });
      response.write('first');
      setTimeout(() => response.end('last'), 150);
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = {
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: '' + Buffer.concat(chunks)
    };
    response.writeHead(pathname === '/api/v1/fail' ? 409 : 200, {
      'Content-Type': 'application/json',
      'X-Request-Id': 'abc'
    });
    response.end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  Object.defineProperty(globalThis, 'location', { value: new URL(origin), configurable: true });
});

after(() => {
  if (original) Object.defineProperty(globalThis, 'location', original);
  else delete globalThis.location;
  server.closeAllConnections();
  server.close();
});

const at = (path) => new URL(path, origin);

test('returns responses untouched, including HTTP errors and headers', async () => {
  const send = createBffFetch();
  for (const [path, status] of [
    ['/api/v1/echo', 200],
    ['/api/v1/fail', 409]
  ]) {
    const response = await send(at(path));
    assert.equal(response.status, status);
    assert.equal(response.headers.get('X-Request-Id'), 'abc');
    assert.equal(response.bodyUsed, false);
    await response.body.cancel();
  }
  const exact = new Response(null, { status: 500 });
  assert.equal(await createBffFetch({ fetch: async () => exact })('/api/v1/items'), exact);
});

test('keeps caller headers and bodies for Request and init calls', async () => {
  const send = createBffFetch();
  const form = new FormData();
  form.set('file', new Blob(['content']), 'a.txt');
  const init = { method: 'POST', headers: { 'X-Requested-By': 'web' }, body: form };
  for (const call of [
    () => send(at('/api/v1/echo?q=1'), init),
    () => send(new Request(at('/api/v1/echo?q=1'), init))
  ]) {
    const seen = await (await call()).json();
    assert.equal(seen.method, 'POST');
    assert.equal(seen.url, '/api/v1/echo?q=1');
    assert.equal(seen.headers['x-requested-by'], 'web');
    assert.match(seen.headers['content-type'], /^multipart\/form-data; boundary=/);
    assert.match(seen.body, /filename="a.txt"[\s\S]*content/);
  }
  const replaced = await send(new Request(at('/api/v1/echo'), init), { method: 'PUT', body: 'text', headers: {} });
  assert.equal((await replaced.json()).method, 'PUT');
});

test('applies the BFF policy unless the caller chooses another mode', async () => {
  const calls = [];
  const send = createBffFetch({ fetch: async (input, init) => (calls.push([input, init]), new Response()) });
  await send('/api/v1/a/../items?q=1');
  await send(new Request(at('/api/v1/items'), { cache: 'reload', redirect: 'manual', credentials: 'omit' }));
  await send(new Request(at('/api/v1/items'), { referrerPolicy: 'no-referrer' }), { redirect: 'follow' });
  assert.equal(calls[0][0], '/api/v1/items?q=1');
  const modes = calls.map(([, { credentials, cache, redirect }]) => [credentials, cache, redirect]);
  assert.deepEqual(modes, [
    ['same-origin', 'no-store', 'error'],
    ['omit', 'reload', 'manual'],
    ['same-origin', 'no-store', 'follow']
  ]);
  assert.equal(calls[2][1].referrerPolicy, 'no-referrer');
  await assert.rejects(createBffFetch()(new Request(at('/api/v1/moved'))), TypeError);
});

test('checks the path and origin of every input kind before sending', async () => {
  const send = createBffFetch({ fetch: assert.fail });
  for (const input of [
    'https://example.com/api/v1/items',
    '/api/v1/..%2Fadmin',
    '/admin',
    at('/admin'),
    at('/api/v1/%2e%2e/admin'),
    at('/api/v1/..%2Fadmin'),
    at('//example.com/api/v1/items'),
    new URL('https://example.com/api/v1/items'),
    new Request('https://example.com/api/v1/items'),
    new Request(at('/api/v1/../admin'))
  ]) {
    await assert.rejects(send(input), { name: 'TypeError', message: /BFF_PATH/ }, String(input.url ?? input));
  }
  await assert.rejects(createBffFetch({ fetch: assert.fail, pathPrefix: '/' })('/x'), /pathPrefix/);
});

test('rejects with the original cancellation and network errors', async () => {
  const reason = new Error('replaced');
  for (const call of [
    (signal) => createBffFetch()(at('/api/v1/hang'), { signal }),
    (signal) => createBffFetch({ timeoutMs: false })(new Request(at('/api/v1/hang'), { signal }))
  ]) {
    const controller = new AbortController();
    const pending = call(controller.signal);
    setTimeout(() => controller.abort(reason), 20);
    await assert.rejects(pending, (error) => error === reason);
  }
  await assert.rejects(
    createBffFetch({ fetch: assert.fail })('/api/v1/items', { signal: AbortSignal.abort(reason) }),
    (error) => error === reason
  );
  const offline = new TypeError('offline');
  const send = createBffFetch({ fetch: () => Promise.reject(offline) });
  await assert.rejects(send('/api/v1/items'), (error) => error === offline);
});

test('limits headers only, the whole response or nothing', async () => {
  const read = async (options) => (await createBffFetch(options)(at('/api/v1/stream'))).text();
  assert.equal(await read({ timeoutMs: 75, timeoutUntil: 'headers' }), 'firstlast');
  assert.equal(await read({ timeoutMs: false }), 'firstlast');
  await assert.rejects(read({ timeoutMs: 75 }), { name: 'TimeoutError' });
  for (const timeoutUntil of ['headers', 'body']) {
    await assert.rejects(
      createBffFetch({ timeoutMs: 20, timeoutUntil })(at('/api/v1/hang')),
      (error) => error instanceof BffError && error.code === 'BFF_TIMEOUT' && error.cause.name === 'TimeoutError'
    );
  }
});

test('a stream opened with a header limit can still be canceled', async () => {
  const controller = new AbortController();
  const send = createBffFetch({ timeoutUntil: 'headers' });
  const response = await send(at('/api/v1/stream'), { signal: controller.signal });
  const reader = response.body.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), 'first');
  const reason = new Error('closed');
  controller.abort(reason);
  await assert.rejects(reader.read(), (error) => error === reason);
});

test('reads problem details and maps other JSON errors with the caller function', async () => {
  const json = (body, type) =>
    Response.json(body, { status: 409, headers: { 'Content-Type': type, 'Retry-After': '3' } });
  const parse = (body) => ({ code: body.error.id, detail: body.error.text });
  const problem = await readBffError(json({ code: 'STALE', extra: 1 }, 'application/problem+json'), assert.fail);
  assert.ok(problem instanceof BffError);
  assert.deepEqual(
    [problem.code, problem.status, problem.retryAfter, problem.problem],
    ['BFF_HTTP', 409, 3, { code: 'STALE' }]
  );
  const custom = { error: { id: 'LOCKED', text: 'busy' } };
  for (const type of ['application/json', 'application/json; charset=utf-8', 'application/vnd.api+json']) {
    const error = await readBffError(json(custom, type), parse);
    assert.deepEqual(error.problem, { code: 'LOCKED', detail: 'busy' });
    assert.match(error.message, /HTTP 409 \(LOCKED\)/);
  }
  assert.equal((await readBffError(json(custom, 'application/json'))).problem, undefined);
  assert.equal((await readBffError(json(custom, 'text/html'), assert.fail)).problem, undefined);
  const broken = new Response('{', { status: 502, headers: { 'Content-Type': 'application/json' } });
  assert.equal((await readBffError(broken, assert.fail)).status, 502);
});

test('a failure while receiving an error body keeps its original reason', async () => {
  const reason = new Error('replaced');
  const body = new ReadableStream({ start: (stream) => stream.error(reason) });
  const response = new Response(body, { status: 500, headers: { 'Content-Type': 'application/problem+json' } });
  await assert.rejects(readBffError(response), (error) => error === reason);
});
