import test from 'node:test';
import assert from 'node:assert/strict';
import { discover, levels, styles, venueDistanceKm } from '../src/domain/discovery.ts';
import { reconcileDeck, resolveDeckConflict } from '../src/domain/decks.ts';
import { weeklyOccurrences, setRsvp } from '../src/domain/calendar.ts';
import { attestPlay } from '../src/domain/attendance.ts';

const game = { style: 'social', level: 'casual', bracket: 2 };
const pod = {
  ...game,
  id: 'north',
  venueId: 'hall',
  distanceKm: 3,
  startsAt: 10,
  endsAt: 22,
  confirmed: 3,
};
const prefs = { ...game, from: 10, to: 20, rangeKm: 5, favorites: ['hall'] };

test('each style, experience and bracket combination preserves the requested criteria', () => {
  assert.deepEqual(levels, ['learning', 'casual', 'experienced', 'competitive']);
  assert.deepEqual(styles, [
    'social',
    'battlecruiser',
    'focused',
    'cedh',
    'teaching',
    'precon',
    'theme',
  ]);
  for (const style of styles)
    for (const level of levels)
      for (const bracket of [1, 2, 3, 4, 5]) {
        const intent = { style, level, bracket };
        const candidate = { ...pod, ...intent, hasTeacher: true };
        const result = discover([candidate, { ...candidate, bracket: bracket === 1 ? 2 : 1 }], {
          ...prefs,
          ...intent,
        });
        assert.equal(result.length, 1);
        assert.equal(result[0].pod, candidate);
        assert.equal(result[0].openSeats, 1);
        assert.ok(result[0].reasons.includes('Bracket ' + bracket));
        assert.ok(result[0].reasons.includes('3 km to venue'));
        assert.ok(result[0].reasons.includes('Preferred store'));
      }
});

test('range, holds, time, style and safety filters never silently expand', () => {
  const excluded = [
    { distanceKm: 5.01 },
    { distanceKm: -1 },
    { distanceKm: NaN },
    { held: 1 },
    { confirmed: 4 },
    { confirmed: 1.1 },
    { confirmed: -1 },
    { held: -1 },
    { endsAt: 10 },
    { startsAt: 20 },
    { startsAt: NaN },
    { style: 'focused' },
    { blocked: true },
    { hidden: true },
    { cancelled: true },
  ];
  for (const input of excluded)
    assert.deepEqual(discover([{ ...pod, ...input }], prefs), [], JSON.stringify(input));
  assert.equal(discover([{ ...pod, distanceKm: 5, startsAt: 19 }], prefs).length, 1);
  assert.equal(discover([{ ...pod, startsAt: 9, endsAt: 11 }], prefs).length, 1);
  assert.deepEqual(discover([pod], { ...prefs, rangeKm: NaN }), []);
  assert.deepEqual(discover([pod], { ...prefs, from: prefs.to }), []);
});

test('stable ranking prefers experience, favorite, confirmations, time then id', () => {
  const pods = [
    { ...pod, id: 'E', level: 'learning' },
    { ...pod, id: 'D', venueId: 'other' },
    { ...pod, id: 'C', confirmed: 2 },
    { ...pod, id: 'B', startsAt: 15 },
    { ...pod, id: 'A2' },
    { ...pod, id: 'A1' },
  ];
  assert.deepEqual(
    discover(pods, prefs).map((m) => m.pod.id),
    ['A1', 'A2', 'B', 'C', 'D', 'E'],
  );
  assert.equal(pods[0].id, 'E');
});

test('teaching games reserve room for a willing teacher', () => {
  const table = { ...pod, style: 'teaching' };
  const learner = { ...prefs, style: 'teaching', teaching: 'learner' };
  assert.deepEqual(discover([table], learner), []);
  assert.equal(discover([{ ...table, confirmed: 2 }], learner).length, 1);
  assert.equal(discover([{ ...table, hasTeacher: true }], learner).length, 1);
  assert.equal(discover([table], { ...learner, teaching: 'teacher' }).length, 1);
});

test('venue distance works across the date line and rejects invalid coordinates', () => {
  const origin = { lat: 0, lon: 179.99 };
  assert.equal(venueDistanceKm(origin, origin), 0);
  assert.ok(Math.abs(venueDistanceKm(origin, { lat: 0, lon: -179.99 }) - 2.224) < 0.002);
  assert.throws(() => venueDistanceKm(origin, { lat: 91, lon: 0 }), RangeError);
});

const key = { id: 'red', ownerId: 'alice' };
const remote = { ...key, version: 3, nickname: 'Embers', bracket: 2 };
const edit = { ...key, action: 'edit', expectedVersion: 3, fields: { nickname: 'Ashes', bracket: 4 } };

test('deck changes preserve both drafts, recheck resolution and deduplicate retries', () => {
  const sync = (server) => reconcileDeck(edit, server, 'alice');
  assert.equal(sync(remote).status, 'write');
  const changed = { ...remote, version: 4, nickname: 'Fire' };
  const conflict = sync(changed);
  assert.deepEqual(conflict, { status: 'conflict', change: edit, remote: changed });
  assert.deepEqual(resolveDeckConflict(conflict, 'remote'), { status: 'synced', deck: changed });
  const rebased = resolveDeckConflict(conflict, 'local').change;
  assert.equal(rebased.expectedVersion, 4);
  assert.equal(reconcileDeck(rebased, { ...changed, version: 5 }, 'alice').status, 'conflict');
  assert.equal(sync({ ...remote, ...edit.fields, version: 5 }).status, 'synced');
});

test('remote deletion cannot become a stale update or an accidental account transfer', () => {
  assert.equal(reconcileDeck(edit, null, 'alice').status, 'deleted');
  const deletion = { ...key, action: 'delete', expectedVersion: 3 };
  assert.equal(reconcileDeck(deletion, null, 'alice').status, 'synced');
  assert.equal(reconcileDeck(deletion, { ...remote, version: 4 }, 'alice').status, 'conflict');
  assert.throws(() => reconcileDeck(edit, remote, 'bob'));
  assert.throws(() => reconcileDeck(edit, { ...remote, id: 'blue' }, 'alice'));
  assert.throws(() => reconcileDeck(edit, { ...remote, ownerId: 'bob' }, 'alice'));
  assert.throws(() => reconcileDeck({ ...edit, fields: { nickname: '', bracket: 4 } }, remote, 'alice'));
});

test('creating a deck never overwrites an unrelated existing record', () => {
  const create = { ...key, action: 'create', fields: edit.fields };
  assert.equal(reconcileDeck(create, null, 'alice').status, 'write');
  assert.equal(reconcileDeck(create, { ...remote, ...edit.fields }, 'alice').status, 'synced');
  const conflict = reconcileDeck(create, remote, 'alice');
  assert.equal(conflict.status, 'conflict');
  assert.throws(() => resolveDeckConflict(conflict, 'local'));
});

const series = {
  firstDate: '2026-03-06',
  localTime: '19:00',
  zone: 'America/Denver',
  durationMinutes: 150,
};
test('weekly 19:00 venue schedule retains local time on both sides of DST', () => {
  const spring = weeklyOccurrences(series, 2);
  const autumn = weeklyOccurrences({ ...series, firstDate: '2026-10-30' }, 2);
  assert.deepEqual(
    [...spring, ...autumn].map((d) => new Date(d.startsAt).toISOString()),
    [
      '2026-03-07T02:00:00.000Z',
      '2026-03-14T01:00:00.000Z',
      '2026-10-31T01:00:00.000Z',
      '2026-11-07T02:00:00.000Z',
    ],
  );
  assert.equal(spring[1].localDate, '2026-03-13');
  assert.equal(spring[1].endsAt - spring[1].startsAt, 150 * 60_000);
});

test('weekly date conversion handles fractional offsets, folds, gaps and invalid dates', () => {
  const instant = (overrides) =>
    new Date(weeklyOccurrences({ ...series, ...overrides }, 1)[0].startsAt).toISOString();
  assert.equal(instant({ zone: 'Asia/Kathmandu' }), '2026-03-06T13:15:00.000Z');
  assert.equal(instant({ localTime: '01:30', firstDate: '2026-11-01' }), '2026-11-01T07:30:00.000Z');
  assert.throws(() => instant({ firstDate: '2026-03-08', localTime: '02:30' }), /does not exist/);
  for (const input of [
    { firstDate: '2026-02-29' },
    { localTime: '24:00' },
    { zone: 'bad zone' },
    { durationMinutes: 0 },
  ]) {
    assert.throws(() => instant(input), RangeError);
  }
});

test('RSVP changes are isolated to the date and player, including retries', () => {
  const a = { playerId: 'a', occurrenceId: 'first' };
  const b = { ...a, playerId: 'b' };
  const later = { ...a, occurrenceId: 'second' };
  const list = setRsvp(setRsvp([b, later], a, true), a, true);
  assert.deepEqual(list, [b, later, a]);
  assert.deepEqual(setRsvp(list, later, false), [b, a]);
});

const initial = { confirmedIds: ['a', 'b', 'c', 'd'], playedIds: [], startsAt: 50 };
test('four distinct confirmed players attest once and only once', () => {
  let state = initial;
  for (const id of ['a', 'b', 'a', 'c', 'c']) {
    const result = attestPlay(state, id, 50);
    assert.equal(result.increment, 0);
    state = result.pod;
  }
  const last = attestPlay(state, 'd', 56);
  assert.equal(last.increment, 1);
  assert.equal(last.pod.countedAt, 56);
  assert.equal(attestPlay(last.pod, 'd', 57).increment, 0);
  assert.deepEqual(initial.playedIds, []);
});
test('canceled, premature, unconfirmed and incomplete pods cannot count', () => {
  assert.throws(() => attestPlay(initial, 'a', 49));
  assert.throws(() => attestPlay({ ...initial, cancelled: true }, 'a', 52));
  assert.throws(() => attestPlay(initial, 'outsider', 52));
  assert.throws(() => attestPlay({ ...initial, confirmedIds: ['a', 'b', 'c', 'c'] }, 'a', 52));
  assert.equal(attestPlay({ ...initial, playedIds: ['a', 'b', 'old-member'] }, 'c', 52).increment, 0);
});
