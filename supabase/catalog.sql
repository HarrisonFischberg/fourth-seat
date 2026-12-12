-- Apply after operations.sql as the database owner. Auth subjects come from the gateway.
begin;
set local search_path = pg_catalog, seat, pg_temp;

alter table seat.players add column version bigint not null default 1 check (version>0);

-- No client-submitted player id, email, dates of birth or stored response bodies.
-- A request fingerprint detects payload changes without retaining names in requests.
create function seat.fingerprint(op text, key uuid, payload jsonb) returns text
language sql immutable as $$
  select op || ':' || encode(sha256(convert_to(key::text || payload::text,'UTF8')),'hex')
$$;

-- Call under the actor's player lock. Reuse the original generated ID on a retry.
create function seat.creation_id(me uuid, key uuid) returns uuid language sql volatile as $$
  select coalesce((select result_id from requests where player_id=me and request_id=key
    and expires_at>clock_timestamp()),gen_random_uuid())
$$;

create function public.fs_me() returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp();
begin
  return (select jsonb_build_object(
    'serverTime',ts,'id',p.id,'name',p.display_name,'version',p.version,'policy',p.policy_version,
    'level',p.level,'style',p.style,'teaching',p.teaching,'rangeKm',p.range_km,
    'favorites',array(select v.id from favorites f join venues v on v.id=f.venue_id
       where f.player_id=me and v.approved_at<=ts order by v.id),
    'choices',array(select jsonb_strip_nulls(jsonb_build_object(
        'action',c.action,'person',c.target_player,'game',c.target_pod))
      from choices c where c.owner_id=me order by c.action,c.target_player,c.target_pod)
  ) from players p where p.id=me);
end $$;

-- expected=0 only creates. An update must send the last observed version.
-- v1 is the fixture policy version. Replace with the approved version before release.
create function public.fs_put_me(request uuid, expected bigint, adult boolean, policy text,
  display text, skill seat.experience, game_style seat.play, teaching_role seat.role_hint,
  travel_km integer, preferred uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=auth.uid(); ts timestamptz:=clock_timestamp(); inserted boolean:=false;
  current_version bigint; signature text;
begin
  if me is null or adult is not true or policy is distinct from 'v1' or not exists(
    select 1 from auth.users u where u.id=me and u.email_confirmed_at<=ts
      and u.deleted_at is null and u.is_anonymous is false
      and (u.banned_until is null or u.banned_until<=ts)
  ) then raise exception 'ineligible' using errcode='42501'; end if;
  if display is null or length(trim(display)) not between 1 and 40 or display ~ '[[:cntrl:]]'
    or skill is null or game_style is null or teaching_role is null
    or travel_km is null or travel_km<=0 or preferred is null or cardinality(preferred)>100
    then raise exception 'invalid_profile'; end if;
  if expected=0 then
    insert into players(id,display_name,adult_at,policy_version,level,style,teaching,range_km)
      values(me,trim(display),statement_timestamp(),policy,skill,game_style,teaching_role,travel_km)
      on conflict(id) do nothing;
    inserted:=found;
  end if;
  select version into current_version from players where id=me for update;
  perform actor();
  signature:=fingerprint('profile',request,jsonb_build_array(expected,policy,trim(display),
      skill,game_style,teaching_role,travel_km,preferred));
  if not first_write(me,request,signature,me) then return public.fs_me(); end if;
  if not inserted and current_version is distinct from expected then raise exception 'stale_version'; end if;
  if exists(select 1 from unnest(preferred) x where not exists(
      select 1 from venues v where v.id=x and v.approved_at<=ts)) then raise exception 'unavailable'; end if;
  if not inserted then
    update players set display_name=trim(display), policy_version=policy, level=skill,
      style=game_style,teaching=teaching_role,range_km=travel_km,version=version+1,updated_at=ts
      where id=me;
  end if;
  delete from favorites where player_id=me;
  insert into favorites(player_id,venue_id) select distinct me,x from unnest(preferred) x;
  return public.fs_me();
end $$;

-- Cursor convention for catalog lists: pass the final id as after_id on full pages.
create function public.fs_decks(after_id uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor();
begin
  return jsonb_build_object('serverTime',clock_timestamp(),'decks',array(
    select jsonb_build_object('id',id,'name',nickname,'bracket',bracket,'version',version)
    from decks where owner_id=me and (after_id is null or id>after_id) order by id limit 50));
end $$;

-- Omit deck for creation. Stale edits can never turn into inserts.
create function public.fs_put_deck(request uuid, expected bigint, label text, power integer,
  deck uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); target uuid; signature text; d decks;
begin
  if label is null or length(trim(label)) not between 1 and 80 or label ~ '[[:cntrl:]]'
    or power is null or power not between 1 and 5 or expected is null
    or (deck is null and expected<>0) or (deck is not null and expected<1)
    then raise exception 'invalid_deck'; end if;
  perform 1 from players where id=me for update;
  target:=coalesce(deck,creation_id(me,request));
  signature:=fingerprint('deck',request,jsonb_build_array(expected,deck,trim(label),power));
  if first_write(me,request,signature,target) then
    if deck is null then
      insert into decks(id,owner_id,nickname,bracket) values(target,me,trim(label),power);
    else
      update decks set nickname=trim(label),bracket=power,updated_at=clock_timestamp(),version=version+1
        where id=target and owner_id=me and version=expected;
      if not found and exists(select 1 from decks where id=target and owner_id=me)
        then raise exception 'stale_version'; end if;
    end if;
  end if;
  select * into d from decks where id=target and owner_id=me;
  if not found then raise exception 'unavailable'; end if;
  return jsonb_build_object('serverTime',clock_timestamp(),'id',d.id,'name',d.nickname,
    'bracket',d.bracket,'version',d.version);
end $$;

create function public.fs_delete_deck(request uuid, deck uuid, expected bigint) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor();
begin
  if deck is null or expected is null or expected<1 then raise exception 'invalid_deck'; end if;
  perform 1 from players where id=me for update;
  if first_write(me,request,fingerprint('remove_deck',request,to_jsonb(expected)),deck) then
    delete from decks where id=deck and owner_id=me and version=expected;
    if not found then
      if exists(select 1 from decks where id=deck and owner_id=me) then raise exception 'stale_version'; end if;
      raise exception 'unavailable';
    end if;
  end if;
  return jsonb_build_object('id',deck,'deleted',true,'serverTime',clock_timestamp());
end $$;

create function public.fs_areas(search text default '', after_id uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare ts timestamptz:=clock_timestamp();
begin
  perform actor();
  return jsonb_build_object('serverTime',ts,'areas',array(
    select jsonb_build_object('id',a.id,'label',a.label,'region',a.region_code,'lat',a.lat,'lon',a.lon)
    from areas a where (after_id is null or a.id>after_id)
      and strpos(lower(a.label),lower(trim(search)))>0
      and exists(select 1 from venues v where v.area_id=a.id and v.approved_at<=ts)
      order by a.id limit 50));
end $$;

create function seat.venue_card(v seat.venues) returns jsonb language sql stable as $$
  select jsonb_build_object('id',v.id,'name',v.name,'area',v.area_id,'address',v.address,
    'lat',v.lat,'lon',v.lon,'zone',v.zone,'provenance',v.provenance)
$$;

create function public.fs_venues(area uuid, search text default '', after_id uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare ts timestamptz:=clock_timestamp();
begin
  perform actor();
  return jsonb_build_object('serverTime',ts,'venues',array(
    select venue_card(v) from venues v where v.area_id=area and v.approved_at<=ts
      and (after_id is null or v.id>after_id) and strpos(lower(v.name),lower(trim(search)))>0
      order by v.id limit 50));
end $$;

-- Use fs_venues for stores with no open games and fs_presence for opt-in previews.
-- No attendee IDs or deck names are needed to score candidates.
create function public.fs_nearby(area uuid, window_start timestamptz,
  window_end timestamptz, after_id uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp();
begin
  if window_start is null or window_end is null or window_start>=window_end then
    raise exception 'invalid_window'; end if;
  return jsonb_build_object('serverTime',ts,'pods',array(
    select jsonb_build_object('id',p.id,'venue',venue_card(v),'start',p.starts_at,'end',p.ends_at,
      'version',p.version,'level',p.level,'style',p.style,'bracket',p.bracket,
      'open',4-st.occupied,'confirmed',st.committed,'hasTeacher',st.has_teacher)
    from pods p join venues v on v.id=p.venue_id
    cross join lateral (
      select count(*) occupied,count(s.confirmed_at) committed,
        coalesce(bool_or(s.teaching='teacher'),false) has_teacher,
        coalesce(bool_or(s.player_id=me),false) already_joined
      from seats s where s.pod_id=p.id and (s.confirmed_at is not null or s.hold_until>ts)
    ) st
    where v.area_id=area and (after_id is null or p.id>after_id)
      and p.starts_at<window_end and p.ends_at>window_start and visible(me,p.id,ts)
      and st.occupied<4 and not st.already_joined order by p.id limit 50));
end $$;

create function public.fs_create_pod(request uuid, venue uuid, begins timestamptz, finishes timestamptz,
  deck uuid, game_style seat.play, skill seat.experience, teaching_role seat.role_hint,
  occurrence uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz; target uuid; signature text; power smallint;
begin
  perform pg_advisory_xact_lock_shared(7129,1);
  perform 1 from players where id=me for update;
  ts:=clock_timestamp();
  target:=creation_id(me,request);
  signature:=fingerprint('create_pod',request,jsonb_build_array(venue,extract(epoch from begins),
    extract(epoch from finishes),deck,game_style,skill,teaching_role,occurrence));
  if first_write(me,request,signature,target) then
    if begins is null or finishes is null or not isfinite(begins) or not isfinite(finishes)
      or begins>=finishes or finishes<=ts then raise exception 'invalid_window'; end if;
    if not exists(select 1 from venues where id=venue and approved_at<=ts) then
      raise exception 'unavailable'; end if;
    if occurrence is not null and not exists(
        select 1 from occurrences o join groups g on g.id=o.group_id
        where o.id=occurrence and g.owner_id=me and g.venue_id=venue and o.cancelled_at is null
          and o.starts_at=begins and o.ends_at=finishes and g.stopped_at is null)
      then raise exception 'unavailable'; end if;
    select bracket into power from decks where id=deck and owner_id=me;
    if power is null or game_style is null or skill is null or teaching_role is null
      then raise exception 'invalid_intent'; end if;
    insert into pods(id,host_id,venue_id,occurrence_id,starts_at,ends_at,style,level,bracket)
      values(target,me,venue,occurrence,begins,finishes,game_style,skill,power);
    insert into seats(pod_id,position,player_id,bracket,level,style,teaching,hold_until)
      values(target,1,me,power,skill,game_style,teaching_role,least(finishes,ts+interval '5 minutes'));
  end if;
  return jsonb_build_object('id',target,'roster',public.fs_roster(target));
end $$;

-- Minimal dated plans for local storage. Refresh roster separately before sharing.
create function public.fs_plans(window_start timestamptz, window_end timestamptz,
  after_id uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp();
begin
  if window_start is null or window_end is null or window_start>=window_end then
    raise exception 'invalid_window'; end if;
  return jsonb_build_object('serverTime',ts,'plans',array(
    select jsonb_build_object('id',p.id,'venue',venue_card(v),'start',p.starts_at,'end',p.ends_at,
      'version',p.version,'state',case when mine.confirmed_at is not null then 'confirmed' else 'invited' end,
      'ready',(select count(*)=4 and (p.style<>'teaching' or bool_or(s.teaching='teacher'))
        from seats s join players u on u.id=s.player_id
        where s.pod_id=p.id and s.confirmed_at is not null and u.disabled_at is null))
    from pods p join venues v on v.id=p.venue_id
    left join seats mine on mine.pod_id=p.id and mine.player_id=me
    where (after_id is null or p.id>after_id) and p.starts_at<window_end and p.ends_at>window_start
      and (mine.confirmed_at is not null or exists(select 1 from invitations i
        where i.pod_id=p.id and i.recipient_id=me and i.expires_at>ts and p.starts_at>ts))
      and visible(me,p.id,ts) order by p.id limit 50));
end $$;

revoke all on function seat.fingerprint(text,uuid,jsonb),seat.creation_id(uuid,uuid),
  seat.venue_card(seat.venues) from public,anon,authenticated;
do $$
declare rpc regprocedure;
begin
  foreach rpc in array array[
    'public.fs_me()'::regprocedure,
    'public.fs_put_me(uuid,bigint,boolean,text,text,seat.experience,seat.play,seat.role_hint,integer,uuid[])'::regprocedure,
    'public.fs_decks(uuid)'::regprocedure,
    'public.fs_put_deck(uuid,bigint,text,integer,uuid)'::regprocedure,
    'public.fs_delete_deck(uuid,uuid,bigint)'::regprocedure,
    'public.fs_areas(text,uuid)'::regprocedure,
    'public.fs_venues(uuid,text,uuid)'::regprocedure,
    'public.fs_nearby(uuid,timestamptz,timestamptz,uuid)'::regprocedure,
    'public.fs_create_pod(uuid,uuid,timestamptz,timestamptz,uuid,seat.play,seat.experience,seat.role_hint,uuid)'::regprocedure,
    'public.fs_plans(timestamptz,timestamptz,uuid)'::regprocedure]
  loop
    execute format('revoke all on function %s from public,anon,authenticated',rpc);
    execute format('grant execute on function %s to authenticated',rpc);
  end loop;
end $$;
commit;
