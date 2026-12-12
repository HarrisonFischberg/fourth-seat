import test from 'node:test';
import assert from 'node:assert/strict';
import { projectAtlas } from '../src/domain/atlas.ts';
import { venueDistanceKm } from '../src/domain/discovery.ts';

const center = { lat: 0, lon: 0 };
const degree = 180 / (Math.PI * 6371);
const point = (id, east, north) => ({ id, lat: north * degree, lon: east * degree });
function near(value, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} ≠ ${expected}`);
}

test('one scale for both axes, north up, 26px margin and inclusive circular range', () => {
  const venues = [
    point('N', 0, 5),
    point('E', 5, 0),
    point('S', 0, -5),
    point('W', -5, 0),
    point('C', 0, 0),
    point('outside', 4, 4),
    point('far', 5.01, 0),
  ];
  const { cx, cy, pixelsPerKm, pins } = projectAtlas(center, venues, 452, 352, 5);
  assert.deepEqual([cx, cy, pixelsPerKm], [226, 176, 30]);
  assert.deepEqual(
    pins.map((pin) => pin.ids),
    [['C'], ['E'], ['N'], ['S'], ['W']],
  );
  const positions = [
    [226, 176],
    [376, 176],
    [226, 26],
    [226, 326],
    [76, 176],
  ];
  pins.forEach(({ x, y }, i) => {
    near(x, positions[i][0]);
    near(y, positions[i][1]);
  });
  const narrow = projectAtlas(center, [point('E', 5, 0)], 252, 500, 5);
  near(narrow.pins[0].x, 226);
});

test('crosses the date line in both directions without wrapping the long way', () => {
  for (const sign of [1, -1]) {
    const origin = { lat: 54, lon: 179.98 * sign };
    const other = { id: 'shop', lat: 54.005, lon: -179.98 * sign };
    const {
      pins: [pin],
      cx,
      cy,
      pixelsPerKm,
    } = projectAtlas(origin, [other], 480, 320, 4);
    assert.equal(Math.sign(pin.x - cx), sign);
    assert.ok(pin.y < cy);
    near(Math.hypot(pin.x - cx, pin.y - cy) / pixelsPerKm, venueDistanceKm(origin, other));
  }
});

test('polar projections keep the center fixed and local distances finite', () => {
  for (const sign of [1, -1]) {
    const origin = { lat: 90 * sign, lon: 0 };
    const shop = { id: 'outer', lat: 89.99 * sign, lon: 90 };
    const { pins, cx, cy, pixelsPerKm } = projectAtlas(
      origin,
      [{ id: 'center', lat: origin.lat, lon: -123 }, shop],
      420,
      420,
      2,
    );
    assert.deepEqual(pins[0], { x: cx, y: cy, ids: ['center'] });
    near(Math.hypot(pins[1].x - cx, pins[1].y - cy) / pixelsPerKm, venueDistanceKm(origin, shop));
  }
});

test('merging a pair can move its centroid into an earlier cluster', () => {
  // 100px/km. A and B are separated vertically. C is nearest to B.
  // Their new center overlaps A, so one pass without a recheck is insufficient.
  const venues = [point('a', 0, 0), point('b', 0, 0.51), point('c', 0.49, 0.48)];
  const { pins } = projectAtlas(center, venues, 452, 452, 2);
  assert.deepEqual(
    pins.map((p) => p.ids),
    [['a', 'b', 'c']],
  );
  near(pins[0].x, 226 + 49 / 3, 1e-4);
  near(pins[0].y, 193, 1e-4);
});

test('1000 mixed and repeated venues stay stable, selectable, and free of overlapping targets', () => {
  const input = Object.freeze(
    Array.from({ length: 1000 }, (_, i) =>
      Object.freeze(
        point('shop-' + i, i % 3 ? ((i * 37) % 139) / 10 - 7 : 0, i % 3 ? ((i * 53) % 137) / 10 - 7 : 0),
      ),
    ),
  );
  const atlas = projectAtlas(center, input, 900, 720, 10);
  assert.deepEqual(atlas, projectAtlas(center, [...input].reverse(), 900, 720, 10));
  const { pins } = atlas;
  assert.ok(pins.length > 20);
  assert.deepEqual(pins.flatMap((p) => p.ids).sort(), input.map((v) => v.id).sort());
  for (const [i, p] of pins.entries()) {
    assert.deepEqual(p.ids, [...p.ids].sort());
    assert.ok(p.x >= 26 && p.x <= 874 && p.y >= 26 && p.y <= 694);
    for (const q of pins.slice(i + 1)) {
      assert.ok(Math.abs(p.x - q.x) >= 50 || Math.abs(p.y - q.y) >= 50);
    }
  }
});

test('empty and unmeasured map states and invalid geometry', () => {
  assert.deepEqual(projectAtlas(center, [], 300, 400, 2), {
    cx: 150,
    cy: 200,
    pixelsPerKm: 62,
    pins: [],
  });
  assert.deepEqual(projectAtlas(center, [point('a', 0, 0)], 52, 90, 1).pins, []);
  for (const bad of [0, -1, Infinity, NaN]) {
    assert.throws(() => projectAtlas(center, [], 200, 300, bad), RangeError);
  }
  assert.throws(() => projectAtlas(center, [], Infinity, 300, 1), RangeError);
  assert.throws(() => projectAtlas({ lat: 91, lon: 0 }, [], 300, 300, 1), RangeError);
  assert.throws(() => projectAtlas(center, [{ id: 'bad', lat: 12, lon: NaN }], 300, 300, 1), RangeError);
});
