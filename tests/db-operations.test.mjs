import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sqlId = (n) => `'${id(n)}'`;
const game = sqlId(20),
  area = sqlId(10);
const deck = (n) => sqlId(n + 100);
const rpc = (name) => `select public.${name} as result`;
const intent = (n) => `${deck(n)},'social','casual','either'`;

test('Fourth Seat RPC contract with isolated subjects and synthetic data', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (query) => db.exec(query);
  const rows = async (query) => (await db.query(query)).rows;
  const value = async (query) => (await rows(query))[0]?.result;
  const owner = async (query) => {
    await exec('reset role');
    return exec(query);
  };
  const as = async (n) =>
    exec(`reset role; set test.subject='${n ? id(n) : ''}'; set role authenticated`);
  // This session variable exists only in the disposable fixture. Production uses Supabase Auth.
  await exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject', true),'')::uuid
    $$;
  `);
  for (const path of ['../replica/schema.sql', '../supabase/operations.sql']) {
    await exec(await readFile(new URL(path, import.meta.url), 'utf8'));
  }
  for (let n = 1; n <= 6; n++) {
    await exec(`
      insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
        values (${sqlId(n)},'P${n}',now(),'v1','casual','social','either',10);
      insert into seat.decks(id,owner_id,nickname,bracket) values (${deck(n)},${sqlId(n)},'Private',2)
    `);
  }
  await exec(`
    update seat.players set disabled_at=now() where id=${sqlId(6)};
    insert into seat.areas(id,label,region_code) values(${area},'North','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      values(${sqlId(11)},${area},'Hall','Fixture',0,0,'UTC','demo',now());
    insert into seat.pods(id,host_id,venue_id,starts_at,ends_at,style,level,bracket)
      values(${game},${sqlId(1)},${sqlId(11)},now(),now()+interval '1 hour','social','casual',2);
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      values ${[1, 2, 3].map((n) => `(${game},${n},${sqlId(n)},2,'casual','social','either',now())`).join(',')};
  `);
  const roster = () => value(rpc(`fs_roster(${game})`));
  const seat = (action, version, key, n = 4) =>
    value(rpc(`fs_seat(${game},'${action}',${version},${sqlId(key)},${intent(n)})`));
  const safety = (action, key, person, ack = false) =>
    value(
      rpc(
        `fs_safety('${action}',${sqlId(key)},${person ? sqlId(person) : 'null'},${person ? 'null' : game},'demo',${ack})`,
      ),
    );
  const see = () => rows(`select * from public.fs_presence(${area})`);
  const publish = (key) => value(rpc(`fs_set_presence(${area},${sqlId(key)},${intent(4)})`));
  const chat = () => rows(`select * from public.fs_chat(${game})`);
  const send = (key, text = 'Hello') => value(rpc(`fs_send(${game},${sqlId(key)},'${text}')`));

  await t.test('only eligible subjects access RPCs and none have direct private access', async () => {
    await exec('set role anon');
    await assert.rejects(roster(), { code: '42501' });
    for (const n of [null, 6, 7]) {
      await as(n);
      await assert.rejects(roster(), /ineligible/);
      await assert.rejects(see(), /ineligible/);
    }
    await as(4);
    await assert.rejects(rows('select * from seat.players'), { code: '42501' });
    await assert.rejects(exec('select seat.expire()'), { code: '42501' });
    assert.equal((await roster()).seats[3].state, 'open');
    await assert.rejects(seat('request', 1, 40, 5), /incompatible/);
    await assert.rejects(seat('confirm', 1, 41), /hold_expired/);
    await assert.rejects(chat(), /unavailable/);
  });

  await t.test(
    'last seat, replay, changed request, stale versions, competitor and expired hold',
    async () => {
      const held = await seat('request', 1, 42);
      assert.equal(held.ready, false);
      assert.equal(held.seats[3].state, 'held');
      assert.equal(Date.parse(held.seats[3].holdUntil) - Date.parse(held.serverTime) > 299000, true);
      assert.equal((await seat('request', 1, 42)).version, 2);
      await assert.rejects(seat('confirm', 2, 42), /request_conflict/);
      await assert.rejects(chat(), /unavailable/);
      await as(5);
      assert.equal((await roster()).seats[3].holdUntil, null);
      await assert.rejects(seat('request', 1, 43, 5), /stale_version/);
      await assert.rejects(seat('request', 2, 44, 5), /full/);
      await owner('update seat.seats set hold_until=now() where position=4');
      await as(4);
      assert.equal((await roster()).seats[3].state, 'open');
      await assert.rejects(seat('confirm', 2, 45), /hold_expired/);
      await owner('select seat.expire(); select seat.expire()');
      await as(4);
      assert.equal((await roster()).version, 3);
      await seat('request', 3, 46);
      const confirmed = await seat('confirm', 4, 47);
      assert.equal(confirmed.ready, true);
      assert.equal(confirmed.seats.length, 4);
      assert.equal((await seat('confirm', 4, 47)).version, 5);
    },
  );

  await t.test('confirmed chat, readiness and canceled membership', async () => {
    assert.equal(await send(48), await send(48));
    assert.equal((await chat()).length, 1);
    await assert.rejects(send(49, '  '), /invalid_message/);
    await owner("update seat.pods set style='teaching'");
    await as(4);
    assert.equal((await roster()).ready, false);
    await owner("update seat.seats set teaching='teacher' where position=1");
    await as(4);
    assert.equal((await roster()).ready, true);
    await owner("update seat.pods set style='social'");
    await as(4);
    assert.deepEqual(await seat('leave', 5, 50), { left: true });
    assert.deepEqual(await seat('leave', 5, 50), { left: true });
    assert.equal((await roster()).ready, false);
    await assert.rejects(chat(), /unavailable/);
    await assert.rejects(send(48), /unavailable/);
  });

  await t.test('opt-in, limited fields, expiry on reads, no renewal on retry, stop', async () => {
    assert.deepEqual(await see(), []);
    const expiry = await publish(51);
    assert.deepEqual(await publish(51), expiry);
    await as(5);
    assert.deepEqual(await see(), [
      {
        player: id(4),
        name: 'P4',
        level: 'casual',
        style: 'social',
        teaching: 'either',
        bracket: 2,
        valid_ms: 15000,
      },
    ]);
    await owner(
      "update seat.presence set started_at=now()-interval '1 hour',expires_at=now()+interval '8 seconds'",
    );
    await as(5);
    const nearExpiry = (await see())[0].valid_ms;
    assert.ok(nearExpiry > 0 && nearExpiry <= 8000);
    await owner("update seat.presence set started_at=now()-interval '2 hours',expires_at=now()");
    await as(4);
    assert.equal(await publish(51), null);
    assert.deepEqual(await see(), []);
    await owner('select seat.expire()');
    assert.equal(await value('select count(*)::int as result from seat.presence'), 0);
    await as(4);
    await publish(52);
    assert.equal(await value(rpc(`fs_set_presence(null,${sqlId(53)})`)), null);
    assert.equal(await publish(52), null);
    await publish(54);
  });

  await t.test(
    'hide and restore, confidential report receipts, blocked pairs and informed withdrawal',
    async () => {
      await safety('hide', 55, null);
      await assert.rejects(roster(), /unavailable/);
      await safety('restore', 56, null);
      await safety('report', 57, null);
      await safety('report', 57, null);
      await assert.rejects(rows('select * from seat.reports'), { code: '42501' });
      await seat('request', 6, 58);
      await seat('confirm', 7, 59);
      await assert.rejects(safety('block', 60, 2), /must_confirm_departure/);
      assert.equal((await roster()).ready, true);
      await safety('block', 60, 2, true);
      await assert.rejects(roster(), /unavailable/);
      await assert.rejects(seat('request', 9, 61), /unavailable/);
      await assert.rejects(chat(), /unavailable/);
      await as(2);
      assert.deepEqual(await see(), []);
      assert.deepEqual(await chat(), []);
      assert.equal((await roster()).seats[3].state, 'open');
      await as(4);
      await safety('unblock', 62, 2);
      assert.equal((await roster()).ready, false);
      await owner('select 1');
      assert.equal(await value('select count(*)::int as result from seat.reports'), 1);
    },
  );

  await t.test(
    'teaching holds reserve a final seat for a teacher. Disabled users are redacted',
    async () => {
      await owner("update seat.pods set style='teaching'; update seat.seats set teaching='learner'");
      await as(4);
      const requestRole = (role) =>
        value(rpc(`fs_seat(${game},'request',9,${sqlId(63)},${deck(4)},'teaching','casual','${role}')`));
      await assert.rejects(requestRole('learner'), /teacher_required/);
      assert.equal((await requestRole('teacher')).ready, false);
      assert.equal((await seat('confirm', 10, 64)).ready, true);
      await owner(`update seat.players set disabled_at=now() where id=${sqlId(4)}`);
      await as(2);
      const view = await roster();
      assert.equal(view.ready, false);
      assert.equal(view.seats[3].state, 'unavailable');
      assert.equal(view.seats[3].teaching, null);
      assert.equal(view.seats[3].player, null);
      assert.deepEqual(await see(), []);
      await as(4);
      await assert.rejects(roster(), /ineligible/);
    },
  );

  await t.test('host departure cancels instead of assigning an unconsenting replacement', async () => {
    await as(1);
    await seat('leave', 11, 65);
    await as(2);
    await assert.rejects(roster(), /unavailable/);
    await assert.rejects(chat(), /unavailable/);
  });
});
