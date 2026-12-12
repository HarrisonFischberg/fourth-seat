import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = (n) => `'${id(n)}'`;
const game = q(20);

test('share previews use a single authorized public plan', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (sql) => db.exec(sql);
  const owner = (sql) => exec('reset role; ' + sql);
  const as = (n) => owner(`set test.subject='${n ? id(n) : ''}'; set role authenticated`);
  const share = async (target = game) =>
    (await db.query(`select public.fs_share_plan(${target}) plan`)).rows[0].plan;
  await exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject',true),'')::uuid
    $$;
  `);
  for (const file of ['replica/schema', 'supabase/operations']) {
    await exec(await readFile(new URL('../' + file + '.sql', import.meta.url), 'utf8'));
  }
  await exec(`
    set time zone 'UTC';
    insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      values ${['Fern', 'Guest', 'Mira', 'Held', 'Invited', 'Outsider']
        .map((name, i) => `(${q(i + 1)},'${name}',now(),'v1','experienced','social','either',25)`)
        .join(',')};
    insert into seat.areas(id,label,region_code) values(${q(10)},'Hidden area data','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      values(${q(11)},${q(10)},'Public Hall','1 Demo Road',13,42,'America/Denver','fixture',now());
    insert into seat.groups(id,owner_id,name,venue_id,first_date,local_time,duration_minutes)
      values(${q(12)},${q(1)},'Weekly',${q(11)},'2090-01-01','12:00',180);
    insert into seat.occurrences(id,group_id,local_date,starts_at,ends_at)
      values(${q(13)},${q(12)},'2090-01-01','2090-01-01 19:00Z','2090-01-01 22:00Z');
    insert into seat.pods(id,host_id,venue_id,occurrence_id,starts_at,ends_at,style,level,bracket,version)
      values(${game},${q(1)},${q(11)},${q(13)},'2090-01-01 19:00Z','2090-01-01 22:00Z','social','casual',2,7);
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      values ${[3, 1, 2].map((n) => `(${game},${n},${q(n)},2,'casual','social','either',now())`).join(',')};
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,hold_until)
      values(${game},4,${q(4)},2,'casual','social','either',now()+interval '5 minutes');
    insert into seat.invitations(pod_id,recipient_id,expires_at)
      values(${game},${q(5)},now()+interval '1 day');
    insert into seat.messages(pod_id,sender_id,body,request_id)
      values(${game},${q(1)},'Do not share chat',gen_random_uuid());
    insert into seat.decks(owner_id,nickname,bracket) values(${q(2)},'Private nickname',2);
  `);

  await t.test('anonymous, missing, pending, invited and nonmember subjects cannot share', async () => {
    await exec('set role anon');
    await assert.rejects(share(), { code: '42501' });
    for (const n of [null, 99]) {
      await as(n);
      await assert.rejects(share(), /ineligible/);
    }
    for (const n of [4, 5, 6]) {
      await as(n);
      await assert.rejects(share(), /unavailable/);
    }
    await as(2);
    await assert.rejects(share(q(99)), /unavailable/);
    await assert.rejects(share('null'), /unavailable/);
  });

  await t.test(
    'read-only projection contains just public details and confirmed names in seat order',
    async () => {
      await as(2);
      await exec('begin read only');
      const plan = await share();
      await exec('commit');
      assert.ok(Number.isFinite(Date.parse(plan.serverTime)));
      assert.deepEqual(plan, {
        version: 7,
        serverTime: plan.serverTime,
        start: '2090-01-01T19:00:00+00:00',
        end: '2090-01-01T22:00:00+00:00',
        venue: 'Public Hall',
        address: '1 Demo Road',
        zone: 'America/Denver',
        players: [
          { position: 1, name: 'Fern' },
          { position: 2, name: 'Guest' },
          { position: 3, name: 'Mira' },
        ],
      });
      await owner('select 1');
      assert.equal((await db.query('select count(*)::integer n from seat.requests')).rows[0].n, 0);
    },
  );

  // Each mutation below is rolled back so that all cases have the same baseline.
  async function withChange(sql, check) {
    await owner('begin; ' + sql);
    try {
      await as(2);
      await check();
    } finally {
      await exec('rollback');
    }
  }

  await t.test('inactive participants are omitted and the viewer must still be eligible', async () => {
    for (const assignment of ['disabled_at=now()', "adult_at=now()+interval '1 day'"]) {
      await withChange(`update seat.players set ${assignment} where id=${q(3)}`, async () => {
        assert.deepEqual(
          (await share()).players.map((p) => p.position),
          [1, 2],
        );
      });
      await withChange(`update seat.players set ${assignment} where id=${q(2)}`, async () => {
        await assert.rejects(share(), /ineligible/);
      });
    }
  });

  await t.test(
    'recheck membership, hiding, both block directions, cancellation and expiry',
    async () => {
      for (const sql of [
        `delete from seat.seats where player_id=${q(2)}`,
        `insert into seat.choices(owner_id,action,target_player) values(${q(2)},'hide',${q(3)})`,
        `insert into seat.choices(owner_id,action,target_pod) values(${q(2)},'hide',${game})`,
        `insert into seat.choices(owner_id,action,target_player) values(${q(2)},'block',${q(3)})`,
        `insert into seat.choices(owner_id,action,target_player) values(${q(3)},'block',${q(2)})`,
        'update seat.venues set approved_at=null',
        "update seat.venues set approved_at=now()+interval '1 hour'",
        'update seat.occurrences set cancelled_at=now()',
        'update seat.pods set cancelled_at=now()',
        "update seat.pods set starts_at=now()-interval '3 hours',ends_at=now()",
        `update seat.seats set confirmed_at=null,hold_until=now() where player_id=${q(1)}`,
      ]) {
        await withChange(sql, async () => assert.rejects(share(), /unavailable/, sql));
      }
    },
  );

  await t.test('fresh preview reflects changed names and released seats', async () => {
    await as(2);
    const preview = await share();
    await owner(`
      update seat.players set display_name='Maple' where id=${q(1)};
      delete from seat.seats where player_id=${q(3)};
      update seat.pods set version=version+1;
    `);
    await as(2);
    const updated = await share();
    assert.equal(updated.version, preview.version + 1);
    assert.deepEqual(updated.players, [
      { position: 1, name: 'Maple' },
      { position: 2, name: 'Guest' },
    ]);
  });
});
