begin;
create table cri_live_private.laser_signals(
 session_id uuid primary key references cri_live_private.sessions(id) on delete cascade,
 generation uuid not null,
 offer text not null check(octet_length(offer) between 10 and 32768),
 answer text check(answer is null or octet_length(answer) between 10 and 32768),
 created_at timestamptz not null default clock_timestamp()
);
alter table cri_live_private.laser_signals enable row level security;
revoke all on cri_live_private.laser_signals from public,anon,authenticated;
create policy laser_direct_deny on cri_live_private.laser_signals as restrictive for all to anon,authenticated using(false) with check(false);
create function cri_live_private.laser_phone(a text, tok text, gen uuid, sdp text) returns jsonb language plpgsql security definer set search_path='' as $f$
declare s cri_live_private.sessions; sig cri_live_private.laser_signals;
begin
 select * into s from cri_live_private.sessions where phone_hash=cri_live_private.token_hash(tok) for update;
 if not found or not cri_live_private.valid_session(s) or s.phone_status<>'approved' then raise exception 'forbidden' using errcode='42501';end if;
 if a='offer' then
  if gen is null or sdp is null or octet_length(sdp) not between 10 and 32768 or left(sdp,3)<>'v=0' then raise exception 'invalid offer' using errcode='22023';end if;
  select * into sig from cri_live_private.laser_signals where session_id=s.id;
  if found and sig.generation=gen then return jsonb_build_object('generation',gen,'answer',sig.answer);end if;
  if found and sig.created_at>clock_timestamp()-interval '3 seconds' then raise exception 'offer rate limit' using errcode='22023';end if;
  insert into cri_live_private.laser_signals(session_id,generation,offer) values(s.id,gen,sdp) on conflict(session_id) do update set generation=excluded.generation,offer=excluded.offer,answer=null,created_at=clock_timestamp();
  return jsonb_build_object('generation',gen,'answer',null);
 elsif a='read' then
  select * into sig from cri_live_private.laser_signals where session_id=s.id and generation=gen;
  if not found then return null;end if;
  return jsonb_build_object('generation',sig.generation,'answer',sig.answer);
 else raise exception 'invalid action' using errcode='22023';end if;
end $f$;
create function cri_live_private.laser_teacher(a text,sid uuid,gen uuid,sdp text) returns jsonb language plpgsql security definer set search_path='' as $f$
declare s cri_live_private.sessions; sig cri_live_private.laser_signals;
begin
 if auth.uid() is null or ((select auth.jwt())->>'is_anonymous') is distinct from 'false' then raise exception 'forbidden' using errcode='42501';end if;
 select * into s from cri_live_private.sessions where id=sid and owner_id=auth.uid() and auth_session::text=((select auth.jwt())->>'session_id') for update;
 if not found or not cri_live_private.valid_session(s) or s.phone_status<>'approved' then raise exception 'forbidden' using errcode='42501';end if;
 if a='read' then
  select * into sig from cri_live_private.laser_signals where session_id=s.id;
  if not found then return null;end if;
  return jsonb_build_object('generation',sig.generation,'offer',sig.offer,'answered',sig.answer is not null);
 elsif a='answer' then
  if gen is null or sdp is null or octet_length(sdp) not between 10 and 32768 or left(sdp,3)<>'v=0' then raise exception 'invalid answer' using errcode='22023';end if;
  update cri_live_private.laser_signals set answer=sdp where session_id=s.id and generation=gen and answer is null;
  return jsonb_build_object('accepted',found);
 else raise exception 'invalid action' using errcode='22023';end if;
end $f$;
create function cri_live_private.laser_cleanup() returns trigger language plpgsql security definer set search_path='' as $f$
begin
 if new.closed or new.phone_status<>'approved' or new.phone_hash is distinct from old.phone_hash then delete from cri_live_private.laser_signals where session_id=new.id;end if;
 return new;
end $f$;
create trigger live_laser_cleanup after update of closed,phone_hash,phone_status on cri_live_private.sessions for each row execute function cri_live_private.laser_cleanup();
revoke all on function cri_live_private.laser_phone(text,text,uuid,text),cri_live_private.laser_teacher(text,uuid,uuid,text),cri_live_private.laser_cleanup() from public,anon,authenticated;
grant execute on function cri_live_private.laser_phone(text,text,uuid,text) to anon,authenticated;
grant execute on function cri_live_private.laser_teacher(text,uuid,uuid,text) to authenticated;
create function public.cri_live_laser_phone(p_action text,p_token text,p_generation uuid,p_sdp text) returns jsonb language sql security invoker set search_path='' as $f$ select cri_live_private.laser_phone(p_action,p_token,p_generation,p_sdp) $f$;
create function public.cri_live_laser_teacher(p_action text,p_session uuid,p_generation uuid,p_sdp text) returns jsonb language sql security invoker set search_path='' as $f$ select cri_live_private.laser_teacher(p_action,p_session,p_generation,p_sdp) $f$;
revoke all on function public.cri_live_laser_phone(text,text,uuid,text),public.cri_live_laser_teacher(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.cri_live_laser_phone(text,text,uuid,text) to anon,authenticated;
grant execute on function public.cri_live_laser_teacher(text,uuid,uuid,text) to authenticated;
commit;
