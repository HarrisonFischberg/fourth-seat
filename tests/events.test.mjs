import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { weeklyOccurrences } from '../src/domain/calendar.ts';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const u = (n) => `'${id(n)}'`;
const venue = u(11),
  area = u(10),
  zone = 'America/Denver';

test('private weekly events, invitations and attendance in PostgreSQL', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (sql) => db.exec(sql);
  const rows = async (sql) => (await db.query(sql)).rows;
  const result = async (sql) => (await rows('select ' + sql + ' as value'))[0].value;
  const call = (expr) => result('public.' + expr);
  const owner = async (sql) => exec('reset role; ' + sql);
  const as = (n) => exec(`reset role; set test.subject='${id(n)}'; set role authenticated`);
  await exec(`
    create role authenticated; create role anon; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject',true),'')::uuid
    $$;
    set timezone='Asia/Tokyo';
  `);
  for (const f of [
    'replica/schema.sql',
    'supabase/operations.sql',
    'supabase/catalog.sql',
    'supabase/events.sql',
  ]) {
    await exec(await readFile(new URL('../' + f, import.meta.url), 'utf8'));
  }
  await exec(`
    insert into seat.areas(id,label,region_code) values (${area},'North','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      values(${venue},${area},'Hall','Demo',0,0,'${zone}','fixture',now());
    insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km) values
      ${[1, 2, 3, 4, 5, 6].map((n) => `(${u(n)},'P${n}',now(),'v1','casual','social','either',10)`).join(',')};
    update seat.players set disabled_at=now() where id=${u(6)};
  `);
  const create = () =>
    call(`fs_create_group('Friday table',${venue},'2099-02-27','19:00',120,${u(30)})`);
  const list = () => rows(`select * from public.fs_groups(${area},'2099-02-26Z','2099-04-26Z')`);
  const inbox = () => rows('select * from public.fs_invitations()');
  const count = async (table) => (await rows(`select count(*)::int n from seat.${table}`))[0].n;
  const rsvp = (date, going, key) => call(`fs_rsvp('${date}',${going},${u(key)})`);
  let series, dates;
  await t.test('anonymous and disabled players cannot view or create game nights', async () => {
    await exec('set role anon');
    await assert.rejects(list(), { code: '42501' });
    await as(6);
    await assert.rejects(list(), /ineligible/);
    await assert.rejects(create(), /ineligible/);
    await as(1);
    await assert.rejects(rows('select * from seat.refresh_events()'), { code: '42501' });
    await assert.rejects(
      call(`fs_create_group('Test',${u(12)},'2099-02-27','19:00',120,${u(29)})`),
      /unavailable/,
    );
  });
  await t.test(
    'eight venue-local dates match domain through daylight transition and retry',
    async () => {
      series = await create();
      assert.equal(await create(), series);
      dates = await list();
      assert.equal(dates.length, 8);
      const expected = weeklyOccurrences(
        { zone, firstDate: '2099-02-27', localTime: '19:00', durationMinutes: 120 },
        8,
      );
      assert.deepEqual(
        dates.map((d) => [d.starts.getTime(), d.ends.getTime()]),
        expected.map((d) => [d.startsAt, d.endsAt]),
      );
      assert.equal(new Set(dates.map((d) => d.starts.getUTCHours())).size, 2);
      await owner('select * from seat.refresh_events()');
      assert.equal(await count('occurrences'), 8);
      const fold = weeklyOccurrences(
        { firstDate: '2026-11-01', localTime: '01:30', zone, durationMinutes: 30 },
        1,
      );
      const instant = await result(`seat.wall_instant('2026-11-01 01:30','${zone}')`);
      assert.equal(instant.getTime(), fold[0].startsAt);
      await assert.rejects(
        result(`seat.wall_instant('2026-03-08 02:30','${zone}')`),
        /nonexistent_venue_time/,
      );
      await as(1);
      await assert.rejects(
        call(`fs_create_group('Gap',${venue},'2099-03-01','02:30',60,${u(31)})`),
        /nonexistent_venue_time/,
      );
      assert.equal((await list()).length, 8);
      await assert.rejects(
        call(`fs_create_group('Changed',${venue},'2099-02-27','19:00',120,${u(30)})`),
        /request_conflict/,
      );
    },
  );
  await t.test(
    'each RSVP is per date and per person. Replaying an earlier choice cannot resurrect it',
    async () => {
      await as(2);
      const day = dates[0].occurrence;
      assert.equal(await rsvp(day, true, 32), true);
      assert.equal(await rsvp(day, true, 32), true);
      let now = await list();
      assert.equal(now[0].attendee_count, 1);
      assert.deepEqual(now[0].attendees, [{ player: id(2), name: 'P2' }]);
      assert.ok(now[0].going);
      assert.ok(now.slice(1).every((d) => !d.going && !d.attendee_count));
      assert.equal(await rsvp(day, false, 33), false);
      assert.equal(await rsvp(day, true, 32), false);
      await rsvp(day, true, 34);
      await as(3);
      await rsvp(day, true, 35);
      await owner(`insert into seat.choices(owner_id,action,target_player) values
      (${u(3)},'block',${u(2)}),(${u(1)},'block',${u(5)})`);
      assert.equal(await count('seats'), 0);
      await as(2);
      now = await list();
      assert.equal(now[0].attendee_count, 1);
      await as(5);
      assert.deepEqual(await list(), []);
      await assert.rejects(rsvp(day, true, 36), /unavailable/);
    },
  );
  await t.test(
    'a date-linked pod follows catalog permissions and schedule without inheriting RSVPs',
    async () => {
      await owner(`insert into seat.decks(id,owner_id,nickname,bracket)
      values(${u(70)},${u(1)},'Owner fixture',2),(${u(71)},${u(2)},'Guest fixture',2)`);
      const day = dates[1];
      const createPod = (deck, start) =>
        call(`fs_create_pod(${u(72)},${venue},'${start}','${day.ends.toISOString()}',
      ${u(deck)},'social','casual','either','${day.occurrence}')`);
      await as(2);
      await rsvp(day.occurrence, true, 73);
      await assert.rejects(createPod(71, day.starts.toISOString()), /unavailable/);
      await as(1);
      await assert.rejects(
        createPod(70, new Date(day.starts.getTime() + 60000).toISOString()),
        /unavailable/,
      );
      const pod = await createPod(70, day.starts.toISOString());
      assert.deepEqual(
        pod.roster.seats.map((s) => s.state),
        ['held', 'open', 'open', 'open'],
      );
      await call(`fs_cancel_group('${series}','${day.occurrence}',${u(74)})`);
      await assert.rejects(call(`fs_roster('${pod.id}')`), /unavailable/);
    },
  );
  await t.test(
    'only a host can invite a visible attendee. Inbox is limited and never reserves seats',
    async () => {
      await owner(`
      insert into seat.pods(id,host_id,venue_id,occurrence_id,starts_at,ends_at,style,level,bracket)
        select ${u(20)},${u(1)},${venue},id,starts_at,ends_at,'social','casual',2 from seat.occurrences
          where id='${dates[0].occurrence}';
      insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
        values(${u(20)},1,${u(1)},2,'casual','social','either',now());
    `);
      const invite = (player, key) => call(`fs_invite(${u(20)},${u(player)},${u(key)})`);
      await as(3);
      await assert.rejects(invite(2, 37), /unavailable/);
      await as(1);
      await assert.rejects(invite(4, 38), /unavailable/);
      await assert.rejects(invite(5, 39), /unavailable/);
      const expiry = await invite(2, 40);
      assert.deepEqual(await invite(2, 40), expiry);
      assert.equal((await inbox()).length, 1);
      await as(2);
      assert.equal((await inbox())[0].game, id(20));
      await as(4);
      assert.deepEqual(await inbox(), []);
      await owner('select 1');
      assert.equal(await result(`(select count(*)::int from seat.seats where pod_id=${u(20)})`), 1);
      assert.equal(
        await result(
          "exists(select 1 from seat.invitations where expires_at<=clock_timestamp()+interval '24 hours')",
        ),
        true,
      );
      await owner('update seat.invitations set expires_at=now()');
      await as(2);
      assert.deepEqual(await inbox(), []);
      await as(1);
      await invite(2, 41);
      await as(2);
      await call(`fs_safety('block',${u(42)},${u(1)})`);
      assert.deepEqual(await inbox(), []);
      await owner('select 1');
      assert.equal(await count('invitations'), 0);
    },
  );
  await t.test(
    'canceling one date removes invitations and RSVPs, refresh cannot recreate it or stopped dates',
    async () => {
      const cancel = (day, key) =>
        call(`fs_cancel_group('${series}',${day ? "'" + day + "'" : 'null'},${u(key)})`);
      await as(3);
      await assert.rejects(cancel(dates[0].occurrence, 43), /unavailable/);
      await as(1);
      await call(`fs_invite(${u(20)},${u(3)},${u(44)})`);
      await cancel(dates[0].occurrence, 45);
      await cancel(dates[0].occurrence, 45);
      await owner('select * from seat.refresh_events()');
      assert.equal(await count('rsvps'), 0);
      assert.equal(await count('invitations'), 0);
      assert.equal(await result('exists(select 1 from seat.pods where cancelled_at is not null)'), true);
      await as(1);
      assert.equal((await list()).length, 6);
      await assert.rejects(rsvp(dates[0].occurrence, true, 46), /unavailable/);
      await cancel(null, 47);
      await owner('select * from seat.refresh_events()');
      await as(1);
      assert.deepEqual(await list(), []);
    },
  );
  await t.test(
    'all four confirmed players must separately attest after start; count once by local venue day',
    async () => {
      await owner(`
      delete from seat.choices;
      insert into seat.pods(id,host_id,venue_id,starts_at,ends_at,style,level,bracket)
        values(${u(21)},${u(1)},${venue},now()+interval '1 hour',now()+interval '2 hours','social','casual',2);
      insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
        values ${[1, 2, 3].map((n) => `(${u(21)},${n},${u(n)},2,'casual','social','either',now())`).join(',')};
    `);
      const played = (key) => call(`fs_played(${u(21)},${u(key)})`);
      await as(1);
      await assert.rejects(played(51), /unavailable/);
      await owner(
        "update seat.pods set starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour' where id=" +
          u(21),
      );
      await as(1);
      await assert.rejects(played(52), /unavailable/);
      await owner(`insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      values(${u(21)},4,${u(4)},2,'casual','social','either',now()-interval '2 hours')`);
      await as(5);
      await assert.rejects(played(53), /unavailable/);
      for (let n = 1; n <= 4; n++) {
        await as(n);
        assert.equal(await played(54 + n), n === 4);
        assert.equal(await played(54 + n), n === 4);
      }
      assert.equal(await played(60), true);
      await owner('select 1');
      assert.equal(
        await result(`exists(select 1 from seat.pilot_totals t join seat.pods p
      on t.day=(p.starts_at at time zone '${zone}')::date where t.region_code='demo' and t.played=1 and p.id=${u(21)})`),
        true,
      );
      await owner(`update seat.pods set starts_at=now()-interval '10 days',ends_at=now()-interval '9 days' where id=${u(21)};
      insert into seat.reports(reason,closed_at) values ('expired',now()-interval '31 days'),('pending',null)`);
      await as(1);
      await assert.rejects(played(61), /unavailable/);
      await owner('select * from seat.refresh_events(); select * from seat.refresh_events()');
      assert.equal(await count('pilot_totals'), 1);
      assert.equal(await count('reports'), 1);
      assert.equal(await result(`exists(select 1 from seat.seats where pod_id=${u(21)})`), false);
    },
  );
});
