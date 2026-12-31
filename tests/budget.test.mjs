import assert from 'node:assert/strict';
import test from 'node:test';
import { enforce } from '../tools/budget.mjs';

test('resource limits reject missing samples and report excess bytes', () => {
  enforce({ bytes: 10 }, { bytes: 10 });
  assert.throws(() => enforce({ bytes: 11 }, { bytes: 10 }), /bytes measured=11 limit=10 excess=1/);
  assert.throws(() => enforce({}, { lcp: 2500 }), /lcp measured=undefined/);
});
