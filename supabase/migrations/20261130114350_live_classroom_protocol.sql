begin;
create schema cri_live_private;
revoke all on schema cri_live_private from public, anon, authenticated;
grant usage on schema cri_live_private to anon, authenticated;
create table cri_live_private.sessions (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 auth_session uuid not null,
 organization_id uuid not null references public.cri_organizations(id) on delete cascade,
 frame_count integer not null check(frame_count between 1 and 1000),
 frame_index integer not null default 0,
 revision bigint not null default 1,
 revealed boolean not null default false,
 blank boolean not null default false,
 timer_started timestamptz,
 timer_seconds integer not null default 0,
 expires_at timestamptz not null default (now()+interval '4 hours'),
 closed boolean not null default false,
 pair_hash bytea unique,
 pair_expires timestamptz,
 phone_hash bytea unique,
 phone_status text not null default 'none' check(phone_status in ('none','pending','approved')),
 pointer_x double precision,
 pointer_y double precision,
 pointer_until timestamptz,
 last_phone_command timestamptz,
 last_pointer timestamptz,
 check(frame_index>=0 and frame_index<frame_count)
);
create unique index live_one_owner on cri_live_private.sessions(owner_id) where not closed;
alter table cri_live_private.sessions enable row level security;
revoke all on cri_live_private.sessions from public, anon, authenticated;
create function cri_live_private.valid_session(s cri_live_private.sessions) returns boolean language sql stable set search_path='' as $f$
 select not s.closed and s.expires_at>now() and exists(select 1 from auth.sessions a where a.id=s.auth_session and a.user_id=s.owner_id and (a.not_after is null or a.not_after>now())) and exists(select 1 from public.cri_memberships m where m.user_id=s.owner_id and m.organization_id=s.organization_id and m.active and m.role in ('admin','teacher'))
$f$;
create function cri_live_private.token_hash(t text) returns bytea language sql immutable strict set search_path='' as $f$
 select case when t ~ '^[A-Za-z0-9_-]{32}$' then sha256(convert_to(t,'UTF8')) else null end
$f$;
create function cri_live_private.snapshot(s cri_live_private.sessions) returns jsonb language sql stable set search_path='' as $f$
 select jsonb_build_object('id',s.id,'count',s.frame_count,'index',s.frame_index,'revision',s.revision,'revealed',s.revealed,'blank',s.blank,'timerStarted',s.timer_started,'timerSeconds',s.timer_seconds,'phone',s.phone_status,'expiresAt',s.expires_at,'closed',s.closed,'pointer',case when s.pointer_until>clock_timestamp() then jsonb_build_object('x',s.pointer_x,'y',s.pointer_y,'until',s.pointer_until) else null end)
$f$;
create function cri_live_private.transition(s cri_live_private.sessions, a text, d jsonb) returns cri_live_private.sessions language plpgsql set search_path='' as $f$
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
   s.pointer_x:=x;s.pointer_y:=y;s.pointer_until:=clock_timestamp()+interval '900 milliseconds';s.last_pointer:=clock_timestamp();return s;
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
create function cri_live_private.teacher(a text, sid uuid, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); asid uuid; oid uuid; s cri_live_private.sessions; h bytea; n integer;
begin
 if u is null or ((select auth.jwt())->>'is_anonymous') is distinct from 'false' then raise exception 'forbidden' using errcode='42501';end if;
 asid:=((select auth.jwt())->>'session_id')::uuid;
 if not exists(select 1 from auth.sessions where id=asid and user_id=u and (not_after is null or not_after>now())) then raise exception 'forbidden' using errcode='42501';end if;
 if d is null or jsonb_typeof(d)<>'object' or pg_column_size(d)>2048 then raise exception 'invalid data';end if;
 if a='organizations' then return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name) order by o.name) from public.cri_organizations o where exists(select 1 from public.cri_memberships m where m.organization_id=o.id and m.user_id=u and m.active and m.role in ('admin','teacher'))),'[]'::jsonb);end if;
 if a='start' then
   oid:=(d->>'organization')::uuid;n:=(d->>'count')::integer;
   if not exists(select 1 from public.cri_memberships where user_id=u and organization_id=oid and active and role in ('admin','teacher')) then raise exception 'forbidden' using errcode='42501';end if;
   if n is null or n<1 or n>1000 then raise exception 'invalid frame count';end if;
   perform pg_advisory_xact_lock(hashtextextended(u::text,0));
   delete from cri_live_private.sessions where owner_id=u;
   insert into cri_live_private.sessions(owner_id,auth_session,organization_id,frame_count) values(u,asid,oid,n) returning * into s;
   return cri_live_private.snapshot(s);
 end if;
 select * into s from cri_live_private.sessions where id=sid and owner_id=u and auth_session=asid for update;
 if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
 if a='state' then return cri_live_private.snapshot(s);end if;
 if a='pair' then h:=cri_live_private.token_hash(d->>'token');if h is null then raise exception 'invalid token';end if;s.pair_hash:=h;s.pair_expires:=clock_timestamp()+interval '2 minutes';s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 elsif a='approve' then if s.phone_status<>'pending' or (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale pairing' using errcode='40001';end if;s.phone_status:='approved';s.revision:=s.revision+1;
 elsif a='revoke' then s.pair_hash:=null;s.pair_expires:=null;s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 elsif a='end' then s.closed:=true;s.pair_hash:=null;s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 else s:=cri_live_private.transition(s,a,d);
 end if;
 update cri_live_private.sessions set frame_index=s.frame_index,revision=s.revision,revealed=s.revealed,blank=s.blank,timer_started=s.timer_started,timer_seconds=s.timer_seconds,closed=s.closed,pair_hash=s.pair_hash,pair_expires=s.pair_expires,phone_hash=s.phone_hash,phone_status=s.phone_status,pointer_x=s.pointer_x,pointer_y=s.pointer_y,pointer_until=s.pointer_until,last_pointer=s.last_pointer where id=s.id;
 return cri_live_private.snapshot(s);
end $f$;
create function cri_live_private.phone(a text, token text, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $f$
declare s cri_live_private.sessions; h bytea:=cri_live_private.token_hash(token); ph bytea;
begin
 if h is null or d is null or jsonb_typeof(d)<>'object' or pg_column_size(d)>2048 then raise exception 'session unavailable' using errcode='42501';end if;
 if a='claim' then
   ph:=cri_live_private.token_hash(d->>'phoneToken');if ph is null or ph=h then raise exception 'invalid token';end if;
   select * into s from cri_live_private.sessions where pair_hash=h and pair_expires>clock_timestamp() for update;
   if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
   update cri_live_private.sessions set pair_hash=null,pair_expires=null,phone_hash=ph,phone_status='pending',revision=revision+1 where id=s.id returning * into s;
   return jsonb_build_object('phone','pending');
 end if;
 select * into s from cri_live_private.sessions where phone_hash=h for update;
 if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
 if a='disconnect' then update cri_live_private.sessions set phone_hash=null,phone_status='none',pointer_until=null,revision=revision+1 where id=s.id;return jsonb_build_object('phone','none');end if;
 if s.phone_status='pending' then if a='state' then return jsonb_build_object('phone','pending');end if;raise exception 'pending approval' using errcode='42501';end if;
 if s.phone_status<>'approved' then raise exception 'session unavailable' using errcode='42501';end if;
 if a='state' then return cri_live_private.snapshot(s)-'id';end if;
 if a not in ('next','previous','goto','reveal','blank','timer','reset-timer','pointer','hide') then raise exception 'forbidden' using errcode='42501';end if;
 if a not in ('pointer','hide') and s.last_phone_command>clock_timestamp()-interval '150 milliseconds' then raise exception 'command rate limit' using errcode='22023';end if;
 s:=cri_live_private.transition(s,a,d);
 update cri_live_private.sessions set frame_index=s.frame_index,revision=s.revision,revealed=s.revealed,blank=s.blank,timer_started=s.timer_started,timer_seconds=s.timer_seconds,pointer_x=s.pointer_x,pointer_y=s.pointer_y,pointer_until=s.pointer_until,last_pointer=s.last_pointer,last_phone_command=case when a in ('pointer','hide') then last_phone_command else clock_timestamp() end where id=s.id;
 return cri_live_private.snapshot(s)-'id';
end $f$;
revoke all on all functions in schema cri_live_private from public, anon, authenticated;
grant execute on function cri_live_private.teacher(text,uuid,jsonb) to authenticated;
grant execute on function cri_live_private.phone(text,text,jsonb) to anon, authenticated;
create function public.cri_live_teacher(p_action text,p_session uuid,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $f$ select cri_live_private.teacher(p_action,p_session,p_data) $f$;
create function public.cri_live_phone(p_action text,p_token text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $f$ select cri_live_private.phone(p_action,p_token,p_data) $f$;
revoke all on function public.cri_live_teacher(text,uuid,jsonb),public.cri_live_phone(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.cri_live_teacher(text,uuid,jsonb) to authenticated;
grant execute on function public.cri_live_phone(text,text,jsonb) to anon, authenticated;
commit;
