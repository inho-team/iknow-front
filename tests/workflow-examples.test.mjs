import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLatestRequest,
  createSaveAttempt,
  readOrStartReport,
  updateNote
} from '../apps/example/examples/workflows.mts';

test('a save retry reuses both the original body and the same idempotency key', async () => {
  const draft = { title: 'Original draft' };
  const saves = [];
  const request = async (path, options) => {
    assert.equal(path, '/api/v1/notes');
    assert.equal(options.method, 'POST');
    saves.push({ body: options.body, key: new Headers(options.headers).get('Idempotency-Key') });
    if (saves.length === 1) throw new TypeError('Response lost');
    return Response.json({ id: '1', title: JSON.parse(options.body).title }, { status: 201 });
  };
  const save = createSaveAttempt(draft, request);
  await assert.rejects(save(), /Response lost/);
  draft.title = 'New edit';

  assert.deepEqual(await save(), { id: '1', title: 'Original draft' });
  assert.ok(saves[0].key);
  assert.deepEqual(saves[0], saves[1]);
  assert.deepEqual(await createSaveAttempt(draft, request)(), { id: '1', title: 'New edit' });
  assert.notEqual(saves[2].key, saves[1].key);
});

test('an edit conflict keeps the draft and reads the current server version', async () => {
  const draft = { id: '1', title: 'Local edit', etag: '"v1"' };
  const methods = [];
  const outcome = await updateNote(draft, async (path, options) => {
    assert.equal(path, '/api/v1/notes/1');
    methods.push(options.method);
    if (options.method === 'PATCH') {
      assert.equal(new Headers(options.headers).get('If-Match'), '"v1"');
      assert.deepEqual(JSON.parse(options.body), { title: 'Local edit' });
      draft.title = 'New unsaved edit';
      return new Response(null, { status: 412 });
    }
    assert.equal(options.cache, 'no-store');
    return Response.json({ id: '1', title: 'Server edit' }, { headers: { ETag: '"v2"' } });
  });

  assert.deepEqual(methods, ['PATCH', 'GET']);
  assert.deepEqual(outcome, {
    kind: 'conflict',
    draft: { id: '1', title: 'Local edit', etag: '"v1"' },
    latest: { id: '1', title: 'Server edit', etag: '"v2"' }
  });
});

test('only the current request updates the view, even if a canceled request later resolves', async () => {
  const pending = [];
  const values = [];
  const errors = [];
  const latest = createLatestRequest(
    (input, signal) => {
      const result = Promise.withResolvers();
      pending.push({ input, signal, ...result });
      return result.promise;
    },
    (value) => values.push(value),
    (error) => errors.push(error)
  );

  const first = latest.run('a');
  const second = latest.run('b');
  const third = latest.run('a');
  assert.deepEqual(
    pending.map(({ input, signal }) => [input, signal.aborted]),
    [
      ['a', true],
      ['b', true],
      ['a', false]
    ]
  );
  pending[2].resolve('new a');
  await third;
  pending[1].reject(new Error('Stale failure'));
  pending[0].resolve('old a');
  await Promise.all([first, second]);

  const canceled = latest.run('c');
  latest.cancel();
  assert.equal(pending[3].signal.aborted, true);
  pending[3].resolve('canceled');
  await canceled;
  assert.deepEqual(values, ['new a']);
  assert.deepEqual(errors, []);
});

test('after a reload, a report retries with the saved key and then reads the known job', async () => {
  const state = new Map();
  const storage = { getItem: (key) => state.get(key) ?? null, setItem: (key, value) => state.set(key, value) };
  const posts = [];
  const calls = [];
  const operationId = crypto.randomUUID();
  const request = async (path, options) => {
    calls.push([options.method, path]);
    if (options.method === 'GET') {
      if (calls.length === 3) return new Response(null, { status: 503 });
      return Response.json({ id: 'job-1', status: 'running' });
    }
    posts.push(new Headers(options.headers).get('Idempotency-Key'));
    assert.deepEqual(JSON.parse(options.body), { reportId: 'report-1' });
    if (posts.length === 1) throw new TypeError('Response lost');
    return Response.json({ id: 'job-1' }, { status: 202 });
  };
  const operation = { accountId: 'account-1', reportId: 'report-1', operationId, storage };
  await assert.rejects(readOrStartReport(operation, request), /Response lost/);
  await assert.rejects(readOrStartReport(operation, request), /HTTP 503/);
  const resumed = await readOrStartReport(operation, request);
  assert.deepEqual(posts, [operationId, operationId]);
  assert.deepEqual(resumed, { id: 'job-1', status: 'running' });
  assert.deepEqual(calls, [
    ['POST', '/api/v1/report-jobs'],
    ['POST', '/api/v1/report-jobs'],
    ['GET', '/api/v1/report-jobs/job-1'],
    ['GET', '/api/v1/report-jobs/job-1']
  ]);
});

for (const failure of ['read', 'write']) {
  test('report polling survives a storage ' + failure + ' failure', async () => {
    const storage = {
      getItem() {
        if (failure === 'read') throw new DOMException('blocked', 'SecurityError');
        return null;
      },
      setItem() {
        throw new DOMException('full', 'QuotaExceededError');
      }
    };
    const calls = [];
    const operation = { accountId: 'a', reportId: 'r', operationId: 'op', storage };
    const result = await readOrStartReport(operation, async (path, options) => {
      calls.push([options.method, path]);
      if (options.method === 'POST') assert.equal(options.headers['Idempotency-Key'], 'op');
      return Response.json({ id: 'job', status: 'running' });
    });
    assert.deepEqual(result, { id: 'job', status: 'running', storageUnavailable: true });
    assert.deepEqual(calls, [
      ['POST', '/api/v1/report-jobs'],
      ['GET', '/api/v1/report-jobs/job']
    ]);
  });
}
