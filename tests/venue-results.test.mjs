import test from 'node:test';
import assert from 'node:assert/strict';
import { venueResults } from '../src/domain/discovery.ts';
const anchor = { lat: 0, lon: 179.99 };
const store = (id, lon, area = 'north') => ({ id, name: 'Store ' + id, lat: 0, lon, area });
const a = store('A', -179.99),
  b = store('B', 179.98),
  far = store('Far', 179.7),
  other = store('Other', 179.99, 'other');
const criteria = {
  rangeKm: 5,
  bracket: 2,
  level: 'casual',
  style: 'social',
  from: 100,
  to: 200,
  favorites: ['A'],
};
const pod = (venue, fields = {}) => ({
  venue,
  id: venue.id,
  open: 1,
  confirmed: 2,
  style: 'social',
  level: 'casual',
  bracket: 2,
  start: new Date(110).toISOString(),
  end: new Date(150).toISOString(),
  ...fields,
});
const results = (games, filter = criteria, q = '') =>
  venueResults('north', anchor, [a, b, far, other], games, filter, q);
test('rank preferred stores across the date line and count seats after holds', () => {
  const rows = results([
    pod(b),
    pod(a),
    pod(far),
    pod(other),
    pod(a, { id: 'later', confirmed: 1, open: 3 }),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.venue.id, r.openSeats]),
    [
      ['A', 4],
      ['B', 1],
    ],
  );
  assert.deepEqual(
    rows[0].matches.map((m) => m.pod.id),
    ['A', 'later'],
  );
  assert.ok(rows[0].matches[0].reasons.includes('Preferred store'));
  assert.equal(results([pod(a), pod(b)], criteria, 'store b')[0].venue.id, 'B');
  assert.equal(
    results([pod(a), pod(b, { level: 'experienced' })], { ...criteria, favorites: ['B'] })[0].venue.id,
    'A',
  );
});
test('reject outdated venue locations, wrong time, area, style, bracket or invalid seat counts', () => {
  const rows = results([
    pod({ ...a, lon: 0 }),
    pod({ ...a, area: 'elsewhere' }),
    pod(a, { end: new Date(100).toISOString() }),
    pod(a, { start: new Date(200).toISOString(), end: new Date(250).toISOString() }),
    pod(a, { bracket: 3 }),
    pod(b, { style: 'theme' }),
    pod(a, { open: 3 }),
    pod(b, { open: 0 }),
    pod(other),
  ]);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.openSeats === 0));
});
test('last teaching seat requires the explicit teacher role used by fs_seat', () => {
  for (const role of ['teacher', 'learner', 'either']) {
    const rows = results([pod(a, { style: 'teaching' })], {
      ...criteria,
      style: 'teaching',
      teaching: role,
    });
    assert.equal(rows[0].openSeats, role === 'teacher' ? 1 : 0);
  }
});
