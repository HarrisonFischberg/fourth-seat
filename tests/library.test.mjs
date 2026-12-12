import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import * as domain from '../src/domain/offline.ts';
const code = ts.transpileModule(
  await readFile(new URL('../src/live/library.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const deck = { id: 'one', version: 1, name: 'Trees', bracket: 2 };
function setup() {
  let disk = null;
  const api = {
    allDecks: async () => [deck],
    allPlans: async () => [],
    putDeck: async (change) => ({ ...change, version: 2 }),
  };
  const vault = {
    readVault: async (owner) => (disk?.owner === owner ? structuredClone(disk) : null),
    writeVault: async (owner, next) => {
      assert.equal(owner, next.owner);
      disk = structuredClone(next);
    },
    clearVault: async () => {
      disk = null;
    },
  };
  const imports = {
    './client': { accountScope: (id) => 'app.' + id, LiveError: Error, requestId: () => 'request' },
    './vault': vault,
    './catalog': api,
    '../domain/offline': domain,
  };
  const module = {};
  new Function('exports', 'require', code)(module, (name) => imports[name]);
  const make = () => new module.Library(() => {});
  return { make, api, vault, read: () => disk };
}
test('a queued change survives a cold start and syncs only for its account', async () => {
  const { make, read, api } = setup();
  const first = make();
  await first.open('A');
  await first.sync();
  await first.edit(deck, 'Forest', 3);
  const next = make();
  await assert.rejects(next.open('B', true));
  assert.equal((await next.open('A', true)).pending.one.name, 'Forest');
  let count = 0;
  api.putDeck = async (change) => {
    count++;
    assert.equal(change.request, 'request');
    return { ...change, version: 2 };
  };
  await next.sync();
  assert.equal(count, 1);
  assert.deepEqual(read().pending, {});
  assert.deepEqual(read().decks, [{ id: 'one', name: 'Forest', version: 2, bracket: 3 }]);
});
test('late network reads never repopulate a signed-out library', async () => {
  const { make, read, api } = setup();
  const lib = make();
  await lib.open('A');
  const gate = Promise.withResolvers();
  api.allDecks = () => gate.promise;
  api.allPlans = () => gate.promise;
  const delayed = [lib.sync(), lib.refreshPlans()];
  await lib.clear();
  gate.resolve([]);
  for (const result of await Promise.allSettled(delayed)) assert.equal(result.status, 'rejected');
  assert.equal(read(), null);
});
test('failed durable save does not enqueue an invisible draft', async () => {
  const { make, api, vault, read } = setup();
  const lib = make();
  await lib.open('A');
  await lib.sync();
  const write = vault.writeVault;
  vault.writeVault = async () => {
    throw Error('disk');
  };
  await assert.rejects(lib.edit(deck, 'Draft', 4), /disk/);
  vault.writeVault = write;
  api.putDeck = async () => assert.fail('unexpected write');
  await lib.sync();
  assert.deepEqual(read().pending, {});
});
test('late plans cannot undo cancellations or evict a newer edit', async () => {
  const { make, api, read } = setup();
  const lib = make();
  await lib.open('A');
  await lib.sync();
  const gate = Promise.withResolvers();
  api.allPlans = () => gate.promise;
  const delayed = lib.refreshPlans();
  api.allPlans = async () => [];
  await Promise.all([lib.refreshPlans(), lib.edit(deck, 'Draft', 4)]);
  gate.resolve([{ id: 'old', state: 'confirmed', end: '2090-01-01', venue: { name: 'store' } }]);
  assert.equal(await delayed, null);
  assert.equal(read().pending.one.name, 'Draft');
  assert.deepEqual(read().plans, []);
});
