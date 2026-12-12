import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = (n) => `'${id(n)}'`;
const area = q(10),
  venue = q(11),
  privateVenue = q(12);
const dates = "now()-interval '1 hour',now()+interval '1 day'";
const schedule = "'2090-01-01 18:00Z','2090-01-01 21:00Z'";
const window = "'2090-01-01 17:00Z','2090-01-01 22:00Z'";
const intent = "'social','casual','either'";

test('Catalog RPCs in disposable PostgreSQL', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (sql) => db.exec(sql);
  const owner = (sql) => exec('reset role; ' + sql);
  const as = (n) => owner(`set test.subject='${n ? id(n) : ''}';set role authenticated`);
  const val = async (sql) => (await db.query('select ' + sql + ' result')).rows[0].result;
  const me = () => val('public.fs_me()');
  const signup = (key, version = 0, adult = true, preferred = venue, name = 'Aster') =>
    val(
      `public.fs_put_me(${q(key)},${version},${adult},'v1','${name}','casual','social','either',10,
      array[${preferred}]::uuid[])`,
    );
  const decks = () => val('public.fs_decks()');
  const save = (key, version = 0, deck = 'null', name = 'Private deck', power = 2) =>
    val(`public.fs_put_deck(${q(key)},${version},'${name}',${power},${deck})`);
  const remove = (key, deck, version) => val(`public.fs_delete_deck(${q(key)},${deck},${version})`);
  const create = (key, deck, v = venue, time = schedule, occurrence = 'null') =>
    val(`public.fs_create_pod(${q(key)},${v},${time},${deck},${intent},${occurrence})`);
  const plans = async () => (await val(`public.fs_plans(${window})`)).plans;
  const nearby = async () => (await val(`public.fs_nearby(${area},${window})`)).pods;
  // Local fake auth schema only. No live identities or service accounts.
  await exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject',true),'')::uuid
    $$;
    create table auth.users(id uuid primary key,email_confirmed_at timestamptz,
      deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean default false);
    insert into auth.users(id,email_confirmed_at) values
      ${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => '(' + q(n) + ',now())').join(',')};
    update auth.users set email_confirmed_at=null where id=${q(4)};
    update auth.users set deleted_at=now() where id=${q(5)};
    update auth.users set banned_until=now()+interval '1 hour' where id=${q(6)};
    update auth.users set is_anonymous=true where id=${q(7)};
  `);
  for (const file of ['replica/schema', 'supabase/operations', 'supabase/catalog']) {
    await exec(await readFile(new URL('../' + file + '.sql', import.meta.url), 'utf8'));
  }
  await exec(`
    insert into seat.areas(id,label,region_code) values(${area},'North','demo'),(${q(13)},'Empty','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at) values
      (${venue},${area},'Green Hall','Demo',0,0,'UTC','fixture',now()),
      (${privateVenue},${area},'Unapproved','Demo',0,0,'UTC','fixture',null);
  `);

  await t.test(
    'only confirmed non-anonymous session subjects can attest and create a profile',
    async () => {
      await exec('set role anon');
      await assert.rejects(signup(20), { code: '42501' });
      await assert.rejects(me(), { code: '42501' });
      for (const subject of [null, 4, 5, 6, 7, 9]) {
        await as(subject);
        await assert.rejects(signup(20), /ineligible/);
      }
      await as(1);
      await assert.rejects(signup(20, 0, false), /ineligible/);
      await assert.rejects(signup(20, 0, true, privateVenue), /unavailable/);
      await assert.rejects(me(), /ineligible/);
      await assert.rejects(val('public.fs_areas()'), /ineligible/);
      await assert.rejects(
        val("public.fs_put_me(gen_random_uuid(),0,true,'outdated','A','learning','social','either',1)"),
        /ineligible/,
      );
      const profile = await signup(20);
      assert.equal(profile.id, id(1));
      assert.equal((await signup(20)).version, 1);
      assert.deepEqual(profile.favorites, [id(11)]);
      await assert.rejects(signup(21), /stale_version/);
      await assert.rejects(signup(20, 1), /request_conflict/);
      await assert.rejects(signup(21, 1, true, privateVenue), /unavailable/);
      assert.equal((await me()).version, 1);
      assert.equal((await signup(21, 1, true, venue, 'Fern')).version, 2);
      await assert.rejects(signup(22, 1), /stale_version/);
      assert.equal((await me()).name, 'Fern');
      await assert.rejects(val('count(*) from seat.players'), { code: '42501' });
      await assert.rejects(val('seat.creation_id(null,null)'), { code: '42501' });
      for (const n of [2, 3, 8]) {
        await as(n);
        await signup(20);
      }
      await owner(`update seat.players set disabled_at=now() where id=${q(8)}`);
      await as(8);
      for (const action of [me, decks, plans, nearby, () => signup(21, 1)])
        await assert.rejects(action(), /ineligible/);
    },
  );

  let hostDeck, guestDeck, game;
  await t.test(
    'deck edits are owner-only, versioned, replayable and never recreate removed decks',
    async () => {
      await as(1);
      for (const power of [0, 6])
        await assert.rejects(save(23, 0, 'null', 'Bad', power), /invalid_deck/);
      await assert.rejects(save(23, 0, 'null', ' '), /invalid_deck/);
      const deck = await save(23);
      const ref = `'${deck.id}'`;
      assert.equal((await save(23)).id, deck.id);
      await assert.rejects(save(23, 0, 'null', 'Changed'), /request_conflict/);
      assert.equal((await save(24, 1, ref, 'Second', 3)).version, 2);
      assert.equal((await save(24, 1, ref, 'Second', 3)).version, 2);
      await assert.rejects(save(25, 1, ref), /stale_version/);
      await assert.rejects(remove(26, ref, 1), /stale_version/);
      await assert.rejects(remove(26, ref, null), /invalid_deck/);
      await as(2);
      assert.deepEqual((await decks()).decks, []);
      await assert.rejects(save(25, 2, ref), /unavailable/);
      await assert.rejects(remove(26, ref, 2), /unavailable/);
      guestDeck = `'${(await save(27)).id}'`;
      await as(1);
      assert.equal((await remove(26, ref, 2)).deleted, true);
      assert.equal((await remove(26, ref, 2)).deleted, true);
      await assert.rejects(save(23), /unavailable/);
      await assert.rejects(save(28, 2, ref), /unavailable/);
      assert.deepEqual((await decks()).decks, []);
      hostDeck = `'${(await save(29)).id}'`;
      await owner('select 1');
      assert.equal(
        await val(
          "(select count(*)::int from seat.requests where operation like '%Private deck%' or operation like '%Fern%')",
        ),
        0,
      );
    },
  );

  await t.test(
    'area and venue search, valid dates, own deck and approved public host location',
    async () => {
      await as(1);
      assert.deepEqual(
        (await val("public.fs_areas('NOR')")).areas.map((a) => a.id),
        [id(10)],
      );
      assert.deepEqual((await val("public.fs_areas('Empty')")).areas, []);
      assert.deepEqual(
        (await val(`public.fs_venues(${area},'hall')`)).venues.map((v) => v.id),
        [id(11)],
      );
      assert.deepEqual((await val(`public.fs_venues(${area},'',${venue})`)).venues, []);
      await assert.rejects(create(30, guestDeck), /invalid_intent/);
      await assert.rejects(create(30, hostDeck, privateVenue), /unavailable/);
      await assert.rejects(create(30, hostDeck, venue, 'now(),now()'), /invalid_window/);
      await assert.rejects(create(30, hostDeck, venue, schedule, q(45)), /unavailable/);
      const table = await create(30, hostDeck);
      game = `'${table.id}'`;
      assert.equal(table.roster.seats[0].state, 'held');
      assert.equal(table.roster.ready, false);
      assert.equal((await create(30, hostDeck)).id, table.id);
      await assert.rejects(create(30, hostDeck, venue, dates), /request_conflict/);
      assert.deepEqual(await plans(), []);
      assert.deepEqual(await nearby(), []);
      await val(`public.fs_seat(${game},'confirm',1,${q(31)})`);
      assert.equal((await plans())[0].state, 'confirmed');
      await remove(32, hostDeck, 1);
      assert.equal((await val(`public.fs_roster(${game})`)).seats[0].bracket, 2);
      await as(2);
      const [entry] = await nearby();
      assert.equal(entry.open, 3);
      assert.equal(entry.confirmed, 1);
      assert.equal(entry.venue.name, 'Green Hall');
      assert.doesNotMatch(JSON.stringify(entry), /Fern|Private deck|rangeKm|organizer/);
      assert.deepEqual((await val(`public.fs_nearby(${area},${dates})`)).pods, []);
      await assert.rejects(val(`public.fs_plans(now(),now())`), /invalid_window/);
      assert.deepEqual(await plans(), []);
    },
  );

  await t.test(
    'invitations stay private, holds are distinct and confirmed plans exclude identities',
    async () => {
      await owner(`insert into seat.invitations(pod_id,recipient_id,expires_at) values
      (${game},${q(2)},now()+interval '1 hour'),(${game},${q(3)},now()-interval '1 hour')`);
      await as(3);
      assert.deepEqual(await plans(), []);
      await as(2);
      assert.equal((await plans())[0].state, 'invited');
      await val(`public.fs_seat(${game},'request',2,${q(33)},${guestDeck},${intent})`);
      assert.deepEqual(await plans(), []);
      await val(`public.fs_seat(${game},'confirm',3,${q(34)})`);
      const [plan] = await plans();
      assert.equal(plan.state, 'confirmed');
      assert.equal(plan.ready, false);
      assert.doesNotMatch(JSON.stringify(plan), /Fern|Aster|Private deck|rangeKm|seats|organizer/);
      await val(`public.fs_safety('hide',${q(35)},null,${game})`);
      assert.deepEqual(await plans(), []);
      assert.equal((await me()).choices[0].game, game.slice(1, -1));
      await val(`public.fs_safety('restore',${q(36)},null,${game})`);
      assert.equal((await plans()).length, 1);
    },
  );

  await t.test(
    'hidden participants, bilateral blocks and cancellation remove visible records',
    async () => {
      await as(3);
      assert.equal((await nearby())[0].open, 2);
      await val(`public.fs_safety('hide',${q(37)},${q(2)})`);
      assert.deepEqual(await nearby(), []);
      await val(`public.fs_safety('restore',${q(38)},${q(2)})`);
      assert.equal((await nearby()).length, 1);
      await val(`public.fs_safety('block',${q(39)},${q(2)})`);
      assert.deepEqual(await nearby(), []);
      const deck = (await save(40)).id;
      const other = await create(41, `'${deck}'`);
      await as(2);
      assert.deepEqual(await nearby(), []);
      await as(3);
      await val(`public.fs_safety('unblock',${q(42)},${q(2)})`);
      await as(2);
      assert.equal((await nearby())[0].id, other.id);
      await owner(`update seat.pods set cancelled_at=now() where id=${game};
      update seat.seats set hold_until=now() where pod_id='${other.id}'`);
      await as(2);
      assert.deepEqual(await plans(), []);
      assert.deepEqual(await nearby(), []);
    },
  );

  await t.test('only a series owner can attach a pod to the matching venue and time', async () => {
    await owner(`
      insert into seat.groups(id,owner_id,name,venue_id,first_date,local_time,duration_minutes)
        values(${q(70)},${q(2)},'Weekly',${venue},'2090-01-01','18:00',180);
      insert into seat.occurrences(id,group_id,local_date,starts_at,ends_at)
        values(${q(71)},${q(70)},'2090-01-01',${schedule});
    `);
    await as(3);
    const thirdDeck = (await decks()).decks[0].id;
    await assert.rejects(create(72, `'${thirdDeck}'`, venue, schedule, q(71)), /unavailable/);
    await as(2);
    await assert.rejects(create(73, guestDeck, venue, dates, q(71)), /unavailable/);
    const table = await create(73, guestDeck, venue, schedule, q(71));
    await as(3);
    assert.equal((await nearby())[0].id, table.id);
    await owner(`update seat.occurrences set cancelled_at=now() where id=${q(71)}`);
    await as(3);
    assert.deepEqual(await nearby(), []);
    await as(2);
    await assert.rejects(create(73, guestDeck, venue, schedule, q(71)), /unavailable/);
  });

  await t.test('bounded pages have no gaps, duplicates or another player’s decks', async () => {
    await owner(`
      insert into seat.decks(owner_id,nickname,bracket)
        select ${q(1)},'Demo '||n,1 from generate_series(1,53) n;
    `);
    await as(1);
    const first = (await decks()).decks;
    assert.equal(first.length, 50);
    const second = (await val(`public.fs_decks('${first.at(-1).id}')`)).decks;
    assert.equal(second.length, 3);
    const ids = [...first, ...second].map((d) => d.id);
    assert.deepEqual(ids, [...new Set(ids)].sort());
    assert.ok([...first, ...second].every((d) => d.name.startsWith('Demo ')));
  });
});
