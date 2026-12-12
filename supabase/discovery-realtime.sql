-- Optional, after the core Fourth Seat functions. Requires Supabase Realtime.
-- Review existing channel policies and disable public access before enabling.
-- No client write policy, private-table grants or provider setting changes here.
-- https://supabase.com/docs/guides/realtime/authorization
-- https://supabase.com/docs/guides/realtime/broadcast
begin;
set local search_path = pg_catalog, seat, pg_temp;

-- Supabase manages this table. Check the existing RLS flag without altering it.
do $$
begin
  if not (select relrowsecurity from pg_class where oid='realtime.messages'::regclass)
    then raise exception 'Realtime message policies require RLS'; end if;
end $$;

-- Match fs_areas: at least one currently approved public venue. Never use
-- presence or device position to decide which areas a viewer can browse.
create function seat.can_receive_discovery() returns boolean
language plpgsql stable security definer set search_path=pg_catalog,seat,pg_temp as $$
declare requested text := realtime.topic();
begin
  if requested is null or requested !~ '^fs:area:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then return false; end if;
  return exists (select 1 from players p where p.id=auth.uid()
                   and p.disabled_at is null and p.adult_at<=statement_timestamp())
     and exists (select 1 from venues v where v.area_id=substr(requested,9)::uuid
                   and v.approved_at<=statement_timestamp());
end $$;
revoke all on function seat.can_receive_discovery() from public,anon,authenticated;
grant execute on function seat.can_receive_discovery() to authenticated;

-- Authorization is evaluated on channel join. Subscribers must always refetch
-- through the scoped RPCs, including after reconnect or an authorization change.
create policy fs_receive_discovery on realtime.messages for select to authenticated
  using (extension='broadcast' and topic=(select realtime.topic())
         and (select seat.can_receive_discovery()));

-- One hint per affected public area in this transaction. For example, claiming
-- a seat also bumps the pod version. The transaction-local marker and the
-- realtime.messages insert roll back together, including at a savepoint.
create function seat.refresh_discovery() returns trigger
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare
  previous uuid;
  following uuid;
  affected uuid;
  sent text := coalesce(current_setting('seat.discovery_sent',true),'');
  ts timestamptz := clock_timestamp();
begin
  case tg_table_name
    when 'venues' then
      -- Notify old subscribers even when their last approved store disappears.
      if tg_op<>'INSERT' and old.approved_at<=ts then previous:=old.area_id; end if;
      if tg_op<>'DELETE' and new.approved_at<=ts then following:=new.area_id; end if;
    when 'pods' then
      if tg_op<>'INSERT' then
        select area_id into previous from venues where id=old.venue_id and approved_at<=ts;
      end if;
      if tg_op<>'DELETE' then
        select area_id into following from venues where id=new.venue_id and approved_at<=ts;
      end if;
    when 'seats' then
      -- A cascaded seat deletion can no longer see its parent. The pod delete
      -- trigger itself already knows which venue was affected.
      if tg_op<>'INSERT' then
        select v.area_id into previous from venues v join pods p on p.venue_id=v.id
          where p.id=old.pod_id and v.approved_at<=ts;
      end if;
      if tg_op<>'DELETE' then
        select v.area_id into following from venues v join pods p on p.venue_id=v.id
          where p.id=new.pod_id and v.approved_at<=ts;
      end if;
  end case;
  foreach affected in array array[previous,following] loop
    if affected is null or strpos(sent,affected::text)>0 then continue; end if;
    perform realtime.send('{}'::jsonb,'refresh','fs:area:'||affected::text,true);
    sent:=sent||affected::text||',';
    perform set_config('seat.discovery_sent',sent,true);
  end loop;
  return null;
end $$;
revoke all on function seat.refresh_discovery() from public,anon,authenticated;

-- Attendance attestations and cleanup timestamps alone do not change discovery.
create trigger fs_discovery_venues after insert or delete or
  update of area_id,name,address,lat,lon,zone,provenance,approved_at on seat.venues
  for each row execute function seat.refresh_discovery();
create trigger fs_discovery_pods after insert or delete or
  update of host_id,venue_id,occurrence_id,starts_at,ends_at,cancelled_at,style,level,bracket,version on seat.pods
  for each row execute function seat.refresh_discovery();
create trigger fs_discovery_seats after insert or delete or
  update of pod_id,position,player_id,bracket,level,style,teaching,confirmed_at,hold_until on seat.seats
  for each row execute function seat.refresh_discovery();
commit;
