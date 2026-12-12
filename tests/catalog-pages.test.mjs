import { randomUUID } from 'node:crypto';
import { emptySnapshot, queueEdit, syncEdits } from '../src/domain/offline.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import * as discovery from '../src/domain/discovery.ts';

// Exercise the actual typed readers without loading the native session adapter.
const source = await readFile(new URL('../src/live/catalog.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
class LiveError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
function catalog(rpc) {
  const api = {};
  const imports = { './client': { rpc, LiveError }, '../domain/discovery': discovery };
  new Function('exports', 'require', outputText)(api, (name) => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected import ' + name);
    return imports[name];
  });
  return api;
}

const from = Date.parse('2090-01-01T00:00:00Z');
const to = Date.parse('2090-01-02T00:00:00Z');
const stamp = new Date(from).toISOString();

test('collect all visible decks and plans in actual SQL cursor order', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select md5('current')::uuid
    $$;
  `);
  for (const file of ['replica/schema', 'supabase/operations', 'supabase/catalog']) {
    await db.exec(await readFile(new URL('../' + file + '.sql', import.meta.url), 'utf8'));
  }
  await db.exec(`
    insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      select md5(n)::uuid,n,now(),'v1','casual','social','either',10
      from unnest(array['current','other']) as n;
    insert into seat.decks(id,owner_id,nickname,bracket)
      select md5('deck'||n)::uuid,auth.uid(),'Deck '||n,2 from generate_series(1,103) n;
    insert into seat.decks(owner_id,nickname,bracket) values(md5('other')::uuid,'Private',2);
    insert into seat.areas(id,label,region_code) values(md5('area')::uuid,'North','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      values(md5('venue')::uuid,md5('area')::uuid,'Hall','Example',0,0,'UTC','fixture',now());
    insert into seat.pods(id,host_id,venue_id,starts_at,ends_at,style,level,bracket)
      select md5('game'||n)::uuid,auth.uid(),md5('venue')::uuid,
        '2090-01-01 10:00Z'::timestamptz+n*interval '1 minute',
        '2090-01-01 14:00Z'::timestamptz,'social','casual',2
      from generate_series(1,101) n;
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      select id,1,auth.uid(),2,'casual','social','either',now() from seat.pods;
    insert into seat.choices(owner_id,action,target_pod)
      values(auth.uid(),'hide',md5('game101')::uuid);
  `);
  const ids = async (query) => (await db.query(query)).rows.map((row) => row.id);
  const deckIds = await ids('select id from seat.decks where owner_id=auth.uid() order by id');
  const planIds = await ids("select id from seat.pods where id<>md5('game101')::uuid order by id");
  assert.equal(deckIds.length, 103);
  assert.equal(planIds.length, 100);
  await db.exec('set role authenticated');
  const calls = [];
  const api = catalog(async (name, args) => {
    calls.push([name, args]);
    if (name === 'fs_put_deck') {
      const { request, expected, label, power, deck } = args;
      return (
        await db.query('select public.fs_put_deck($1,$2,$3,$4,$5) item', [
          request,
          expected,
          label,
          power,
          deck,
        ])
      ).rows[0].item;
    }
    const result =
      name === 'fs_decks'
        ? await db.query('select public.fs_decks($1) page', [args.after_id])
        : await db.query('select public.fs_plans($1,$2,$3) page', [
            args.window_start,
            args.window_end,
            args.after_id,
          ]);
    return result.rows[0].page;
  });
  assert.deepEqual(
    (await api.allDecks()).map((deck) => deck.id),
    deckIds,
  );
  assert.deepEqual(
    (await api.allPlans(from, to)).map((plan) => plan.id),
    planIds,
  );
  assert.deepEqual(calls, [
    ...[null, deckIds[49], deckIds[99]].map((after_id) => ['fs_decks', { after_id }]),
    // Exactly 100 rows requires an empty third page before returning.
    ...[null, planIds[49], planIds[99]].map((after_id) => [
      'fs_plans',
      {
        after_id,
        window_start: stamp,
        window_end: new Date(to).toISOString(),
      },
    ]),
  ]);
  assert.deepEqual(await api.allPlans(to, to + 3600000), []);
  await t.test(
    'a committed edit on the third page survives lost acknowledgement and a later device conflict',
    async () => {
      const original = await api.allDecks();
      const target = original.at(-1);
      const base = { ...emptySnapshot('current'), decks: original };
      const draft = queueEdit(base, target, 'Forest', 3, randomUUID());
      await assert.rejects(
        syncEdits(
          draft,
          'current',
          original,
          async (edit) => {
            await api.putDeck(edit);
            throw Error('lost reply');
          },
          from,
        ),
        /lost reply/,
      );
      const fresh = await api.allDecks();
      const recovered = await syncEdits(draft, 'current', fresh, api.putDeck, from);
      assert.deepEqual(recovered.pending, {});
      assert.equal(recovered.decks.at(-1).version, target.version + 1);
      const other = queueEdit(base, target, 'River', 4, randomUUID());
      const conflict = await syncEdits(other, 'current', fresh, api.putDeck, from);
      assert.equal(conflict.decks.at(-1).name, 'Forest');
      assert.equal(conflict.pending[target.id].name, 'River');
      const reviewed = queueEdit(conflict, conflict.decks.at(-1), 'River', 4, randomUUID());
      const result = await syncEdits(reviewed, 'current', fresh, api.putDeck, from);
      assert.deepEqual(result.pending, {});
      assert.equal((await api.allDecks()).at(-1).name, 'River');
      assert.equal(result.decks.at(-1).version, target.version + 2);
    },
  );
});

const rows = Array.from({ length: 50 }, (_, index) => ({
  id: '00000000-0000-4000-8000-' + index.toString(16).padStart(12, '0'),
  name: 'Test deck',
  bracket: 2,
  version: 1,
}));

test('failed page cannot be returned as a partial authoritative deck inventory', async () => {
  const outage = new LiveError('network', 'offline');
  const api = catalog(async (_, args) => {
    if (args.after_id) throw outage;
    return { serverTime: stamp, decks: rows };
  });
  await assert.rejects(api.allDecks(), (error) => error === outage);
});

test('reject malformed, duplicate, reversed or overfull pages instead of truncating', async () => {
  for (const decks of [
    undefined,
    [{ id: 'bad' }],
    [rows[49]],
    [rows[49], rows[48]],
    [...rows, rows[0]],
  ]) {
    let calls = 0;
    const api = catalog(async () => {
      calls++;
      assert.ok(calls <= 2);
      return { serverTime: stamp, decks: calls === 1 ? rows : decks };
    });
    await assert.rejects(api.allDecks(), { code: 'invalid_response' });
  }
  const reversed = catalog(async () => ({ serverTime: stamp, decks: [rows[1], rows[0]] }));
  await assert.rejects(reversed.allDecks(), { code: 'invalid_response' });
});
