import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptySnapshot,
  queueEdit,
  prune,
  withPlans,
  discard,
  syncEdits,
} from '../src/domain/offline.ts';

const deck = { id: 'deck', version: 2, name: 'Old', bracket: 2 };
const initial = { ...emptySnapshot('A'), decks: [deck] };
const draft = queueEdit(initial, deck, ' New ', 3, 'stable');
const never = async () => assert.fail('Unexpected write');
test('only confirmed upcoming plan essentials survive and expire at the end', () => {
  const plan = {
    id: 'game',
    start: new Date(10).toISOString(),
    end: new Date(20).toISOString(),
    state: 'confirmed',
    venue: { name: 'Store', address: 'Public', lat: 10 },
    ready: true,
    roster: ['other'],
    messages: ['text'],
  };
  const saved = withPlans(initial, [plan, { ...plan, state: 'invited' }], 5);
  assert.deepEqual(saved.plans, [
    { id: 'game', start: plan.start, end: plan.end, venue: 'Store', address: 'Public' },
  ]);
  assert.equal(prune(saved, 'A', 20).plans.length, 0);
  assert.deepEqual(withPlans(saved, [], 12).plans, []);
  assert.throws(() => prune(saved, 'B', 12));
});
test('a restart and network failure preserve the original request and version', async () => {
  const restored = JSON.parse(JSON.stringify(draft));
  await assert.rejects(syncEdits(restored, 'B', [deck], never, 10), /Different account/);
  await assert.rejects(
    syncEdits(
      restored,
      'A',
      [deck],
      async () => {
        throw Error('offline');
      },
      10,
    ),
    /offline/,
  );
  assert.deepEqual(restored, draft);
  const result = await syncEdits(
    restored,
    'A',
    [deck],
    async (change) => {
      assert.deepEqual(change, { id: 'deck', request: 'stable', expected: 2, name: 'New', bracket: 3 });
      return { ...deck, name: 'New', bracket: 3, version: 3 };
    },
    11,
  );
  assert.deepEqual(result.pending, {});
  assert.equal(result.decks[0].version, 3);
  assert.deepEqual((await syncEdits(restored, 'A', result.decks, never, 12)).pending, {});
});
test('deleted and changed decks require review, rebasing never overrides another change', async () => {
  const gone = await syncEdits(draft, 'A', [], never, 10);
  assert.deepEqual(gone.pending, draft.pending);
  assert.throws(() => queueEdit(gone, deck, 'New', 2, 'request'));
  assert.deepEqual(discard(gone, 'deck').pending, {});
  const other = { ...deck, name: 'Other', version: 3 };
  const conflict = await syncEdits(draft, 'A', [other], never, 11);
  const rebased = queueEdit(conflict, other, 'New', 3, 'fresh');
  assert.equal(rebased.pending.deck.expected, 3);
  const later = await syncEdits(rebased, 'A', [{ ...other, version: 4 }], never, 12);
  assert.deepEqual(later.pending, rebased.pending);
});
test('a replay returning a newer different record never silently loses the draft', async () => {
  const result = await syncEdits(
    draft,
    'A',
    [deck],
    async () => ({ ...deck, version: 4, name: 'Third' }),
    10,
  );
  assert.deepEqual(result.pending, draft.pending);
  assert.equal(result.decks[0].name, 'Third');
});
