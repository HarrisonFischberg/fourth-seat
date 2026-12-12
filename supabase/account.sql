-- Install after operations, catalog and events. Never grant the private issuer
-- to a phone role. The trusted service must verify a fresh login for this exact
-- subject and operation before issuing a one-time ticket. Never log ticket bodies.
begin;
set local search_path=pg_catalog,seat,pg_temp;

create unlogged table seat.account_tickets (
  subject uuid references seat.players on delete cascade,
  purpose text not null check (purpose in ('export','delete')),
  digest bytea not null, expires_at timestamptz not null,
  primary key(subject,purpose)
);
create index on seat.account_tickets(expires_at);
-- Outbox for the privileged provider worker. Deliberately no account snapshot.
create table seat.pending_erasure (
  subject uuid primary key,
  receipt uuid not null unique default gen_random_uuid(),
  requested_at timestamptz not null default clock_timestamp()
);
alter table seat.account_tickets enable row level security;
alter table seat.pending_erasure enable row level security;
revoke all on seat.account_tickets,seat.pending_erasure from public,anon,authenticated;

-- A previously issued provider session cannot re-create a deleted profile
-- during the interval before the account service finishes identity removal.
create function seat.guard_profile_creation() returns trigger language plpgsql
security definer set search_path=pg_catalog,seat,pg_temp as $$
begin
  perform pg_advisory_xact_lock_shared(7129,1);
  if exists(select 1 from pending_erasure where subject=new.id)
     or not exists(select 1 from auth.users where id=new.id and deleted_at is null)
    then raise exception 'ineligible' using errcode='42501'; end if;
  return new;
end $$;
create trigger check_erasure before insert on seat.players
  for each row execute function seat.guard_profile_creation();

create function seat.issue_account_ticket(person uuid, operation text) returns uuid
language plpgsql set search_path=pg_catalog,seat,pg_temp as $$
declare token uuid:=gen_random_uuid(); ts timestamptz:=clock_timestamp();
begin
  if not exists(select 1 from players where id=person and adult_at<=ts and disabled_at is null)
    then raise exception 'ineligible' using errcode='42501'; end if;
  insert into account_tickets(subject,purpose,digest,expires_at)
    values(person,operation,sha256(uuid_send(token)),ts+interval '5 minutes')
    on conflict(subject,purpose) do update set digest=excluded.digest,expires_at=excluded.expires_at;
  return token;
end $$;

create function seat.consume_account_ticket(token uuid, operation text) returns uuid
language plpgsql set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid:=actor(); ts timestamptz:=clock_timestamp();
begin
  delete from account_tickets where subject=me and purpose=operation and expires_at>ts
    and digest=sha256(uuid_send(token)) and exists(
      select 1 from auth.users where id=me and deleted_at is null and email_confirmed_at<=ts
        and is_anonymous is false and (banned_until is null or banned_until<=ts));
  if not found then raise exception 'reauthentication_required' using errcode='42501'; end if;
  return me;
end $$;

-- The caller receives their own fields, never other members, moderation evidence,
-- authentication/session records, request signatures or any location history.
create function public.fs_export(ticket uuid) returns jsonb language plpgsql
security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid; ts timestamptz;
begin
  perform pg_advisory_xact_lock_shared(7129,1);
  me:=consume_account_ticket(ticket,'export');
  ts:=clock_timestamp();
  return jsonb_build_object(
    'exportedAt',ts,
    'profile',(select jsonb_build_object('id',id,'name',display_name,'adultConfirmedAt',adult_at,
      'policy',policy_version,'level',level,'style',style,'teaching',teaching,
      'rangeKm',range_km,'createdAt',created_at) from players where id=me),
    'favorites',array(select venue_id from favorites where player_id=me order by venue_id),
    'decks',array(select jsonb_build_object('id',id,'name',nickname,'bracket',bracket,'version',version)
      from decks where owner_id=me order by id),
    'presence',(select jsonb_build_object('area',area_id,'expiresAt',expires_at,'level',level,
      'style',style,'teaching',teaching,'bracket',bracket) from presence
      where player_id=me and expires_at>ts),
    'groups',array(select jsonb_build_object('id',id,'name',name,'venue',venue_id,
      'firstDate',first_date,'time',local_time,'minutes',duration_minutes,'stoppedAt',stopped_at)
      from groups where owner_id=me and (stopped_at is null or stopped_at>ts-interval '168 hours') order by id),
    'rsvps',array(select jsonb_build_object('occurrence',o.id,'startsAt',o.starts_at,'group',o.group_id)
      from rsvps r join occurrences o on o.id=r.occurrence_id where r.player_id=me
      and o.cancelled_at is null and o.ends_at>ts-interval '168 hours' order by o.id),
    'invitations',array(select jsonb_build_object('pod',i.pod_id,'expiresAt',i.expires_at)
      from invitations i join pods p on p.id=i.pod_id where i.recipient_id=me and i.expires_at>ts
      and p.cancelled_at is null and p.starts_at>ts order by i.pod_id),
    'seats',array(select jsonb_build_object('pod',p.id,'venue',p.venue_id,'startsAt',p.starts_at,
      'endsAt',p.ends_at,'cancelledAt',p.cancelled_at,'hosted',p.host_id=me,'position',s.position,
      'style',s.style,'level',s.level,'bracket',s.bracket,'teaching',s.teaching,
      'heldUntil',s.hold_until,'confirmedAt',s.confirmed_at,'playedAt',s.played_at)
      from seats s join pods p on p.id=s.pod_id where s.player_id=me
      and (s.confirmed_at is not null or s.hold_until>ts)
      and least(p.cancelled_at,p.ends_at)>ts-interval '168 hours' order by p.id),
    'messages',array(select jsonb_build_object('pod',m.pod_id,'body',m.body,'sentAt',m.created_at)
      from messages m join pods p on p.id=m.pod_id where m.sender_id=me
      and least(p.cancelled_at,p.ends_at)>ts-interval '168 hours' order by m.created_at,m.id),
    'safetyChoices',array(select jsonb_build_object('action',action,'target',
      case when target_player is null then 'pod' else 'player' end,'createdAt',created_at)
      from choices where owner_id=me order by created_at),
    'reportsSubmitted',array(select jsonb_build_object('submittedAt',created_at,'reason',reason)
      from reports where reporter_id=me and (closed_at is null or closed_at>ts-interval '720 hours')
      order by created_at,id)
  );
end $$;

create function public.fs_delete_account(ticket uuid, confirmed boolean) returns jsonb
language plpgsql security definer set search_path=pg_catalog,seat,pg_temp as $$
declare me uuid; ts timestamptz; proof uuid;
begin
  if confirmed is not true then raise exception 'confirmation_required'; end if;
  perform pg_advisory_xact_lock(7129,1);
  me:=consume_account_ticket(ticket,'delete');
  perform 1 from players where id=me for update;
  ts:=clock_timestamp();
  insert into pending_erasure(subject,requested_at) values(me,ts) returning receipt into proof;

  -- No successor consent exists. End hosted dates and cancel associated pods.
  update groups set name='Deleted group',stopped_at=coalesce(stopped_at,ts),updated_at=ts
    where owner_id=me;
  update occurrences o set cancelled_at=ts,updated_at=ts from groups g
    where g.owner_id=me and g.id=o.group_id and o.ends_at>ts and o.cancelled_at is null;
  delete from rsvps r using occurrences o,groups g where g.owner_id=me and g.id=o.group_id
    and r.occurrence_id=o.id and o.cancelled_at is not null;
  update pods p set cancelled_at=case when p.host_id=me and p.ends_at>ts
      then coalesce(p.cancelled_at,ts) else p.cancelled_at end,
    version=version+1,updated_at=ts
    where p.host_id=me or exists(select 1 from seats s where s.pod_id=p.id and s.player_id=me);
  delete from invitations i using pods p where p.host_id=me and i.pod_id=p.id;
  -- Cascade removes only this member's data and dependent choices. Foreign
  -- keys detach old moderation records. Evidence remains restricted until expiry.
  delete from players where id=me;
  return jsonb_build_object('receipt',proof,'applicationErasedAt',ts,'identityRemovalPending',true);
end $$;

-- Owner worker must revoke provider sessions and remove the identity through
-- the provider administration API. SQL must never modify provider-owned tables.
create function seat.finish_account_deletion(person uuid) returns boolean language plpgsql
set search_path=pg_catalog,seat,pg_temp as $$
begin
  delete from pending_erasure where subject=person and not exists(
    select 1 from auth.users where id=person and deleted_at is null);
  return found;
end $$;

-- Owner-only maintenance. Run expire each minute separately. The daily roll-up
-- handles expired games, messages, reports and series via existing event cleanup.
create function seat.maintain_accounts() returns setof uuid language plpgsql
set search_path=pg_catalog,seat,pg_temp as $$
begin
  delete from account_tickets where expires_at<=clock_timestamp();
  delete from pending_erasure e where not exists(select 1 from auth.users u
    where u.id=e.subject and u.deleted_at is null);
  return query select * from refresh_events();
end $$;

revoke all on function seat.guard_profile_creation(),seat.issue_account_ticket(uuid,text),
  seat.consume_account_ticket(uuid,text),seat.finish_account_deletion(uuid),seat.maintain_accounts(),
  public.fs_export(uuid),public.fs_delete_account(uuid,boolean) from public,anon,authenticated;
grant execute on function public.fs_export(uuid),public.fs_delete_account(uuid,boolean) to authenticated;
commit;
