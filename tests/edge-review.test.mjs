import test from 'node:test';
import assert from 'node:assert/strict';
import { updateNote } from '../apps/example/examples/workflows.mts';
import { readBffJson } from '../packages/core/dist/browser.js';

for (const conflict of [false, true]) {
  test('rejects another note after ' + (conflict ? '412' : 'PATCH'), async () => {
    const request = async (_, options) =>
      conflict && options.method === 'PATCH'
        ? new Response(null, { status: 412 })
        : Response.json({ id: 'B', title: 'other' }, { headers: { ETag: '"2"' } });
    await assert.rejects(updateNote({ id: 'A', title: 'draft', etag: '"1"' }, request), /note ID/i);
  });
}

for (const cancel of [true, false]) {
  test('problem body preserves ' + (cancel ? 'caller cancellation' : 'timeout'), async () => {
    const controller = new AbortController();
    const reason = new Error('replaced');
    let timer;
    const request = async (_, { signal }) =>
      new Response(
        new ReadableStream({
          start(stream) {
            signal.addEventListener('abort', () => stream.error(signal.reason), { once: true });
            timer = setTimeout(() => (cancel ? controller.abort(reason) : stream.close()), cancel ? 5 : 500);
          }
        }),
        { status: 422, headers: { 'Content-Type': 'application/problem+json' } }
      );
    try {
      await assert.rejects(
        readBffJson('/api/v1/items', (x) => x, request, { signal: controller.signal, timeoutMs: cancel ? 1000 : 20 }),
        (error) => (cancel ? error === reason : error.code === 'BFF_TIMEOUT')
      );
    } finally {
      clearTimeout(timer);
    }
  });
}
