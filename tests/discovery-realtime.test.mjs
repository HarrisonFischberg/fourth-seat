import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (n) => 'face0000-0000-4000-8000-' + n.toString(16).padStart(12, '0');
const q = (n) => `'${id(n)}'`;
const topic = (n) => 'fs:area:' + id(n);
const north = 10,
  west = 11,
  closed = 12;
const hall = q(20),
  loft = q(21),
  pending = q(22),
  table = q(30),
  host = q(1),
  guest = q(2);

test('private area invalidations with transactional Supabase Realtime stand-ins', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (sql) => db.exec(sql);
  const rows = async (sql) => (await db.query(sql)).rows;
  // Only this disposable database owns the simulated provider schema. Real
  // Realtime manages RLS, topic context and delivery outside the application.
  await exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject',true),'')::uuid
    $$;
    create schema realtime;
    create table realtime.messages(
      topic text not null, extension text not null, event text not null,
      payload jsonb not null, private boolean not null
    );
    alter table realtime.messages enable row level security;
    grant usage on schema realtime to anon,authenticated;
    grant select on realtime.messages to anon,authenticated;
    create function realtime.topic() returns text language sql stable as $$
      select current_setting('test.topic',true)
    $$;
    create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$
      insert into realtime.messages(topic,extension,event,payload,private)
        values($3,'broadcast',$2,$1,$4)
    $$;
    revoke all on function realtime.send(jsonb,text,text,boolean) from public;
  `);
  for (const file of ['replica/schema', 'supabase/operations', 'supabase/discovery-realtime']) {
    await exec(await readFile(new URL('../' + file + '.sql', import.meta.url), 'utf8'));
  }
  async function expectHints(...areas) {
    const actual = await rows('select * from realtime.messages order by topic');
    assert.deepEqual(
      actual,
      areas
        .map(topic)
        .sort()
        .map((topic) => ({
          topic,
          extension: 'broadcast',
          event: 'refresh',
          payload: {},
          private: true,
        })),
    );
    await exec('delete from realtime.messages');
  }
  const create = (game, place) => `
    insert into seat.pods(id,host_id,venue_id,starts_at,ends_at,style,level,bracket)
      values(${game},${host},${place},now(),now()+interval '3 hours','social','casual',2)
  `;
  await exec(`
    insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      values ${[1, 2, 3, 4].map((n) => `(${q(n)},'Private ${n}',now(),'v1','casual','social','either',5)`).join(',')};
    update seat.players set disabled_at=now() where id=${q(3)};
    update seat.players set adult_at=now()+interval '1 hour' where id=${q(4)};
    insert into seat.areas(id,label,region_code) values
      (${q(north)},'North','demo'),(${q(west)},'West','demo'),(${q(closed)},'Closed','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at) values
      (${hall},${q(north)},'Hall','Address A',0,0,'UTC','fixture',now()),
      (${loft},${q(west)},'Loft','Address B',1,1,'UTC','fixture',now()),
      (${pending},${q(closed)},'Hidden','Address C',2,2,'UTC','fixture',null);
  `);
  await expectHints(north, west);

  await t.test(
    'read policy checks adult eligibility, approval, exact topic and broadcast only',
    async () => {
      const invalid = [
        topic(closed),
        topic(99),
        topic(north).toUpperCase(),
        'fs:area:bad',
        topic(north) + ':child',
        'fs:area:' + id(north).toUpperCase(),
        '',
      ];
      const topics = [topic(north), topic(west), ...invalid];
      for (const value of topics) {
        await db.query(
          `insert into realtime.messages(topic,extension,event,payload,private)
        values($1,'broadcast','refresh','{}',true),($1,'presence','sync','{}',true)`,
          [value],
        );
      }
      const visible = async (person, requested, role = 'authenticated') => {
        await exec(`reset role; set test.subject='${person ? id(person) : ''}';
        set test.topic='${requested}'; set role ${role}`);
        return rows('select topic,extension from realtime.messages');
      };
      assert.deepEqual(await visible(2, topic(north)), [
        { topic: topic(north), extension: 'broadcast' },
      ]);
      assert.deepEqual(await visible(1, topic(west)), [{ topic: topic(west), extension: 'broadcast' }]);
      for (const requested of invalid) assert.deepEqual(await visible(2, requested), []);
      for (const person of [null, 3, 4, 99]) assert.deepEqual(await visible(person, topic(north)), []);
      assert.deepEqual(await visible(2, topic(north), 'anon'), []);
      await visible(2, topic(north));
      for (const sql of [
        "insert into realtime.messages values ('fake','broadcast','refresh','{}',true)",
        "select realtime.send('{}','refresh','fake',true)",
        'select * from seat.venues',
        'select seat.refresh_discovery()',
      ])
        await assert.rejects(exec(sql), { code: '42501' });
      await exec('reset role; delete from realtime.messages');
      assert.deepEqual(await rows(`select cmd from pg_policies where schemaname='realtime'`), [
        { cmd: 'SELECT' },
      ]);
    },
  );

  await t.test(
    'unapproved venue and its pods stay silent, moves and withdrawals refresh old areas',
    async () => {
      await exec(create(q(31), pending));
      await exec(
        `update seat.venues set name='Hidden edit',approved_at=now()+interval '1 day' where id=${pending}`,
      );
      await exec(`delete from seat.pods where id=${q(31)}`);
      await expectHints();
      await exec(`update seat.venues set approved_at=now() where id=${pending}`);
      await expectHints(closed);
      await exec(`update seat.venues set area_id=${q(west)} where id=${pending}`);
      await expectHints(closed, west);
      await exec(`update seat.venues set approved_at=null where id=${pending}`);
      await expectHints(west);
      await exec(`update seat.venues set address='Updated address' where id=${hall}`);
      await expectHints(north);
    },
  );

  await t.test(
    'a rolled-back change emits nothing and a multi-row commit emits once per area',
    async () => {
      await exec('begin; ' + create(table, hall) + '; rollback');
      await expectHints();
      await exec(`begin; savepoint preview; ${create(table, hall)}; rollback to preview;
      ${create(table, hall)};
      insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
        values(${table},1,${host},2,'casual','social','either',now());
      update seat.pods set version=version+1 where id=${table};
      commit;`);
      await expectHints(north);
      await exec(`update seat.pods set venue_id=${loft} where id=${table}`);
      await expectHints(north, west);
      await exec(`update seat.pods set style='teaching' where id=${table}`);
      await expectHints(west);
    },
  );

  await t.test('seat holds, edits, expiry and release invalidate the public venue area', async () => {
    const hold = `insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,hold_until)
      values(${table},2,${guest},2,'casual','teaching','teacher',now()+interval '5 minutes')`;
    await exec(hold);
    await expectHints(west);
    await exec(`update seat.seats set hold_until=now() where player_id=${guest}`);
    await expectHints(west);
    await exec('select seat.expire()');
    await expectHints(west);
    await exec('select seat.expire()');
    await expectHints();
    await exec(hold);
    await expectHints(west);
    await exec(`update seat.seats set confirmed_at=now(),hold_until=null where player_id=${guest}`);
    await expectHints(west);
    await exec(`delete from seat.seats where player_id=${guest}`);
    await expectHints(west);
  });

  await t.test('no hints for profiles, presence, chat, safety records or attendance', async () => {
    await exec(`
      update seat.players set display_name='New private name' where id=${host};
      insert into seat.presence(player_id,area_id,expires_at,level,style,teaching,bracket)
        values(${guest},${q(west)},now()+interval '1 hour','casual','social','either',2);
      delete from seat.presence;
      insert into seat.messages(pod_id,sender_id,body,request_id)
        values(${table},${host},'Secret message',gen_random_uuid());
      insert into seat.reports(reporter_id,target_player,reason) values(${guest},${host},'Private report');
      insert into seat.choices(owner_id,action,target_player) values(${guest},'block',${host});
      update seat.seats set played_at=now() where player_id=${host};
      update seat.pods set counted_at=now() where id=${table};
    `);
    await expectHints();
  });

  await t.test(
    'cancel, delete with cascades and losing the last venue emit only empty refresh hints',
    async () => {
      await exec(`update seat.pods set cancelled_at=now() where id=${table}`);
      await expectHints(west);
      await exec(`delete from seat.pods where id=${table}`);
      await expectHints(west);
      await exec(`delete from seat.venues where id=${loft}`);
      await expectHints(west);
    },
  );
});
