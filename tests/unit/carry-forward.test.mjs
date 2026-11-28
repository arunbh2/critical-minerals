import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carryForward } from '../../tools/fetch-lib.js';

const prev = { checkedAt: '2026-11-17T00:00:00Z', results: [
  { source: 'a', status: 200, textLength: 5000, checks: [{ claim: 'c1', found: ['x'], missing: [] }] },
  { source: 'b', status: 200, textLength: 5000, checks: [{ claim: 'c2', found: ['y'], missing: [] }] },
] };

test('an unreadable source keeps its last successful reading, marked as carried forward', () => {
  const cur = { checkedAt: '2026-11-28T00:00:00Z', results: [
    { source: 'a', status: 403, textLength: 0, checks: [{ claim: 'c1', found: [], missing: ['x'] }] },
    { source: 'b', status: 200, textLength: 5000, checks: [{ claim: 'c2', found: [], missing: ['y'] }] },
  ] };
  const m = carryForward(prev, cur);
  assert.deepEqual(m.results[0].checks[0].found, ['x']);
  assert.equal(m.results[0].carriedForwardFrom, '2026-11-17T00:00:00Z');
  // A source that was read and no longer has the term is NOT carried forward.
  assert.deepEqual(m.results[1].checks[0].found, []);
  assert.equal(m.results[1].carriedForwardFrom, undefined);
});

test('carry-forward stops after the limit', () => {
  const cur = { checkedAt: '2027-03-30T00:00:00Z', results: [{ source: 'a', status: 403, textLength: 0, checks: [{ claim: 'c1', found: [], missing: ['x'] }] }] };
  const m = carryForward(prev, cur, 90);
  assert.deepEqual(m.results[0].checks[0].found, []);
  assert.ok(m.results[0].carryForwardExpired);
});
