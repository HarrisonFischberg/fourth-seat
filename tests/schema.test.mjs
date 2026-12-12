import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('design schema in disposable PostgreSQL', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile(new URL('../replica/schema.sql', import.meta.url), 'utf8'));
  await db.exec('set search_path = seat, public');
  const tables = await db.query("select tablename, rowsecurity from pg_tables where schemaname='seat'");
  assert.equal(tables.rows.length, 17);
  assert.ok(tables.rows.every((r) => r.rowsecurity));
  const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const exec = (sql) => db.exec(sql);
  for (let i = 1; i <= 5; i++)
    await exec(`insert into players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
    values ('${id(i)}','Player ${i}',now(),'test','casual','social','either',10)`);
  await exec(`insert into areas(id,label,region_code) values ('${id(6)}','North','demo');
    insert into venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      values ('${id(7)}','${id(6)}','Test Hall','Demo',0,0,'UTC','fixture',now());
    insert into pods(id,venue_id,starts_at,ends_at,style,level,bracket)
      values ('${id(8)}','${id(7)}',now(),now()+interval '1 hour','social','casual',2)`);
  await t.test('invitations do not reserve seats', async () => {
    await exec(
      `insert into invitations(pod_id,recipient_id,expires_at) values ('${id(8)}','${id(5)}',now()+interval '1 hour')`,
    );
    assert.equal((await db.query('select * from seats')).rows.length, 0);
  });
  const claim = (i, p) =>
    exec(`insert into seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      values ('${id(8)}',${p},'${id(i)}',2,'casual','social','either',now())`);
  await t.test('unique players and four numbered seats', async () => {
    await claim(1, 1);
    await assert.rejects(claim(1, 2), { code: '23505' });
    for (let n = 2; n <= 4; n++) await claim(n, n);
    await assert.rejects(claim(5, 4), { code: '23505' });
    await assert.rejects(claim(5, 5), { code: '23514' });
    await exec('delete from seats where position=4');
    await claim(5, 4);
    assert.equal((await db.query('select count(*)::int n from seats')).rows[0].n, 4);
  });
  await t.test('two-hour ceiling and one current area', async () => {
    const publish = (seconds) =>
      exec(`insert into presence(player_id,area_id,expires_at,level,style,teaching,bracket)
      values ('${id(1)}','${id(6)}',now()+interval '${seconds} seconds','casual','social','either',2)`);
    await assert.rejects(publish(7201), { code: '23514' });
    await publish(7200);
    await assert.rejects(publish(30), { code: '23505' });
  });
  await t.test('deck bracket bounds', async () => {
    for (const n of [0, 6])
      await assert.rejects(
        exec(`insert into decks(owner_id,nickname,bracket) values ('${id(1)}','Demo',${n})`),
        { code: '23514' },
      );
  });
  await t.test('a role granted select alone sees no private rows', async () => {
    await exec(
      'create role fixture_reader; grant usage on schema seat to fixture_reader; grant select on all tables in schema seat to fixture_reader; set role fixture_reader',
    );
    for (const table of ['players', 'presence', 'seats'])
      assert.equal((await db.query('select * from ' + table)).rows.length, 0);
    await exec('reset role');
  });
});
