import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { listen, startExampleServer } from './support/example-server.mjs';

test('Next SSR and the BFF report readiness independently of liveness', async (t) => {
  let ready = true;
  let waitForReady;
  let probeStarted;
  const requests = [];
  const requestIds = [];
  const upstream = await listen(
    createServer(async (req, res) => {
      requests.push(req.url);
      requestIds.push(req.headers['x-request-id']);
      if (req.url === '/ready' && waitForReady) {
        probeStarted?.resolve();
        await waitForReady;
      }
      const available = req.url === '/health' || ready;
      res.writeHead(available ? 200 : 503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: available ? 'ok' : 'unavailable' }));
    })
  );
  t.after(() => {
    delete process.env.API_HEALTH_MODE;
    delete process.env.API_ORIGIN;
  });
  delete process.env.API_HEALTH_MODE;
  process.env.API_ORIGIN = upstream.origin;
  t.after(upstream.close);
  const { origin, close } = await startExampleServer();
  t.after(close);

  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(page.headers.get('x-powered-by'), null);
  assert.deepEqual(requests, ['/ready']);
  assert.match(await page.text(), /API 상태가 정상입니다/);

  const url = origin + '/api/v1/health';
  const available = await fetch(url);
  assert.equal(available.status, 200);
  assert.deepEqual(await available.json(), { online: true });
  assert.match(available.headers.get('cache-control'), /no-store/);
  assert.equal(available.headers.get('x-request-id'), requestIds.at(-1));
  assert.match(requestIds.at(-1), /^[0-9a-f-]{36}$/);
  const spoofed = await fetch(url, { headers: { 'X-Request-Id': 'browser-id' } });
  assert.notEqual(requestIds.at(-1), 'browser-id');
  assert.equal(spoofed.headers.get('x-request-id'), requestIds.at(-1));
  requests.pop();

  ready = false;
  const unavailable = await fetch(url);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { online: false });
  assert.match(unavailable.headers.get('cache-control'), /no-store/);
  const unavailablePage = await fetch(origin);
  assert.equal(unavailablePage.status, 200);
  assert.match(await unavailablePage.text(), /API의 정상 상태를 확인할 수 없습니다/);

  process.env.API_HEALTH_MODE = 'liveness';
  const legacy = await fetch(url);
  assert.equal(legacy.status, 200);
  assert.deepEqual(await legacy.json(), { online: true });
  assert.match(await (await fetch(origin)).text(), /API 상태가 정상입니다/);

  process.env.API_HEALTH_MODE = 'readiness';
  ready = true;
  const recovered = await fetch(url);
  assert.equal(recovered.status, 200);
  assert.deepEqual(await recovered.json(), { online: true });

  process.env.API_HEALTH_MODE = 'invalid';
  const misconfigured = await fetch(url);
  assert.equal(misconfigured.status, 503);
  assert.deepEqual(await misconfigured.json(), { online: false });

  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  const missing = await fetch(origin + '/missing-page');
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /페이지를 찾을 수 없습니다/);
  assert.deepEqual(requests, ['/ready', '/ready', '/ready', '/ready', '/health', '/health', '/ready']);

  process.env.API_HEALTH_MODE = 'readiness';
  const upstreamGate = Promise.withResolvers();
  waitForReady = upstreamGate.promise;
  try {
    const streamedPage = await fetch(origin, { signal: AbortSignal.timeout(2500) });
    const body = streamedPage.body.getReader();
    const decoder = new TextDecoder();
    let html = '';
    while (!html.includes('API의 응답을 기다리고 있습니다.')) {
      const { value, done } = await body.read();
      assert.equal(done, false, 'Expected the pending status before the upstream responded');
      html += decoder.decode(value, { stream: true });
    }
    assert.match(html, /<h1>서비스 상태<\/h1>/);
    assert.doesNotMatch(html, /API 상태가 정상입니다/);
    upstreamGate.resolve();
    while (true) {
      const { value, done } = await body.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
    }
    assert.match(html, /API 상태가 정상입니다/);
  } finally {
    upstreamGate.resolve();
  }

  for (const online of [true, false]) {
    await t.test('overlapping SSR and API requests share one readiness check: ' + online, async () => {
      ready = online;
      const start = requests.length;
      const gate = Promise.withResolvers();
      waitForReady = gate.promise;
      try {
        const responses = Promise.all(
          Array.from({ length: 16 }, () => fetch(url, { headers: { 'X-Request-Id': 'browser-id' } }))
        );
        // The streamed shell can arrive while the Spring response is still held.
        const shell = await fetch(origin, { signal: AbortSignal.timeout(2500) });
        await new Promise((resolve) => setTimeout(resolve, 250));
        gate.resolve();
        const batch = await responses;
        const html = await shell.text();
        assert.match(html, online ? /API 상태가 정상입니다/ : /API의 정상 상태를 확인할 수 없습니다/);
        assert.deepEqual(requests.slice(start), ['/ready']);
        const probeId = requestIds.at(-1);
        assert.match(probeId, /^[0-9a-f-]{36}$/);
        for (const response of batch) {
          assert.equal(response.status, online ? 200 : 503);
          assert.deepEqual(await response.json(), { online });
          assert.match(response.headers.get('cache-control'), /no-store/);
          assert.equal(response.headers.get('x-request-id'), probeId);
        }
      } finally {
        gate.resolve();
        waitForReady = undefined;
      }
    });
  }
  ready = true;
  const beforeRetry = requests.length;
  const failedId = requestIds.at(-1);
  const retry = await fetch(url);
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), { online: true });
  assert.notEqual(retry.headers.get('x-request-id'), failedId);
  assert.deepEqual(requests.slice(beforeRetry), ['/ready']);

  await t.test('a pending readiness check cannot mask a mode or origin change', async () => {
    const other = await listen(
      createServer((req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"ok"}');
      })
    );
    const gate = Promise.withResolvers();
    probeStarted = Promise.withResolvers();
    waitForReady = gate.promise;
    ready = false;
    const pending = fetch(url);
    try {
      await Promise.race([probeStarted.promise, pending.then(() => assert.fail('Expected a new probe'))]);
      process.env.API_HEALTH_MODE = 'liveness';
      const live = await fetch(url, { signal: AbortSignal.timeout(2000) });
      assert.equal(live.status, 200);
      assert.equal(requests.at(-1), '/health');
      process.env.API_HEALTH_MODE = 'readiness';
      process.env.API_ORIGIN = other.origin;
      const changed = await fetch(url, { signal: AbortSignal.timeout(2000) });
      assert.equal(changed.status, 200);
      assert.notEqual(changed.headers.get('x-request-id'), live.headers.get('x-request-id'));
    } finally {
      gate.resolve();
      process.env.API_HEALTH_MODE = 'readiness';
      process.env.API_ORIGIN = upstream.origin;
      await other.close();
    }
    assert.equal((await pending).status, 503);
  });
});
