import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuard } from '../apps/example/features/workflows/guard.ts';

test('retry only reads, isolate failures, probe once and recover', async () => {
  let now = 0;
  const run = createGuard(() => now);
  const signal = new AbortController().signal;
  let calls = 0;
  const down = async () => {
    calls++;
    return new Response(null, { status: 503 });
  };
  const up = async () => new Response('ok');
  const send = (key, method, call) => run(key, method, signal, call);
  await send('notes', 'GET', down);
  assert.equal(calls, 2);
  for (let i = 0; i < 4; i++) await send('notes', 'POST', down);
  assert.equal(calls, 6);
  assert.equal((await send('notes', 'GET', up)).status, 503);
  assert.equal((await send('session', 'GET', up)).status, 200);
  now += 11000;
  const probe = send('notes', 'GET', up);
  assert.equal((await send('notes', 'GET', up)).status, 503);
  assert.equal((await probe).status, 200);
  assert.equal((await send('notes', 'GET', up)).status, 200);
  let retries = 0;
  await send('notes', 'GET', async () => {
    retries++;
    return new Response(null, { status: 429 });
  });
  assert.equal(retries, 1);
});

test('limits active requests per resource and honors retry delays and cancellation', async () => {
  const run = createGuard();
  const controller = new AbortController();
  const pending = Promise.withResolvers();
  const active = Array.from({ length: 32 }, () => run('notes', 'GET', controller.signal, () => pending.promise));
  const up = async () => new Response(null);
  assert.equal((await run('notes', 'GET', controller.signal, up)).status, 503);
  assert.equal((await run('organizations', 'GET', controller.signal, up)).status, 200);
  pending.resolve(new Response(null));
  await Promise.all(active);
  let calls = 0;
  const busy = async () => {
    calls++;
    return new Response(null, { status: 503, headers: { 'Retry-After': '2' } });
  };
  await run('notes', 'GET', controller.signal, busy);
  controller.abort();
  await run('notes', 'GET', controller.signal, busy);
  assert.equal(calls, 1);
});
