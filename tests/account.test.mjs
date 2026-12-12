import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const q = (n) => "'" + id(n) + "'";
const denied = { code: '42501' };

test('private export, irreversible app erasure and owner-only cleanup', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (sql) => db.exec(sql);
  const owner = (sql) => exec('reset role; ' + sql);
  const as = (person) => owner(`set test.subject='${person ? id(person) : ''}';set role authenticated`);
  const value = async (expr) => (await db.query('select ' + expr + ' as result')).rows[0].result;
  const count = (table, filter = 'true') =>
    value(`(select count(*)::int from seat.${table} where ${filter})`);
  const issue = async (person, operation) => {
    await owner('');
    return value(`seat.issue_account_ticket(${q(person)},'${operation}')`);
  };
  const get = (ticket) => value(`public.fs_export('${ticket}')`);
  const erase = (ticket, confirmed = true) =>
    value(`public.fs_delete_account('${ticket}',${confirmed})`);
  const maintain = () => exec('select * from seat.maintain_accounts()');
  await exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject',true),'')::uuid
    $$;
    create table auth.users(id uuid primary key,email_confirmed_at timestamptz,
      deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean default false);
    insert into auth.users(id,email_confirmed_at) values (${q(1)},now()),(${q(2)},now()),(${q(3)},now());
  `);
  for (const file of [
    'replica/schema',
    'supabase/operations',
    'supabase/catalog',
    'supabase/events',
    'supabase/account',
  ]) {
    await exec(await readFile(new URL('../' + file + '.sql', import.meta.url), 'utf8'));
  }
  await exec(`
    insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      select id,case when id=${q(1)} then 'Owner' else 'Unrelated player' end,now(),'v1','casual','social','either',10
      from auth.users;
    insert into seat.areas(id,label,region_code) values(${q(10)},'North','demo');
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      values(${q(11)},${q(10)},'Green Hall','Demo',0,0,'UTC','fixture',now());
    insert into seat.decks(owner_id,nickname,bracket) values (${q(1)},'Frost',2),(${q(2)},'Unrelated deck',2);
    insert into seat.favorites(player_id,venue_id) values (${q(1)},${q(11)});
    insert into seat.presence(player_id,area_id,started_at,expires_at,level,style,teaching,bracket)
      values (${q(1)},${q(10)},now(),now()+interval '2 hours','casual','social','either',2);
    insert into seat.groups(id,owner_id,name,venue_id,first_date,local_time,duration_minutes)
      values (${q(12)},${q(1)},'Fixture weekly',${q(11)},current_date+1,'19:00',90);
    insert into seat.occurrences(id,group_id,local_date,starts_at,ends_at)
      values (${q(13)},${q(12)},current_date+1,now()+interval '1 day',now()+interval '2 days');
    insert into seat.rsvps(occurrence_id,player_id) values (${q(13)},${q(1)}),(${q(13)},${q(2)});
    insert into seat.pods(id,host_id,venue_id,occurrence_id,starts_at,ends_at,style,level,bracket)
      values (${q(20)},${q(1)},${q(11)},${q(13)},now()+interval '1 day',now()+interval '2 days','social','casual',2),
        (${q(21)},${q(2)},${q(11)},null,now(),now()+interval '1 hour','social','casual',2),
        (${q(22)},${q(2)},${q(11)},null,now()-interval '169 hours',now()-interval '168 hours','social','casual',2);
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      select id,1,${q(1)},2,'casual','social','either',now() from seat.pods;
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      select id,2,${q(2)},2,'casual','social','either',now() from seat.pods;
    insert into seat.invitations(pod_id,recipient_id,expires_at)
      values (${q(20)},${q(3)},now()+interval '1 hour');
    insert into seat.messages(pod_id,sender_id,body,request_id) values
      (${q(20)},${q(1)},'My note',gen_random_uuid()),(${q(20)},${q(2)},'Unrelated note',gen_random_uuid()),
      (${q(22)},${q(1)},'Expired note',gen_random_uuid()),(${q(22)},${q(2)},'Old note',gen_random_uuid());
    insert into seat.choices(owner_id,action,target_player) values (${q(1)},'block',${q(3)});
    insert into seat.reports(reporter_id,target_player,reason,excerpt,closed_at) values
      (${q(1)},${q(3)},'My concern','Staff evidence',null),
      (${q(2)},${q(1)},'Unrelated report',null,now()-interval '719 hours'),
      (${q(1)},${q(3)},'Expired report',null,now()-interval '720 hours');
    insert into seat.requests(player_id,request_id,operation,result_id,expires_at)
      values (${q(1)},gen_random_uuid(),'Internal signature',${q(1)},now()+interval '24 hours');
    insert into seat.pilot_totals(region_code,day,played) values ('demo',current_date,6);
  `);

  await t.test(
    'anonymous and ordinary clients cannot issue, inspect or process private work',
    async () => {
      await exec('set role anon');
      await assert.rejects(get(id(30)), denied);
      await assert.rejects(erase(id(30)), denied);
      await as(1);
      await assert.rejects(value(`seat.issue_account_ticket(${q(1)},'export')`), denied);
      await assert.rejects(value(`seat.finish_account_deletion(${q(2)})`), denied);
      await assert.rejects(maintain(), denied);
      for (const table of ['account_tickets', 'pending_erasure']) {
        await assert.rejects(exec('select * from seat.' + table), denied);
      }
    },
  );

  await t.test('one use, five minute, purpose-bound and subject-bound tickets', async () => {
    const old = await issue(1, 'export'),
      ticket = await issue(1, 'export');
    assert.equal(
      await value(
        "(select expires_at>now()+interval '4 minutes' and expires_at<=now()+interval '5 minutes' from seat.account_tickets)",
      ),
      true,
    );
    await as(1);
    await assert.rejects(get(old), denied);
    await as(2);
    await assert.rejects(get(ticket), denied);
    await as(1);
    await assert.rejects(erase(ticket), denied);
    const data = await get(ticket);
    assert.equal(data.profile.name, 'Owner');
    assert.deepEqual(data.favorites, [id(11)]);
    assert.deepEqual(
      data.decks.map((d) => d.name),
      ['Frost'],
    );
    assert.equal(data.presence.area, id(10));
    assert.equal(data.groups[0].name, 'Fixture weekly');
    assert.equal(data.rsvps.length, 1);
    assert.equal(data.seats.length, 2);
    assert.equal(data.messages[0].body, 'My note');
    assert.equal(data.reportsSubmitted[0].reason, 'My concern');
    const text = JSON.stringify(data);
    assert.doesNotMatch(
      text,
      /Unrelated|Expired|Staff evidence|Internal signature|digest|ticket|session/i,
    );
    for (const forbidden of [id(2), id(3), ticket]) assert.ok(!text.includes(forbidden));
    await assert.rejects(get(ticket), denied);
    const stale = await issue(1, 'export');
    await owner('update seat.account_tickets set expires_at=now()');
    await as(1);
    await assert.rejects(get(stale), denied);
    const revoked = await issue(2, 'export');
    await owner(`update auth.users set banned_until=now()+interval '1 day' where id=${q(2)}`);
    await as(2);
    await assert.rejects(get(revoked), denied);
    await owner(`update auth.users set banned_until=null where id=${q(2)}`);
  });

  await t.test('app erasure revokes access, cancels hosted dates and reopens other tables', async () => {
    const ticket = await issue(1, 'delete');
    await as(1);
    await assert.rejects(erase(ticket, false), /confirmation_required/);
    await assert.rejects(erase(ticket, null), /confirmation_required/);
    const receipt = await erase(ticket);
    assert.ok(receipt.receipt);
    assert.equal(receipt.identityRemovalPending, true);
    await assert.rejects(erase(ticket), denied);
    await assert.rejects(value('public.fs_me()'), denied);
    await assert.rejects(
      value(`public.fs_put_me(gen_random_uuid(),0,true,'v1','Copy','casual','social','either',20)`),
      denied,
    );
    await as(2);
    const view = await value(`public.fs_roster(${q(21)})`);
    assert.equal(view.version, 2);
    assert.equal(view.seats[0].state, 'open');
    assert.equal(view.seats[1].player, id(2));
    await assert.rejects(value(`public.fs_roster(${q(20)})`), /unavailable/);
    await owner('');
    assert.equal(await count('players'), 2);
    for (const table of ['favorites', 'presence', 'choices', 'requests', 'invitations', 'rsvps']) {
      assert.equal(await count(table), 0, table);
    }
    assert.equal(await count('decks'), 1);
    assert.equal(await count('messages', 'sender_id=' + q(1)), 0);
    assert.equal(await count('messages', 'sender_id=' + q(2)), 2);
    assert.equal(
      await count('groups', "owner_id is null and stopped_at is not null and name='Deleted group'"),
      1,
    );
    assert.equal(await count('occurrences', 'cancelled_at is not null'), 1);
    assert.equal(await count('reports', 'reporter_id is null'), 2);
    assert.equal(await count('reports', 'target_player is null'), 1);
    assert.equal(await count('pending_erasure'), 1);
    assert.equal(await value(`seat.finish_account_deletion(${q(1)})`), false);
    assert.equal(await value('(select count(*)::int from auth.users)'), 3);
  });

  await t.test(
    'maintenance honors retention cutoffs, retries and provider deletion acknowledgment',
    async () => {
      await owner(`update seat.account_tickets set expires_at=now();
      update seat.pods set cancelled_at=now()-interval '168 hours' where id=${q(20)}`);
      await maintain();
      await maintain();
      assert.equal(await count('account_tickets'), 0);
      assert.equal(await count('reports'), 2);
      assert.equal(await count('messages'), 0);
      assert.equal(await count('pods'), 1);
      assert.equal(await count('pending_erasure'), 1);
      assert.equal(await count('pilot_totals', 'played=6'), 1);
      await owner(`update auth.users set deleted_at=now() where id=${q(1)}`);
      assert.equal(await value(`seat.finish_account_deletion(${q(1)})`), true);
      assert.equal(await value(`seat.finish_account_deletion(${q(1)})`), false);
      assert.equal(await count('pending_erasure'), 0);
      await as(1);
      await assert.rejects(
        value(`public.fs_put_me(gen_random_uuid(),0,true,'v1','Copy','casual','social','either',20)`),
        denied,
      );
    },
  );
});
