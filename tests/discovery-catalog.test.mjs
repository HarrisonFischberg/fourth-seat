import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import * as discovery from '../src/domain/discovery.ts';

// Run the production TypeScript decoders. Replace only the native network boundary.
const { outputText } = ts.transpileModule(
  await readFile(new URL('../src/live/catalog.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
);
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
    assert.ok(Object.hasOwn(imports, name));
    return imports[name];
  });
  return api;
}

const window_start = '2090-01-01T00:00:00.000Z';
const window_end = '2090-01-02T00:00:00.000Z';
const from = Date.parse(window_start);
const to = Date.parse(window_end);

test('public area centers and multi-page discovery over authenticated PostgreSQL RPCs', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select md5('viewer')::uuid
    $$;
  `);
  for (const file of ['replica/schema', 'supabase/operations', 'supabase/catalog']) {
    await db.exec(await readFile(new URL('../' + file + '.sql', import.meta.url), 'utf8'));
  }
  await db.exec(`
    insert into seat.players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      select md5(n)::uuid,n,now(),'v1','casual','social','either',10
      from unnest(array['viewer','host']) as n;
    insert into seat.areas(id,label,region_code)
      select md5('area'||n)::uuid,'North '||n,'demo' from generate_series(1,102) n;
    insert into seat.areas(id,label,region_code) values(md5('south')::uuid,'South','demo');
    update seat.areas set lat=0,lon=0 where label='North 1';
    update seat.areas set lat=90,lon=-180 where label='North 2';
    update seat.areas set lat=-90,lon=180 where label='North 3';
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      select md5('main'||label)::uuid,id,'Hall','Demo',-90,180,'UTC','fixture',
        case when label='North 102' then null else now() end from seat.areas;
    insert into seat.venues(id,area_id,name,address,lat,lon,zone,provenance,approved_at)
      select md5('shop'||n)::uuid,md5('area1')::uuid,'Shop '||n,'Demo',90,-180,'UTC','fixture',
        case when n=100 then null else now() end from generate_series(1,100) n;
    insert into seat.pods(id,host_id,venue_id,starts_at,ends_at,style,level,bracket)
      select md5('pod'||n)::uuid,md5('host')::uuid,md5('shop1')::uuid,
        '2090-01-01 12:00Z'::timestamptz, '2090-01-01 14:00Z'::timestamptz,'social','casual',2
      from generate_series(1,104) n;
    update seat.pods set starts_at='2090-01-02 00:00Z',ends_at='2090-01-02 01:00Z'
      where id=md5('pod104')::uuid;
    insert into seat.seats(pod_id,position,player_id,bracket,level,style,teaching,confirmed_at)
      select id,1,host_id,2,'casual','social','either',now() from seat.pods;
    insert into seat.choices(owner_id,action,target_pod) values(auth.uid(),'hide',md5('pod103')::uuid);
  `);

  for (const coordinate of [
    'null,0',
    '0,null',
    '-90.01,0',
    '90.01,0',
    '0,-180.01',
    '0,180.01',
    "'Infinity',0",
    "0,'NaN'",
  ]) {
    await assert.rejects(
      db.exec(
        "insert into seat.areas(label,region_code,lat,lon) values ('Invalid','test'," + coordinate + ')',
      ),
      { code: '23514' },
    );
  }
  for (const pair of ['lat=90.01', 'lon=-180.01', "lat='NaN'", "lon='Infinity'"]) {
    await assert.rejects(db.exec('update seat.venues set ' + pair), { code: '23514' });
  }
  const ids = async (sql) => (await db.query(sql)).rows.map((row) => row.id);
  const areaIds = await ids("select md5('area'||n)::uuid id from generate_series(1,101) n order by id");
  const venueIds = await ids(`select id from seat.venues where area_id=md5('area1')::uuid
    and approved_at is not null order by id`);
  const podIds = await ids("select md5('pod'||n)::uuid id from generate_series(1,102) n order by id");
  await db.exec('set role authenticated');
  await assert.rejects(db.exec('update seat.areas set lat=10,lon=20'), { code: '42501' });

  const calls = [];
  const api = catalog(async (name, args) => {
    calls.push([name, args]);
    assert.ok(['fs_areas', 'fs_venues', 'fs_nearby'].includes(name));
    const params = Object.keys(args).map((key, index) => key + ' => $' + (index + 1));
    const result = await db.query(
      'select public.' + name + '(' + params.join(',') + ') page',
      Object.values(args),
    );
    return result.rows[0].page;
  });
  const search = ' NoRth ';
  const areas = await api.allAreas(search);
  assert.deepEqual(
    areas.map((item) => item.id),
    areaIds,
  );
  const centers = Object.fromEntries(areas.map((a) => [a.label, [a.lat, a.lon]]));
  assert.deepEqual(centers['North 1'], [0, 0]);
  assert.deepEqual(centers['North 2'], [90, -180]);
  assert.deepEqual(centers['North 3'], [-90, 180]);
  assert.deepEqual(centers['North 4'], [null, null]);
  const area = areas.find((a) => a.label === 'North 1').id;
  const venues = await api.allVenues(area);
  assert.equal(venues.length, 100);
  assert.deepEqual(
    venues.map((v) => v.id),
    venueIds,
  );
  const games = await api.allNearby(area, from, to);
  assert.deepEqual(
    games.map((p) => p.id),
    podIds,
  );
  assert.ok(games.every((p) => p.venue.area === area && p.open === 3));
  const pages = (name, args, ids) =>
    [null, ids[49], ids[99]].map((after_id) => [name, { ...args, after_id }]);
  assert.deepEqual(calls, [
    ...pages('fs_areas', { search }, areaIds),
    ...pages('fs_venues', { area, search: '' }, venueIds),
    ...pages('fs_nearby', { area, window_start, window_end }, podIds),
  ]);
});

test('coordinate readers reject incomplete pairs, out-of-range values and non-finite numbers', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  for (const [lat, lon] of [
    [null, 0],
    [0, null],
    [undefined, undefined],
    [90.01, 0],
    [-90.01, 0],
    [0, -180.01],
    [0, 180.01],
    [NaN, 0],
    [0, Infinity],
    ['0', 0],
  ]) {
    const venue = {
      id,
      area: id,
      name: 'Hall',
      address: 'Demo',
      lat,
      lon,
      zone: 'UTC',
      provenance: 'fixture',
    };
    const api = catalog(async () => ({
      serverTime: window_start,
      areas: [{ id, label: 'North', region: 'demo', lat, lon }],
      venues: [venue],
      pods: [
        {
          id,
          venue,
          start: window_start,
          end: window_end,
          version: 1,
          level: 'casual',
          style: 'social',
          bracket: 2,
          open: 3,
          confirmed: 1,
          hasTeacher: false,
        },
      ],
    }));
    await assert.rejects(api.allAreas(''), { code: 'invalid_response' });
    await assert.rejects(api.allVenues(id), { code: 'invalid_response' });
    await assert.rejects(api.allNearby(id, from, to), { code: 'invalid_response' });
  }
});
