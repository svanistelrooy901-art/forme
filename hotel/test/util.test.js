import test from 'node:test';
import assert from 'node:assert/strict';
import { validateStay } from '../functions/_lib/util.js';

test('valid stay lists each night', () => {
  const s = validateStay('2026-12-10', '2026-12-12', { today: '2026-12-01' });
  assert.equal(s.nights, 2);
  assert.deepEqual(s.dates, ['2026-12-10', '2026-12-11']);
});
test('rejects past, reversed, bad and too-long stays', () => {
  const o = { today: '2026-12-01' };
  assert.ok(validateStay('2026-11-30', '2026-12-02', o).error);
  assert.ok(validateStay('2026-12-05', '2026-12-05', o).error);
  assert.ok(validateStay('2026-02-31', '2026-03-02', o).error);
  assert.ok(validateStay('2026-12-05', '2027-02-05', o).error);
});
