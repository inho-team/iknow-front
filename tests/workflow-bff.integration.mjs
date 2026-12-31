import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { listen, startExampleServer } from './support/example-server.mjs';

test('workflow routes require explicit origins, a session and bounded JSON', async (t) => {
  const seen = [];
  const addresses = [];
  let expiresIn = 120;
  delete process.env.WORKFLOW_TRUSTED_IP_HEADER;
  t.after(() => {
    delete process.env.WORKFLOW_TRUSTED_IP_HEADER;
  });
  let problemBody = '';
  let problemType = 'application/problem+json; charset=utf-8';
  const upstream = await listen(
    createServer((req, res) => {
      if (req.url === '/api/v1/notes/invalid') {
        res.end(JSON.stringify({ id: 'invalid', title: 42 }));
        return;
      }
      if (req.url === '/api/v1/organizations') {
        res.end(JSON.stringify([{ id: crypto.randomUUID(), name: 'Team', role: 'owner' }]));
        return;
      }
      if (req.url === '/api/v1/report-jobs/broken') {
        res.end('not json');
        return;
      }
      if (req.url === '/api/v1/notes/missing') {
        res.writeHead(404, { 'Content-Type': problemType });
        res.write(problemBody.slice(0, 10));
        res.end(problemBody.slice(10));
        return;
      }
      if (req.url === '/api/v1/notes/a') {
        res.writeHead(200, { 'Content-Type': 'application/json', ETag: '"2"' });
        res.end(JSON.stringify({ id: 'a', title: 'note' }));
        return;
      }
      if (req.url === '/api/v1/session') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ token: 'a'.repeat(43), expiresIn }));
        return;
      }
      if (req.url === '/api/v1/accounts') {
        addresses.push(req.headers['x-workflow-client-ip']);
        res.writeHead(201).end();
        return;
      }
      if (req.headers['idempotency-key'] === 'limit') {
        res.writeHead(429, { 'Retry-After': '42' }).end();
        return;
      }
      seen.push({
        path: req.url,
        token: req.headers.authorization,
        key: req.headers['idempotency-key'],
        cookie: req.headers.cookie
      });
      res.writeHead(201, { 'Content-Type': 'application/json', ETag: '"1"' });
      res.end(JSON.stringify({ id: 'a', title: 'note' }));
    })
  );
  t.after(upstream.close);
  process.env.API_ORIGIN = upstream.origin;
  delete process.env.WORKFLOW_WEB_ORIGIN;
  t.after(() => {
    delete process.env.API_ORIGIN;
    delete process.env.WORKFLOW_WEB_ORIGIN;
  });
  const app = await startExampleServer();
  t.after(app.close);
  const url = app.origin + '/api/v1/notes';
  const token = crypto.randomUUID();
  const headers = {
    'Content-Type': 'application/json',
    Origin: app.origin,
    Cookie: '__Host-iknow=' + token,
    'Idempotency-Key': 'key'
  };
  const post = (changes = {}, body = '{"title":"note"}') =>
    fetch(url, { method: 'POST', headers: { ...headers, ...changes }, body });
  assert.equal((await post()).status, 404);
  process.env.WORKFLOW_WEB_ORIGIN = app.origin;
  assert.equal((await post({ Cookie: '' })).status, 401);
  const logout = await fetch(app.origin + '/api/v1/session', { method: 'DELETE', headers: { Origin: app.origin } });
  assert.equal(logout.status, 401);
  assert.equal(await logout.text(), '');
  assert.equal((await post({ Origin: 'https://other.test' })).status, 403);
  assert.equal((await post({ 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post({}, 'x'.repeat(4097))).status, 413);
  assert.deepEqual(seen, []);
  const previousMode = process.env.API_HEALTH_MODE;
  process.env.API_HEALTH_MODE = 'unsupported';
  let response;
  try {
    response = await post();
    assert.equal(response.status, 201, 'workflow routes must ignore an invalid health mode');
  } finally {
    if (previousMode === undefined) delete process.env.API_HEALTH_MODE;
    else process.env.API_HEALTH_MODE = previousMode;
  }
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('etag'), '"1"');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const limited = await post({ 'Idempotency-Key': 'limit' });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '42');
  assert.deepEqual(seen, [{ path: '/api/v1/notes', token: 'Bearer ' + token, key: 'key', cookie: undefined }]);

  const auth = { Cookie: headers.Cookie };
  await t.test('HEAD matches GET metadata without Origin or a response body', async () => {
    const get = await fetch(url + '/a', { headers: auth });
    const head = await fetch(url + '/a', { headers: auth, method: 'HEAD' });
    assert.equal(get.status, 200);
    assert.equal(head.status, get.status);
    for (const name of ['etag', 'content-type', 'cache-control']) {
      assert.equal(head.headers.get(name), get.headers.get(name));
    }
    assert.equal(await head.text(), '');
    assert.equal((await fetch(url + '/a', { method: 'HEAD' })).status, 401);
    const missingHead = await fetch(url + '/missing', { headers: auth, method: 'HEAD' });
    assert.equal(missingHead.status, 404);
    assert.equal(await missingHead.text(), '');
  });

  const missing = () => fetch(url + '/missing', { headers: auth });
  const safe = {
    type: 'about:blank',
    title: 'Not Found',
    status: 404,
    code: 'NOTE_NOT_FOUND',
    errors: [{ field: 'title', code: 'NotBlank' }]
  };
  await t.test('only public problem fields survive at the byte limit', async () => {
    const body = JSON.stringify({
      ...safe,
      detail: 'private',
      instance: '/internal',
      extra: true,
      errors: [{ ...safe.errors[0], message: 'private' }]
    });
    problemBody = body.padEnd(4096);
    const result = await missing();
    assert.equal(result.status, 404);
    assert.match(result.headers.get('content-type'), /^application\/problem\+json/);
    assert.deepEqual(await result.json(), safe);
  });

  await t.test('oversized and malformed upstream problems keep the status with an empty body', async () => {
    const body = JSON.stringify({ ...safe, detail: '한' });
    for (const candidate of [
      body.padEnd(4097 - (Buffer.byteLength(body) - body.length)),
      '{',
      'null',
      JSON.stringify({ ...safe, status: 409 }),
      JSON.stringify({ ...safe, title: 7 }),
      JSON.stringify({ ...safe, errors: [{ field: 7 }] }),
      JSON.stringify({ ...safe, errors: {} })
    ]) {
      problemBody = candidate;
      const result = await missing();
      assert.equal(result.status, 404);
      assert.equal(result.headers.has('content-type'), false);
      assert.equal(await result.text(), '');
    }
    problemBody = body;
    problemType = 'application/problem+json-invalid';
    assert.equal(await (await missing()).text(), '');
  });

  await t.test('rejects invalid input before calling Spring', async () => {
    const count = seen.length;
    for (const body of ['{', '{"title":123}', '{"title":"x","extra":1}', '{"title":" "}']) {
      assert.equal((await post({}, body)).status, 400);
    }
    assert.equal(seen.length, count);
  });
  await t.test('rejects malformed success bodies and nested contract violations', async () => {
    for (const path of ['notes/invalid', 'organizations', 'report-jobs/broken']) {
      const response = await fetch(app.origin + '/api/v1/' + path, { headers: auth });
      assert.equal(response.status, 502, path);
      assert.equal(await response.text(), '');
    }
  });

  const credentials = JSON.stringify({ username: 'member1', password: crypto.randomUUID() });
  const login = () => fetch(app.origin + '/api/v1/session', { method: 'POST', headers, body: credentials });
  const session = await login();
  assert.equal(session.status, 204);
  assert.match(session.headers.get('set-cookie'), /; Max-Age=120(?:;|$)/);
  for (const invalid of [undefined, 0, -1, 1.5, '120']) {
    expiresIn = invalid;
    const rejected = await login();
    assert.equal(rejected.status, 502);
    assert.equal(rejected.headers.has('set-cookie'), false);
  }

  const register = (extra) =>
    fetch(app.origin + '/api/v1/accounts', {
      method: 'POST',
      headers: { ...headers, 'X-Workflow-Client-IP': '192.0.2.15', ...extra },
      body: credentials
    });
  assert.equal((await register({})).status, 201);
  process.env.WORKFLOW_TRUSTED_IP_HEADER = 'X-Test-Client';
  assert.equal((await register({})).status, 400);
  assert.equal((await register({ 'X-Test-Client': '192.0.2.8' })).status, 201);
  assert.equal((await register({ 'X-Test-Client': 'fe80::1%en0' })).status, 400);
  assert.equal((await register({ 'X-Test-Client': '2001:0db8::1' })).status, 201);
  assert.deepEqual(addresses, [undefined, '192.0.2.8', '2001:db8::1']);
});
