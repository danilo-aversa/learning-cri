begin;
create table cri_live_private.previews (
 session_id uuid primary key references cri_live_private.sessions(id) on delete cascade,
 frame_index integer not null,
 revealed boolean not null,
 frames jsonb not null
);
alter table cri_live_private.previews enable row level security;
revoke all on cri_live_private.previews from public,anon,authenticated;
create policy live_previews_direct_deny on cri_live_private.previews as restrictive for all to anon,authenticated using(false) with check(false);
create function cri_live_private.preview_write(sid uuid, idx integer, reveal boolean, frames jsonb) returns boolean language plpgsql security definer set search_path='' as $f$
declare s cri_live_private.sessions;
begin
 if auth.uid() is null or ((select auth.jwt())->>'is_anonymous') is distinct from 'false' then raise exception 'forbidden' using errcode='42501';end if;
 select * into s from cri_live_private.sessions where id=sid and owner_id=auth.uid() and auth_session::text=((select auth.jwt())->>'session_id') for update;
 if not found or not cri_live_private.valid_session(s) or s.phone_status<>'approved' then raise exception 'forbidden' using errcode='42501';end if;
 if s.frame_index is distinct from idx or s.revealed is distinct from reveal then return false;end if;
 if frames is null or jsonb_typeof(frames)<>'object' or octet_length(frames::text)>1100000
 or not (frames?'current' and frames?'previous' and frames?'next')
 or exists(select 1 from jsonb_each(frames) as e(k,v) where k not in ('current','previous','next') or jsonb_typeof(v) not in ('string','null') or octet_length(v::text)>375000)
 or jsonb_typeof(frames->'current')<>'string' then raise exception 'invalid preview' using errcode='22023';end if;
 insert into cri_live_private.previews values(sid,idx,reveal,frames) on conflict(session_id) do update set frame_index=excluded.frame_index,revealed=excluded.revealed,frames=excluded.frames;
 return true;
end $f$;
create function cri_live_private.preview_read(token text, idx integer, reveal boolean) returns jsonb language plpgsql security definer set search_path='' as $f$
declare s cri_live_private.sessions; p jsonb;
begin
 select * into s from cri_live_private.sessions where phone_hash=cri_live_private.token_hash(token) for update;
 if not found or not cri_live_private.valid_session(s) or s.phone_status<>'approved' then raise exception 'forbidden' using errcode='42501';end if;
 if s.frame_index is distinct from idx or s.revealed is distinct from reveal then return null;end if;
 select frames into p from cri_live_private.previews where session_id=s.id and frame_index=idx and revealed=reveal;
 return p;
end $f$;
create function cri_live_private.preview_cleanup() returns trigger language plpgsql security definer set search_path='' as $f$
begin
 if new.closed or new.phone_status<>'approved' or new.phone_hash is distinct from old.phone_hash or new.frame_index is distinct from old.frame_index or new.revealed is distinct from old.revealed then
  delete from cri_live_private.previews where session_id=new.id;
 end if;
 return new;
end $f$;
create trigger live_preview_cleanup after update of closed,phone_hash,phone_status,frame_index,revealed on cri_live_private.sessions for each row execute function cri_live_private.preview_cleanup();
revoke all on function cri_live_private.preview_write(uuid,integer,boolean,jsonb),cri_live_private.preview_read(text,integer,boolean),cri_live_private.preview_cleanup() from public,anon,authenticated;
grant execute on function cri_live_private.preview_write(uuid,integer,boolean,jsonb) to authenticated;
grant execute on function cri_live_private.preview_read(text,integer,boolean) to anon,authenticated;
create function public.cri_live_preview_write(p_session uuid,p_index integer,p_revealed boolean,p_frames jsonb) returns boolean language sql security invoker set search_path='' as $f$ select cri_live_private.preview_write(p_session,p_index,p_revealed,p_frames) $f$;
create function public.cri_live_preview_read(p_token text,p_index integer,p_revealed boolean) returns jsonb language sql security invoker set search_path='' as $f$ select cri_live_private.preview_read(p_token,p_index,p_revealed) $f$;
revoke all on function public.cri_live_preview_write(uuid,integer,boolean,jsonb),public.cri_live_preview_read(text,integer,boolean) from public,anon,authenticated;
grant execute on function public.cri_live_preview_write(uuid,integer,boolean,jsonb) to authenticated;
grant execute on function public.cri_live_preview_read(text,integer,boolean) to anon,authenticated;
create or replace function cri_live_private.transition(s cri_live_private.sessions, a text, d jsonb) returns cri_live_private.sessions language plpgsql set search_path='' as $f$
declare n integer; x double precision; y double precision;
begin
 if a in ('pointer','hide') then
   if (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale revision' using errcode='40001'; end if;
   if a='hide' then s.pointer_until:=null; return s; end if;
   if s.blank then raise exception 'blank'; end if;
   if s.last_pointer is not null and s.last_pointer>clock_timestamp()-interval '200 milliseconds' then return s; end if;
   if jsonb_typeof(d->'x') is distinct from 'number' or jsonb_typeof(d->'y') is distinct from 'number' then raise exception 'invalid pointer'; end if;
   x:=(d->>'x')::double precision; y:=(d->>'y')::double precision;
   if x<0 or x>1 or y<0 or y>1 then raise exception 'invalid pointer'; end if;
   s.pointer_x:=x;s.pointer_y:=y;s.pointer_until:=clock_timestamp()+interval '2500 milliseconds';s.last_pointer:=clock_timestamp();return s;
 end if;
 if (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale revision' using errcode='40001'; end if;
 case a
 when 'next' then s.frame_index:=least(s.frame_index+1,s.frame_count-1);s.revealed:=false;
 when 'previous' then s.frame_index:=greatest(s.frame_index-1,0);s.revealed:=false;
 when 'goto' then n:=(d->>'index')::integer;if n is null or n<0 or n>=s.frame_count then raise exception 'invalid frame';end if;s.frame_index:=n;s.revealed:=false;
 when 'reveal' then s.revealed:=not s.revealed;
 when 'blank' then s.blank:=not s.blank;
 when 'timer' then if s.timer_started is null then s.timer_started:=clock_timestamp();else s.timer_seconds:=s.timer_seconds+greatest(0,floor(extract(epoch from clock_timestamp()-s.timer_started))::integer);s.timer_started:=null;end if;
 when 'reset-timer' then s.timer_seconds:=0;s.timer_started:=null;
 else raise exception 'invalid command';
 end case;
 s.revision:=s.revision+1;s.pointer_until:=null;return s;
end $f$;
commit;
