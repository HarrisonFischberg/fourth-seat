import test from 'node:test';
import assert from 'node:assert/strict';
import { canShareName, formatPlan, samePlan } from '../src/domain/sharePlan.ts';

const plan = {
  version: 4,
  serverTime: '2026-12-10T10:00:00.123456+00:00',
  start: '2026-12-12T02:00:00Z',
  end: '2026-12-12T05:00:00Z',
  venue: 'Practice Hall',
  address: '17 Example Lane, Sample Town',
  zone: 'America/Denver',
  players: [
    { position: 4, name: 'Rae' },
    { position: 1, name: 'Nico' },
    { position: 3, name: 'Tess' },
  ],
};

test('share text projects only public fields and explicitly selected names in seat order', () => {
  const extra = {
    ...plan,
    id: 'Private ID',
    chat: 'Private chat',
    email: 'private@example.test',
    lat: 4.112233,
    lon: -10.998877,
    players: plan.players.map((p) => ({ ...p, userId: 'Private player ID' })),
  };
  const anonymous = formatPlan(extra, []);
  assert.equal(anonymous, formatPlan(plan, []));
  assert.match(anonymous, /Practice Hall\n17 Example Lane, Sample Town/);
  assert.match(anonymous, /Fri, Dec 11, 2026\n7:00 PM.*10:00 PM/);
  assert.match(anonymous, /America\/Denver/);
  assert.doesNotMatch(
    anonymous,
    /Nico|Rae|Tess|Players|Private|email|2026-12-10|version|4.112233|10.998877/,
  );
  const names = formatPlan(extra, [4, 1]);
  assert.equal(names, anonymous + '\nPlayers · Nico, Rae');
  assert.match(formatPlan(plan, [3], true), /^Fourth Seat · Fictional demo plan\n/);
});

test('overnight dates use venue years even when submitted with a different offset', () => {
  const overnight = formatPlan(
    { ...plan, start: '2027-01-01T07:00:00+01:00', end: '2027-01-01T09:00:00+01:00' },
    [],
  );
  assert.match(overnight, /Dec 31, 2026\n11:00 PM.*\nFri, Jan 1, 2027\n1:00 AM/);
});

test('daylight fold distinguishes the repeated hour, spring gap skips the absent hour', () => {
  const early = { ...plan, serverTime: '2026-01-01T00:00Z' };
  const fold = formatPlan({ ...early, start: '2026-11-01T07:30Z', end: '2026-11-01T08:30Z' }, []);
  assert.match(fold, /1:30 AM (MDT|GMT-6).*1:30 AM (MST|GMT-7)/);
  const spring = formatPlan({ ...early, start: '2026-03-08T08:30Z', end: '2026-03-08T09:30Z' }, []);
  assert.match(spring, /1:30 AM (MST|GMT-7).*3:30 AM (MDT|GMT-6)/);
});

test('unsafe names can be omitted, never silently included or echoed in errors', () => {
  for (const name of ['Élodie', 'Sam Lee', '姜明', 'Māia', 'O’Dell', 'Ana-María', 'Tess7', 'A']) {
    assert.equal(canShareName(name), true, name);
  }
  for (const name of [
    '',
    '   ',
    'a@example.test',
    '@account',
    'example.test',
    'https://example.test',
    'www example test',
    'tel:5551234567',
    '+1 (555) 555-0123',
    'Mira 5551234567',
    'ID 4711',
    'id-abc',
    'a3f722bb-8ff1-438a-bcca-b9cd84b3cd01',
    'deadbeefcafebabe',
    'a\nNew',
    'a\u0000Bc',
    'a\u202Ezz',
    'a\u200Bbc',
    'a\u2028b',
    'a＠example.test',
    'a'.repeat(41),
  ]) {
    assert.equal(canShareName(name), false, JSON.stringify(name));
    if (name.trim() && name.length <= 40) {
      const input = { ...plan, players: [{ position: 2, name }] };
      assert.equal(formatPlan(input, []), formatPlan(plan, []));
      assert.throws(() => formatPlan(input, [2]), RangeError);
    }
  }
});

test('malformed, stale or unreviewed share inputs fail closed', () => {
  for (const patch of [
    { start: '2026-12-12T01:00' },
    { start: '2026-02-30T00:00Z' },
    { end: plan.start },
    { serverTime: plan.end },
    { serverTime: 'not a timestamp' },
    { zone: 'Invalid/Zone' },
    { zone: '+02:00' },
    { address: 'Private\nextra' },
    { venue: '' },
    { venue: 'https://example.test' },
    { version: 0 },
    { version: 1.5 },
    { players: [] },
    { players: [plan.players[0], plan.players[0]] },
    { players: [{ position: 5, name: 'Mira' }] },
  ])
    assert.throws(() => formatPlan({ ...plan, ...patch }, []), RangeError);
  for (const positions of [[0], [2], [1, 1], ['1'], [NaN], [1.5], null]) {
    assert.throws(() => formatPlan(plan, positions), RangeError);
  }
});

test('revalidation ignores only time of retrieval and row order, including unselected seats in comparison', () => {
  assert.equal(
    samePlan(plan, { ...plan, serverTime: '2026-12-11T01:01Z', players: [...plan.players].reverse() }),
    true,
  );
  for (const patch of [
    { version: 5 },
    { start: '2026-12-12T02:10Z' },
    { end: '2026-12-12T05:15Z' },
    { zone: 'America/Chicago' },
    { venue: 'Another venue' },
    { address: '25 Example Rd' },
    { players: plan.players.slice(1) },
    { players: plan.players.map((p) => ({ ...p, name: p.name + 'a' })) },
    { players: plan.players.map((p) => ({ ...p, position: p.position === 4 ? 2 : p.position })) },
  ])
    assert.equal(samePlan(plan, { ...plan, ...patch }), false);
});
