-- Apply as the owner immediately after replica/schema.sql in an isolated database.
-- Only the explicit public RPCs below are available to authenticated clients.
begin;
set local search_path = pg_catalog, seat, pg_temp;

create function seat.actor() returns uuid language plpgsql stable as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (
    select 1 from players where id=me and disabled_at is null and adult_at<=statement_timestamp()
  ) then raise exception 'ineligible' using errcode='42501'; end if;
  return me;
end $$;

create function seat.blocked(a uuid,b uuid) returns boolean language sql stable as $$
  select exists (select 1 from choices where action='block' and
    ((owner_id=a and target_player=b) or (owner_id=b and target_player=a)))
$$;

-- Anonymous operation signatures only. Never save profiles, reports or chat text.
create function seat.first_write(me uuid, key uuid, signature text, target uuid)
returns boolean language plpgsql as $$
begin
  if key is null then raise exception 'request_required'; end if;
  delete from requests where player_id=me and request_id=key and expires_at<=clock_timestamp();
  insert into requests(player_id,request_id,operation,result_id,expires_at)
    values (me,key,signature,target,clock_timestamp()+interval '24 hours')
    on conflict do nothing;
  if found then return true; end if;
  if not exists (select 1 from requests where player_id=me and request_id=key
    and operation=signature and result_id is not distinct from target)
  then raise exception 'request_conflict'; end if;
  return false;
end $$;

create function seat.visible(me uuid, game uuid, at_time timestamptz) returns boolean
language sql stable as $$
  select exists (
    select 1 from pods p join venues v on v.id=p.venue_id
      join players h on h.id=p.host_id
    where p.id=game and p.cancelled_at is null and p.ends_at>at_time
      and h.disabled_at is null and v.approved_at<=at_time
      and (p.occurrence_id is null or exists (select 1 from occurrences o
        where o.id=p.occurrence_id and o.cancelled_at is null))
      and not blocked(me,p.host_id)
      and not exists (select 1 from seats s where s.pod_id=p.id
        and (s.confirmed_at is not null or s.hold_until>at_time)
        and blocked(me,s.player_id))
      and not exists (select 1 from seats s where s.pod_id=p.id
        and s.player_id=p.host_id and s.hold_until<=at_time)
      and not exists (select 1 from choices c where c.owner_id=me and c.action='hide'
        and (c.target_pod=game or c.target_player=p.host_id or exists (
          select 1 from seats s where s.pod_id=game and s.player_id=c.target_player
            and (s.confirmed_at is not null or s.hold_until>at_time))))
  )
$$;

create function public.fs_roster(game uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp(); result jsonb;
begin
  if not visible(me,game,ts) then raise exception 'unavailable'; end if;
  select jsonb_build_object(
    'version',p.version,'serverTime',ts,'organizer',p.host_id,
    'ready',count(u.id)=4 and count(s.confirmed_at)=4 and (p.style<>'teaching' or bool_or(s.teaching='teacher')),
    'seats',jsonb_agg(jsonb_build_object('position',n,'player',u.id,'name',u.display_name,
      'state',case when s.player_id is not null and u.id is null then 'unavailable'
                   when s.confirmed_at is not null then 'confirmed'
                   when s.hold_until>ts then 'held' else 'open' end,
      'bracket',case when u.id is not null then s.bracket end,
      'level',case when u.id is not null then s.level end,
      'style',case when u.id is not null then s.style end,
      'teaching',case when u.id is not null then s.teaching end,
      'holdUntil',case when s.player_id=me then s.hold_until end) order by n))
    into result
    from pods p cross join generate_series(1,4) as n
      left join seats s on s.pod_id=p.id and s.position=n
        and (s.confirmed_at is not null or s.hold_until>ts)
      left join players u on u.id=s.player_id and u.disabled_at is null
    where p.id=game group by p.id;
  return result;
end $$;

-- Produce a share preview from one read snapshot. Membership, visibility and
-- names are checked together, including on a second read before native sharing.
create function public.fs_share_plan(game uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=statement_timestamp(); result jsonb;
begin
  select jsonb_build_object(
    'version',p.version,'serverTime',ts,'start',p.starts_at,'end',p.ends_at,
    'venue',v.name,'address',v.address,'zone',v.zone,
    'players',jsonb_agg(jsonb_build_object('position',s.position,'name',u.display_name)
                        order by s.position))
    into result
    from pods p join venues v on v.id=p.venue_id
      join seats s on s.pod_id=p.id and s.confirmed_at<=ts
      join players u on u.id=s.player_id and u.disabled_at is null and u.adult_at<=ts
    where p.id=game and visible(me,p.id,ts)
    group by p.id,v.id
    having bool_or(s.player_id=me);
  if result is null then raise exception 'unavailable'; end if;
  return result;
end $$;

-- Caller holds the pod row lock. There is no successor consent field yet.
-- Cancel rather than assigning the organizer role without consent.
create function seat.withdraw(game uuid,who uuid) returns void language plpgsql as $$
begin
  delete from seats where pod_id=game and player_id=who;
  if found then
    update pods set version=version+1, updated_at=clock_timestamp(),
      cancelled_at=case when host_id=who then clock_timestamp() else cancelled_at end where id=game;
    if exists (select 1 from pods where id=game and cancelled_at is not null) then
      delete from invitations where pod_id=game;
    end if;
  end if;
end $$;

create function public.fs_seat(game uuid, action text, expected bigint, request uuid,
  deck uuid default null, game_style seat.play default null, skill seat.experience default null,
  teaching_role seat.role_hint default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); p pods; ts timestamptz; pos integer; power smallint; fresh boolean;
begin
  if action is null or action not in ('request','confirm','leave') then raise exception 'invalid_action'; end if;
  -- Shared by independent games. A safety change takes the exclusive lock.
  perform pg_advisory_xact_lock_shared(7129,1);
  select * into p from pods where id=game for update;
  ts:=clock_timestamp();
  if p.id is null then raise exception 'unavailable'; end if;
  -- A hide must never trap someone in a seat. Leaving returns no other player's data.
  if action<>'leave' and not visible(me,game,ts) then raise exception 'unavailable'; end if;
  fresh:=first_write(me,request,jsonb_build_array('seat',action,expected,deck,game_style,skill,teaching_role)::text,game);
  if action='leave' then
    if fresh then
      if not exists(select 1 from seats where pod_id=game and player_id=me) then raise exception 'unavailable'; end if;
      if expected is distinct from p.version then raise exception 'stale_version'; end if;
      perform withdraw(game,me);
    end if;
    return jsonb_build_object('left',true);
  end if;
  if not fresh then return public.fs_roster(game); end if;
  if action='confirm' and not exists(select 1 from seats where pod_id=game and player_id=me and hold_until>ts)
    then raise exception 'hold_expired'; end if;
  if expected is distinct from p.version then raise exception 'stale_version'; end if;
  delete from seats where pod_id=game and hold_until<=ts;
  if action='request' then
    select bracket into power from decks where id=deck and owner_id=me;
    if power is distinct from p.bracket or game_style is distinct from p.style
      or skill is null or teaching_role is null then raise exception 'incompatible'; end if;
    if exists(select 1 from seats where pod_id=game and player_id=me) then raise exception 'already_seated'; end if;
    select min(n) into pos from generate_series(1,4) n where not exists
      (select 1 from seats where pod_id=game and position=n);
    if pos is null then raise exception 'full'; end if;
    if p.style='teaching' and teaching_role<>'teacher'
      and (select count(*) from seats where pod_id=game)=3
      and not exists(select 1 from seats where pod_id=game and teaching='teacher')
      then raise exception 'teacher_required'; end if;
    insert into seats(pod_id,position,player_id,bracket,level,style,teaching,hold_until)
      values(game,pos,me,power,skill,game_style,teaching_role,least(p.ends_at,ts+interval '5 minutes'));
    delete from invitations where pod_id=game and recipient_id=me;
  else
    update seats set confirmed_at=ts,hold_until=null,updated_at=ts where pod_id=game and player_id=me;
  end if;
  update pods set version=version+1,updated_at=ts where id=game;
  return public.fs_roster(game);
end $$;

create function public.fs_set_presence(area uuid, request uuid, deck uuid default null,
  game_style seat.play default null, skill seat.experience default null,
  teaching_role seat.role_hint default null) returns timestamptz
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz; expiry timestamptz; power smallint;
begin
  perform 1 from players where id=me for update;
  ts:=clock_timestamp();
  if first_write(me,request,jsonb_build_array('presence',deck,game_style,skill,teaching_role)::text,null) then
    if area is null then
      delete from presence where player_id=me;
    else
      select bracket into power from decks where id=deck and owner_id=me;
      if power is null or game_style is null or skill is null or teaching_role is null
        or not exists(select 1 from areas where id=area) then raise exception 'invalid_intent'; end if;
      delete from presence where player_id=me;
      insert into presence(player_id,area_id,started_at,expires_at,level,style,teaching,bracket)
        values(me,area,ts,ts+interval '2 hours',skill,game_style,teaching_role,power);
    end if;
  end if;
  select expires_at into expiry from presence where player_id=me and expires_at>ts;
  return expiry;
end $$;

create function public.fs_presence(area uuid) returns table(
  player uuid, name text, level seat.experience, style seat.play, teaching seat.role_hint, bracket smallint, valid_ms integer)
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor();
begin
  return query select p.player_id,u.display_name,p.level,p.style,p.teaching,p.bracket::smallint,
    -- Limit preview lifetime without exposing the full sharing window.
    greatest(0,least(15000,floor(extract(epoch from (p.expires_at-clock_timestamp()))*1000)::integer))
    from presence p join players u on u.id=p.player_id
    where p.area_id=area and u.disabled_at is null and p.expires_at>clock_timestamp()
      and not blocked(me,p.player_id) and not exists(
        select 1 from choices c where c.owner_id=me and c.target_player=p.player_id and c.action='hide')
    order by p.player_id limit 100;
end $$;

create function public.fs_safety(action text, request uuid, person uuid default null,
  game uuid default null, reason_text text default null, acknowledge_leave boolean default false)
returns uuid language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz; shared_game uuid;
begin
  if num_nonnulls(person,game)<>1 or person=me or action is null
    or action not in ('block','unblock','hide','restore','report')
    or (action in ('block','unblock') and person is null) then raise exception 'invalid_target'; end if;
  perform pg_advisory_xact_lock(7129,1);
  ts:=clock_timestamp();
  if not first_write(me,request,'safety:'||action,coalesce(person,game)) then return request; end if;
  if action in ('unblock','restore') then
    delete from choices c where c.owner_id=me and c.action=case when $1='unblock' then 'block' else 'hide' end
      and c.target_player is not distinct from person and c.target_pod is not distinct from game;
    return request;
  end if;
  if game is not null and not visible(me,game,ts) then raise exception 'unavailable'; end if;
  if person is not null and not exists (
    select 1 from players u where u.id=person and u.disabled_at is null and not blocked(me,person)
      and (exists(select 1 from presence where player_id=person and expires_at>ts)
        or exists(select 1 from seats where player_id=person and (confirmed_at is not null or hold_until>ts)
          and visible(me,pod_id,ts)))
  ) then raise exception 'unavailable'; end if;

  if action='report' then
    if reason_text is null or length(trim(reason_text)) not between 1 and 500 then raise exception 'invalid_reason'; end if;
    insert into reports(reporter_id,target_player,target_pod,reason) values(me,person,game,trim(reason_text));
    return request;
  end if;
  if action='block' then
    for shared_game in
      select p.id from pods p join seats m on m.pod_id=p.id and m.player_id=me
        join seats other on other.pod_id=p.id and other.player_id=person
      where p.cancelled_at is null and p.ends_at>ts
        and (m.confirmed_at is not null or m.hold_until>ts)
        and (other.confirmed_at is not null or other.hold_until>ts)
      order by p.id for update of p
    loop
      if acknowledge_leave is not true then raise exception 'must_confirm_departure'; end if;
      perform withdraw(shared_game,me);
    end loop;
    delete from invitations i using pods p where i.pod_id=p.id and
      ((p.host_id=me and i.recipient_id=person) or (p.host_id=person and i.recipient_id=me));
  end if;
  insert into choices(owner_id,action,target_player,target_pod) values(me,action,person,game)
    on conflict do nothing;
  return request;
end $$;

create function seat.require_chat(me uuid,game uuid) returns void language plpgsql as $$
begin
  if not visible(me,game,clock_timestamp()) or not exists
    (select 1 from seats where pod_id=game and player_id=me and confirmed_at is not null)
  then raise exception 'unavailable'; end if;
end $$;

create function public.fs_chat(game uuid) returns table(
  message_id uuid, sender uuid, body text, sent_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor();
begin
  perform require_chat(me,game);
  return query select m.id,m.sender_id,m.body,m.created_at from messages m
    where m.pod_id=game and not blocked(me,m.sender_id) order by m.created_at desc,m.id desc limit 100;
end $$;

create function public.fs_send(game uuid, request uuid, content text) returns uuid
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); receipt uuid;
begin
  perform pg_advisory_xact_lock_shared(7129,1);
  perform 1 from pods where id=game for update;
  perform require_chat(me,game);
  if request is null or content is null or length(trim(content)) not between 1 and 1000
    then raise exception 'invalid_message'; end if;
  perform 1 from players where id=me for update;
  select id into receipt from messages where sender_id=me and request_id=request and pod_id=game;
  if found then return receipt; end if;
  if (select count(*) from messages where sender_id=me and created_at>clock_timestamp()-interval '1 minute')>=20
    then raise exception 'rate_limited'; end if;
  insert into messages(pod_id,sender_id,body,request_id) values(game,me,trim(content),request) returning id into receipt;
  return receipt;
end $$;

-- Trusted maintenance job only. Authorization on reads does not depend on this running.
create function seat.expire() returns void language plpgsql
set search_path=pg_catalog,seat,pg_temp as $$
declare game uuid; ts timestamptz:=clock_timestamp();
begin
  delete from presence where expires_at<=ts;
  delete from requests where expires_at<=ts;
  delete from invitations where expires_at<=ts;
  for game in select p.id from pods p where exists(
      select 1 from seats s where s.pod_id=p.id and s.hold_until<=ts)
    order by p.id for update skip locked
  loop
    delete from seats where pod_id=game and hold_until<=ts;
    if found then
      update pods p set updated_at=ts,version=version+1,
        cancelled_at=case when host_id is not null and not exists(
          select 1 from seats where pod_id=game and player_id=p.host_id)
          then coalesce(cancelled_at,ts) else cancelled_at end where p.id=game;
      delete from invitations where pod_id=game and exists(
        select 1 from pods where id=game and cancelled_at is not null);
    end if;
  end loop;
end $$;

revoke all on all functions in schema seat from public,anon,authenticated;
revoke all on all tables in schema seat from public,anon,authenticated;
revoke all on schema seat from public,anon,authenticated;
do $$
declare rpc regprocedure;
begin
  foreach rpc in array array[
    'public.fs_roster(uuid)'::regprocedure,
    'public.fs_share_plan(uuid)'::regprocedure,
    'public.fs_seat(uuid,text,bigint,uuid,uuid,seat.play,seat.experience,seat.role_hint)'::regprocedure,
    'public.fs_set_presence(uuid,uuid,uuid,seat.play,seat.experience,seat.role_hint)'::regprocedure,
    'public.fs_presence(uuid)'::regprocedure,
    'public.fs_safety(text,uuid,uuid,uuid,text,boolean)'::regprocedure,
    'public.fs_chat(uuid)'::regprocedure,
    'public.fs_send(uuid,uuid,text)'::regprocedure]
  loop
    execute format('revoke all on function %s from public,anon,authenticated',rpc);
    execute format('grant execute on function %s to authenticated',rpc);
  end loop;
end $$;
commit;
