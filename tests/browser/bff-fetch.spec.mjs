import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { test, expect } from '@playwright/test';

const script = buildSync({
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'bff',
  stdin: { resolveDir: resolve('apps/example'), contents: `export * from '@inho-team/iknow-front/browser';` }
}).outputFiles[0].text;

let server;
let origin;

test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end('<!doctype html><html lang="ko"><title>BFF</title><script src="/core.js"></script></html>');
    }
    if (request.url === '/core.js') return response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(script);
    if (request.url === '/api/v1/stream') {
      response.writeHead(200, { 'Content-Type': 'text/plain' });
      response.write('first');
      setTimeout(() => response.end('last'), 1500);
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    response.writeHead(201, { 'Content-Type': 'application/json', 'X-Request-Id': 'upload-1' });
    response.end(JSON.stringify({ headers: request.headers, body: Buffer.concat(chunks).toString() }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test('the transport uploads FormData and exposes response headers', async ({ page }) => {
  await page.goto(origin);
  const results = await page.evaluate(async () => {
    const send = window.bff.createBffFetch();
    const init = () => {
      const body = new FormData();
      body.set('title', '보고서');
      body.set('file', new File(['file content'], 'a.txt', { type: 'text/plain' }));
      return { method: 'POST', headers: { 'X-Requested-By': 'web' }, body };
    };
    const url = new URL('/api/v1/files', location.origin);
    const inputs = [['/api/v1/files', init()], [url, init()], [new Request(url, init())]];
    return Promise.all(
      inputs.map(async (input) => {
        const response = await send(...input);
        const id = response.headers.get('X-Request-Id');
        return { status: response.status, id, unread: !response.bodyUsed, seen: await response.json() };
      })
    );
  });
  expect(results).toHaveLength(3);
  for (const { status, id, unread, seen } of results) {
    expect([status, id, unread]).toEqual([201, 'upload-1', true]);
    expect(seen.headers['x-requested-by']).toBe('web');
    expect(seen.headers['content-type']).toMatch(/^multipart\/form-data; ?boundary=/);
    expect(seen.body).toContain('보고서');
    expect(seen.body).toMatch(/filename="a.txt"[\s\S]*file content/);
  }
});

test('the transport separates time limits, cancellation and foreign origins', async ({ page }) => {
  await page.goto(origin);
  const result = await page.evaluate(async () => {
    const { createBffFetch } = window.bff;
    const read = async (options) => (await createBffFetch(options)(new Request('/api/v1/stream'))).text();
    const name = (error) => `${error.name}: ${error.message}`;
    const reason = new Error('replaced');
    const cancel = async (path, whileReading) => {
      const controller = new AbortController();
      const pending = createBffFetch()(path, { signal: controller.signal });
      const body = whileReading ? (await pending).text() : pending;
      controller.abort(reason);
      return body.catch((error) => (error === reason ? 'reason' : error.name));
    };
    const [open, limited, other, waiting, reading] = await Promise.all([
      read({ timeoutMs: 1000, timeoutUntil: 'headers' }),
      read({ timeoutMs: 1000 }).catch(name),
      createBffFetch()(new Request('https://example.com/api/v1/files')).catch(name),
      cancel('/api/v1/stream', false),
      cancel('/api/v1/stream', true)
    ]);
    return { open, limited, other, waiting, reading };
  });
  expect(result.open).toBe('firstlast');
  // Browsers may replace the abort reason once the body is being read.
  expect(result.limited).toMatch(/^(?:Abort|Timeout)Error/);
  expect(result.waiting).toBe('reason');
  expect(result.reading).toMatch(/^(?:AbortError|reason)$/);
  expect(result.other).toContain('BFF_PATH');
});
