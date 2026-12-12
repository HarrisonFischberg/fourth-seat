-- Load after operations.sql. No device coordinates or external scheduler required.
begin;
set local search_path=pg_catalog,seat,pg_temp;

-- Like weeklyOccurrences, sample both sides of a clock change, require an
-- exact local-time round trip and take the earlier instant on a repeated hour.
create function seat.wall_instant(wall timestamp, zone_name text) returns timestamptz
language plpgsql stable as $$
declare instant timestamptz;
begin
  with samples as (
    select (wall+d) at time zone 'UTC' as probe
    from (values(interval '-1 day'),(interval '1 day')) offsets(d)
  ), candidates as (
    select (wall at time zone 'UTC') - ((probe at time zone zone_name) - (probe at time zone 'UTC')) as candidate
    from samples
  ) select min(candidate) into instant from candidates where candidate at time zone zone_name=wall;
  if instant is null then raise exception 'nonexistent_venue_time: %',wall; end if;
  return instant;
end $$;

-- A daily refresh must not recreate canceled weeks or advance a series by UTC days.
create function seat.fill_weeks(series uuid, today_at_venue date) returns void language plpgsql as $$
declare g groups; tz text; first_week integer; d date; begins timestamptz;
begin
  select * into g from groups where id=series and stopped_at is null for update;
  if not found then return; end if;
  select zone into tz from venues where id=g.venue_id;
  first_week:=greatest(0,(today_at_venue-g.first_date+6)/7);
  for i in first_week..first_week+7 loop
    d:=g.first_date+7*i;
    if exists (select 1 from occurrences where group_id=series and local_date=d) then continue; end if;
    begins:=wall_instant(d+g.local_time,tz);
    insert into occurrences(group_id,local_date,starts_at,ends_at)
      values(series,d,begins,begins+make_interval(mins=>g.duration_minutes))
      on conflict (group_id,local_date) do nothing;
  end loop;
end $$;

create function seat.can_preview(viewer uuid,person uuid) returns boolean language sql stable as $$
  select exists(select 1 from players where id=person and disabled_at is null)
    and not blocked(viewer,person) and not exists(
      select 1 from choices where owner_id=viewer and action='hide' and target_player=person)
$$;

create function public.fs_create_group(title text, venue uuid, first_day date, local_start time,
  minutes integer, request uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); tz text; ts timestamptz:=clock_timestamp(); series uuid; signature text;
begin
  if title is null or length(trim(title)) not between 1 and 80 or first_day is null or not isfinite(first_day)
    or local_start is null or local_start>=time '24:00' or extract(second from local_start)<>0
    or minutes is null or minutes not between 1 and 1440 then raise exception 'invalid_schedule'; end if;
  select zone into tz from venues where id=venue and approved_at<=ts;
  if not found then raise exception 'unavailable'; end if;
  perform 1 from players where id=me for update;
  select result_id into series from requests where player_id=me and request_id=request and expires_at>clock_timestamp();
  series:=coalesce(series,gen_random_uuid());
  signature:='weekly:'||encode(sha256(convert_to(request::text||jsonb_build_array(
    trim(title),venue,first_day,local_start,minutes)::text,'UTF8')),'hex');
  if first_write(me,request,signature,series) then
    if wall_instant(first_day+local_start,tz)<=ts then raise exception 'start_in_past'; end if;
    insert into groups(id,owner_id,name,venue_id,first_date,local_time,duration_minutes)
      values(series,me,trim(title),venue,first_day,local_start,minutes);
    perform fill_weeks(series,first_day);
  end if;
  return series;
end $$;

create function public.fs_groups(area uuid, from_time timestamptz, until_time timestamptz)
returns table(series uuid, title text, organizer uuid, venue uuid, zone_name text,
  occurrence uuid, local_day date, starts timestamptz, ends timestamptz, going boolean,
  attendee_count integer, attendees jsonb)
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp();
begin
  if from_time is null or until_time is null or until_time<=from_time
    or until_time>from_time+interval '90 days' then raise exception 'invalid_window'; end if;
  return query
    select g.id,g.name,g.owner_id,v.id,v.zone,o.id,o.local_date,o.starts_at,o.ends_at,
      exists(select 1 from rsvps r where r.occurrence_id=o.id and r.player_id=me),
      previews.total,previews.people
    from groups g join venues v on v.id=g.venue_id join occurrences o on o.group_id=g.id
    cross join lateral (
      select count(*)::int as total,
        coalesce(jsonb_agg(jsonb_build_object('player',pr.id,'name',pr.display_name)
          order by pr.seq) filter (where pr.seq<=20),'[]'::jsonb) as people
      from (select u.id,u.display_name,row_number() over(order by r.created_at,r.player_id) as seq
            from rsvps r join players u on u.id=r.player_id
            where r.occurrence_id=o.id and can_preview(me,r.player_id)) pr
    ) previews
    where v.area_id=area and v.approved_at<=ts and can_preview(me,g.owner_id)
      and o.cancelled_at is null and o.ends_at>greatest(ts,from_time) and o.starts_at<until_time
    order by o.starts_at,o.id limit 100;
end $$;

create function public.fs_rsvp(occurrence uuid, going boolean, request uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor();
begin
  if going is null then raise exception 'invalid_rsvp'; end if;
  perform pg_advisory_xact_lock_shared(7129,1);
  if going then
    perform 1 from occurrences o join groups g on g.id=o.group_id join venues v on v.id=g.venue_id
      where o.id=occurrence and o.cancelled_at is null and o.ends_at>clock_timestamp()
        and v.approved_at<=clock_timestamp() and can_preview(me,g.owner_id) for update of o;
    if not found then raise exception 'unavailable'; end if;
  end if;
  if first_write(me,request,'rsvp:'||going::text,occurrence) then
    if going then
      insert into rsvps(occurrence_id,player_id) values(occurrence,me) on conflict do nothing;
    else
      delete from rsvps where occurrence_id=occurrence and player_id=me;
    end if;
  end if;
  return exists(select 1 from rsvps where occurrence_id=occurrence and player_id=me);
end $$;

-- A null occurrence stops future dates. A specified occurrence affects only that date.
create function public.fs_cancel_group(series uuid, occurrence uuid, request uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz; canceled uuid[];
begin
  perform 1 from groups where id=series and owner_id=me for update;
  if not found then raise exception 'unavailable'; end if;
  ts:=clock_timestamp();
  if not first_write(me,request,'cancel:'||coalesce(occurrence::text,'future'),series) then return request; end if;
  if occurrence is null then
    update groups set stopped_at=coalesce(stopped_at,ts),updated_at=ts where id=series;
  end if;
  with changed as (
    update occurrences set cancelled_at=ts,updated_at=ts where group_id=series and cancelled_at is null
      and ((occurrence is null and starts_at>ts) or (id=occurrence and ends_at>ts)) returning id
  ) select array_agg(id) into canceled from changed;
  if canceled is null and occurrence is not null then raise exception 'unavailable'; end if;
  delete from rsvps where occurrence_id=any(canceled);
  update pods set cancelled_at=ts,updated_at=ts,version=version+1
    where occurrence_id=any(canceled) and cancelled_at is null;
  delete from invitations i using pods p where i.pod_id=p.id and p.occurrence_id=any(canceled);
  return request;
end $$;

create function public.fs_invite(game uuid, recipient uuid, request uuid) returns timestamptz
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); p pods; ts timestamptz; expiry timestamptz;
begin
  perform pg_advisory_xact_lock_shared(7129,1);
  select * into p from pods where id=game and host_id=me for update;
  ts:=clock_timestamp();
  if p.id is null or p.starts_at<=ts or recipient=me or not visible(me,game,ts)
    or not can_preview(me,recipient) or not visible(recipient,game,ts)
    or not (exists(select 1 from presence where player_id=recipient and expires_at>ts)
      or exists(select 1 from rsvps where occurrence_id=p.occurrence_id and player_id=recipient))
    then raise exception 'unavailable'; end if;
  if first_write(me,request,'invite:'||recipient::text,game) then
    if exists(select 1 from seats where pod_id=game and player_id=recipient
        and (confirmed_at is not null or hold_until>ts)) then raise exception 'already_seated'; end if;
    if (select count(*) from seats where pod_id=game and (confirmed_at is not null or hold_until>ts))>=4
      then raise exception 'full'; end if;
    insert into invitations(pod_id,recipient_id,expires_at)
      values(game,recipient,least(p.starts_at,ts+interval '24 hours'))
      on conflict(pod_id,recipient_id) do update set expires_at=excluded.expires_at,updated_at=ts
        where invitations.expires_at<=ts;
  end if;
  select expires_at into expiry from invitations where pod_id=game and recipient_id=recipient and expires_at>ts;
  return expiry;
end $$;

create function public.fs_invitations() returns table(game uuid,host uuid,recipient uuid,expires timestamptz)
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp();
begin
  return query select p.id,p.host_id,i.recipient_id,i.expires_at from invitations i join pods p on p.id=i.pod_id
    where me in (p.host_id,i.recipient_id) and i.expires_at>ts and p.starts_at>ts
      and can_preview(me,i.recipient_id) and visible(me,p.id,ts) and visible(i.recipient_id,p.id,ts)
    order by i.expires_at,i.pod_id,i.recipient_id limit 100;
end $$;

-- Attestation remains possible after play until the seven-day retention cutoff.
create function public.fs_played(game uuid, request uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); p pods; ts timestamptz;
begin
  perform pg_advisory_xact_lock_shared(7129,1);
  select * into p from pods where id=game for update;
  ts:=clock_timestamp();
  if p.id is null or p.cancelled_at is not null or p.starts_at>ts or p.ends_at+interval '168 hours'<=ts
    or exists(select 1 from occurrences where id=p.occurrence_id and cancelled_at is not null)
    or not exists(select 1 from seats where pod_id=game and player_id=me and confirmed_at is not null)
    or (select count(*) from seats s join players u on u.id=s.player_id
        where s.pod_id=game and s.confirmed_at is not null and u.disabled_at is null)<>4
    or exists(select 1 from seats where pod_id=game and blocked(me,player_id))
    or (p.style='teaching' and not exists(select 1 from seats where pod_id=game and teaching='teacher'))
    then raise exception 'unavailable'; end if;
  if first_write(me,request,'played',game) and p.counted_at is null then
    update seats set played_at=ts,updated_at=ts where pod_id=game and player_id=me and played_at is null;
    if (select count(*) from seats where pod_id=game and played_at is not null)=4 then
      update pods set counted_at=ts,updated_at=ts where id=game;
      insert into pilot_totals(region_code,day,played)
        select a.region_code,(p.starts_at at time zone v.zone)::date,1
        from venues v join areas a on a.id=v.area_id where v.id=p.venue_id
        on conflict(region_code,day) do update set played=pilot_totals.played+1,updated_at=ts;
    end if;
  end if;
  return exists(select 1 from pods where id=game and counted_at is not null);
end $$;

-- Owner-only daily maintenance. Keep a canceled date as a tombstone until its
-- scheduled end to avoid recreating it. Its RSVPs are removed on cancellation.
create function seat.refresh_events() returns setof uuid language plpgsql
set search_path=pg_catalog,seat,pg_temp as $$
declare ts timestamptz:=clock_timestamp(); item record;
begin
  perform expire();
  for item in select g.id,v.zone from groups g join venues v on v.id=g.venue_id
    join players u on u.id=g.owner_id where g.stopped_at is null and u.disabled_at is null
      and v.approved_at<=ts order by g.id
  loop
    begin
      perform fill_weeks(item.id,(ts at time zone item.zone)::date);
    exception when raise_exception then
      -- Return affected series for organizer review without stopping other schedules.
      if sqlerrm not like 'nonexistent_venue_time:%' then raise; end if;
      return next item.id;
    end;
  end loop;
  delete from pods where coalesce(cancelled_at,ends_at)<=ts-interval '168 hours';
  delete from occurrences where ends_at<=ts-interval '168 hours';
  delete from groups g where stopped_at<=ts-interval '168 hours'
    and not exists(select 1 from occurrences where group_id=g.id and ends_at>ts-interval '168 hours' and cancelled_at is null);
  delete from reports where closed_at<=ts-interval '720 hours';
end $$;

revoke all on function seat.wall_instant(timestamp,text), seat.fill_weeks(uuid,date),
  seat.can_preview(uuid,uuid),seat.refresh_events() from public,anon,authenticated;
do $$
declare rpc regprocedure;
begin
  foreach rpc in array array[
    'public.fs_create_group(text,uuid,date,time,integer,uuid)'::regprocedure,
    'public.fs_groups(uuid,timestamptz,timestamptz)'::regprocedure,
    'public.fs_rsvp(uuid,boolean,uuid)'::regprocedure,
    'public.fs_cancel_group(uuid,uuid,uuid)'::regprocedure,
    'public.fs_invite(uuid,uuid,uuid)'::regprocedure,
    'public.fs_invitations()'::regprocedure,
    'public.fs_played(uuid,uuid)'::regprocedure]
  loop
    execute format('revoke all on function %s from public,anon,authenticated',rpc);
    execute format('grant execute on function %s to authenticated',rpc);
  end loop;
end $$;
commit;
