import assert from 'node:assert/strict';
import test from 'node:test';
import { BffError, readBffResult, ok, err, settled } from '../packages/core/dist/browser.js';
import {
  newIdempotencyKey,
  parseIdempotencyKey,
  parseJobId,
  parseNoteId,
  parseOrganizationId,
  parseStrongETag
} from '../packages/core/dist/ids.js';

test('settling a request keeps either decoded data or the original BFF error', async () => {
  const read = (request, options) => readBffResult('/api/v1/test', (body) => body.value, request, options);
  const success = await read(async () => Response.json({ value: 123 }));
  assert.deepEqual(success, ok(123));
  assert.deepEqual(settled(success), { status: 'success', data: 123 });
  const failure = await read(async () => new Response(null, { status: 403 }));
  assert.equal(failure.error.status, 403);
  assert.equal(failure.error.code, 'BFF_HTTP');
  assert.deepEqual(failure, err(failure.error));
  assert.deepEqual(settled(failure), { status: 'error', error: failure.error });
  const reason = new BffError('BFF_TIMEOUT', 'cancel');
  await assert.rejects(read(fetch, { signal: AbortSignal.abort(reason) }), (error) => error === reason);
  assert.equal(
    (
      await read(async () => {
        throw new Error();
      })
    ).error.code,
    'BFF_NETWORK'
  );
});

test('identifiers reject invalid path segments, UUIDs, weak tags and oversized keys', () => {
  assert.equal(parseOrganizationId(crypto.randomUUID()).ok, true);
  assert.equal(parseOrganizationId('-'.repeat(36)).ok, false);
  for (const parse of [parseNoteId, parseJobId, parseIdempotencyKey]) {
    assert.equal(parse('a_B-2').ok, true);
    for (const value of ['', '../path', 'x'.repeat(129), null]) assert.equal(parse(value).ok, false);
  }
  assert.equal(parseStrongETag('W/"1"').ok, false);
  assert.equal(parseStrongETag('"1"').ok, true);
  assert.equal(parseIdempotencyKey(newIdempotencyKey()).ok, true);
});
