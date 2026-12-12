// Opt-in integration test. Requires the isolated tools documented in docs/race-results.md.
// Never connects to the user's databases. Unix socket inside a private temporary directory only.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tools = join(root, '.local/race');
const { Client } = createRequire(join(tools, 'package.json'))('./node_modules/pg');
const bin = join(tools, 'node_modules/@embedded-postgres', process.platform+'-'+process.arch, 'native/bin');
const host = await mkdtemp(join(tools, 'r-'));
const data = join(host, 'db');
const user = 'fixture';
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const connections = [];
let server, exited, stopped = false, interrupted = false;
const onInterrupt = () => { interrupted = true; };
process.once('SIGINT', onInterrupt);
process.once('SIGTERM', onInterrupt);

async function connect() {
  const client = new Client({
    host, port: 5432, user, database: 'postgres', ssl: false,
    connectionTimeoutMillis: 1500, statement_timeout: 10000, application_name:'fourth-seat-race',
  });
  await client.connect();
  connections.push(client);
  return client;
}

async function start() {
  assert.ok(Buffer.byteLength(join(host, '.s.PGSQL.5432.lock')) < 104, 'Checkout path too long for Unix sockets');
  const env = {PATH: process.env.PATH, LC_ALL:'C', TZ:'UTC', HOME:host};
  execFileSync(join(bin,'initdb'), ['-D',data,'-U',user,'-E','UTF8','--auth-local=trust','--auth-host=reject'], {env});
  server = spawn(join(bin,'postgres'), ['-D',data,'-c','listen_addresses=', '-k',host,
    '-c','unix_socket_permissions=0700','-c','log_min_messages=fatal','-c','log_min_error_statement=panic'],
    {env,stdio:['ignore','ignore','inherit']});
  exited = new Promise(resolve => {
    server.once('exit',(code,signal) => { stopped = true; resolve({code,signal}); });
    server.once('error',error => { stopped = true; resolve({error}); });
  });
  for (let i=0; i<200 && !stopped && !interrupted; i++) {
    try { return await connect(); } catch (e) {
      if (!['ENOENT','ECONNREFUSED','57P03'].includes(e.code)) throw e;
      await delay(50);
    }
  }
  throw Error('Local PostgreSQL did not start');
}

async function setup(owner) {
  const {rows:[info]} = await owner.query(
    "select current_setting('server_version') as version, current_setting('listen_addresses') as listen, inet_server_addr() as ip");
  assert.equal(info.listen,'');
  assert.equal(info.ip,null);
  console.log('PostgreSQL', info.version, 'private Unix socket, TCP disabled');
  await owner.query(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.subject', true),'')::uuid
    $$;
  `);
  for (const path of ['replica/schema.sql','supabase/operations.sql']) {
    const sql = await readFile(join(root,path),'utf8');
    console.log(path,createHash('sha256').update(sql).digest('hex'));
    await owner.query(sql);
  }
  for (let i=1; i<=5; i++) {
    await owner.query(`insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      values ($1,$2,now(),'v1','casual','social','either',10)`,[id(i),'P'+i]);
    await owner.query("insert into seat.decks(id,owner_id,nickname,bracket) values ($1,$2,'Demo',2)",[id(i+100),id(i)]);
  }
  await owner.query("insert into seat.areas(id,label,region_code) values ($1,'North','demo')",[id(10)]);
  await owner.query(`insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
    values ($1,$2,'Hall','Fixture',0,0,'UTC','demo',now())`,[id(11),id(10)]);
}

async function participant(n) {
  const client = await connect();
  const {rows:[{pid}]} = await client.query("select pg_backend_pid() as pid, set_config('test.subject',$1,false)",[id(n)]);
  await client.query('set role authenticated');
  const seat = async (game, action, version, key=randomUUID()) => (await client.query(
    "select public.fs_seat($1,$2,$3,$4,$5,'social','casual','either') as result",
    [game,action,version,key,id(100+n)])).rows[0].result;
  const roster = async game => (await client.query('select public.fs_roster($1) as result',[game])).rows[0].result;
  return {pid, n, seat, roster};
}

async function race(owner, clients, round) {
  if (interrupted) throw Error('Interrupted');
  const game = randomUUID();
  await owner.query(`insert into seat.pods(id,host_id,venue_id,starts_at,ends_at,style,level,bracket)
    values ($1,$2,$3,now(),now()+interval '1 hour','social','casual',2)`, [game,id(1),id(11)]);
  await owner.query(`insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
    select $1,n,player,2,'casual','social','either',now() from unnest($2::uuid[]) with ordinality as p(player,n)`,
    [game,[id(1),id(2),id(3)]]);
  const order = round % 2 ? clients : [...clients].reverse();
  const keys = [randomUUID(),randomUUID()];
  // Keep both client transactions pending until PostgreSQL confirms both are
  // waiting on a lock. Promise.all alone cannot demonstrate overlapping queries.
  await owner.query('begin');
  await owner.query('select id from seat.pods where id=$1 for update',[game]);
  const pending = Promise.allSettled(order.map((c,i) => c.seat(game,'request',1,keys[i])));
  try {
    const deadline = performance.now()+5000;
    for (;;) {
      const {rows} = await owner.query(`select cardinality(pg_blocking_pids(pid)) > 0 as waiting
        from unnest($1::int[]) as clients(pid)`, [order.map(c=>c.pid)]);
      if (rows.length===2 && rows.every(r=>r.waiting)) break;
      assert.ok(!interrupted && performance.now()<deadline,'Both participants must overlap before release');
      await delay(1);
    }
  } finally {
    await owner.query('rollback');
  }
  const results = await pending;
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const winner = results.findIndex(r=>r.status==='fulfilled');
  const loser = 1-winner;
  assert.equal(results[loser].reason.message,'stale_version');
  assert.equal(results[loser].reason.code,'P0001');
  const win = order[winner], lose = order[loser];
  const held = results[winner].value;
  assert.equal(held.version,2);
  assert.equal(held.ready,false);
  assert.equal(held.seats[3].state,'held');
  assert.equal(held.seats[3].player,id(win.n));
  const retry = await win.seat(game,'request',1,keys[winner]);
  assert.equal(retry.version,2);
  assert.deepEqual(retry.seats,held.seats);
  const view = await lose.roster(game);
  assert.equal(view.version,2);
  assert.equal(view.seats[3].holdUntil,null);
  await assert.rejects(lose.seat(game,'request',2),{message:'full'});
  const confirmed = await win.seat(game,'confirm',2);
  assert.equal(confirmed.version,3);
  assert.equal(confirmed.ready,true);
  const expected = [1,2,3,win.n].map(id);
  for (const snapshot of [confirmed, await lose.roster(game)]) {
    assert.equal(snapshot.ready,true);
    assert.deepEqual(snapshot.seats.map(s=>s.player),expected);
    assert.ok(snapshot.seats.every(s=>s.state==='confirmed'));
  }
  const {rows} = await owner.query('select player_id from seat.seats where pod_id=$1 order by position',[game]);
  assert.deepEqual(rows.map(r=>r.player_id),expected);
  await win.seat(game,'leave',3);
  const reopened = await lose.roster(game);
  assert.equal(reopened.version,4);
  assert.equal(reopened.ready,false);
  assert.equal(reopened.seats[3].state,'open');
  assert.deepEqual(reopened.seats.slice(0,3).map(s=>s.player),expected.slice(0,3));
  return win.n;
}

try {
  const owner = await start();
  await setup(owner);
  const clients = await Promise.all([participant(4),participant(5)]);
  assert.notEqual(clients[0].pid,clients[1].pid);
  const wins = {4:0,5:0};
  const startTime = performance.now();
  for (let i=0;i<100;i++) wins[await race(owner,clients,i)]++;
  console.log(JSON.stringify({races:100,verifiedOverlaps:100,wins,elapsedMs:Math.round(performance.now()-startTime)}));
} finally {
  await Promise.allSettled(connections.map(c=>c.end()));
  if (server) {
    if (!stopped) server.kill('SIGINT');
    const result = await exited;
    assert.equal(result.code,0,'PostgreSQL must stop cleanly');
  }
  await rm(host,{recursive:true,force:true});
  console.log('Temporary PostgreSQL stopped and fixture directory removed.');
}
