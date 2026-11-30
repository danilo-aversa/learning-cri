begin;
alter table cri_live_private.sessions add column pause_until timestamptz, add column pause_minutes integer not null default 5 check(pause_minutes in (2,5,10));
CREATE OR REPLACE FUNCTION cri_live_private.phone(a text, token text, d jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s cri_live_private.sessions; h bytea:=cri_live_private.token_hash(token); ph bytea;
begin
 if h is null or d is null or jsonb_typeof(d)<>'object' or pg_column_size(d)>2048 then raise exception 'session unavailable' using errcode='42501';end if;
 if a='claim' then
   ph:=cri_live_private.token_hash(d->>'phoneToken');if ph is null or ph=h then raise exception 'invalid token';end if;
   select * into s from cri_live_private.sessions where pair_hash=h and pair_expires>clock_timestamp() for update;
   if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
   update cri_live_private.sessions set pair_hash=null,pair_expires=clock_timestamp()+interval '2 minutes',phone_hash=ph,phone_status='pending',revision=revision+1 where id=s.id returning * into s;
   return jsonb_build_object('phone','pending');
 end if;
 select * into s from cri_live_private.sessions where phone_hash=h for update;
 if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
 if a='disconnect' then update cri_live_private.sessions set phone_hash=null,phone_status='none',pointer_until=null,revision=revision+1 where id=s.id;return jsonb_build_object('phone','none');end if;
 if s.phone_status='pending' then if s.pair_expires is null or s.pair_expires<=clock_timestamp() then raise exception 'session unavailable' using errcode='42501';end if;if a='state' then return jsonb_build_object('phone','pending');end if;raise exception 'pending approval' using errcode='42501';end if;
 if s.phone_status<>'approved' then raise exception 'session unavailable' using errcode='42501';end if;
 if a='state' then return cri_live_private.snapshot(s)-'id';end if;
 if a not in ('next','previous','goto','reveal','blank','timer','reset-timer','pointer','hide','pause','pause-duration') then raise exception 'forbidden' using errcode='42501';end if;
 if a not in ('pointer','hide') and s.last_phone_command>clock_timestamp()-interval '150 milliseconds' then raise exception 'command rate limit' using errcode='22023';end if;
 s:=cri_live_private.transition(s,a,d);
 update cri_live_private.sessions set frame_index=s.frame_index,revision=s.revision,revealed=s.revealed,blank=s.blank,pause_until=s.pause_until,pause_minutes=s.pause_minutes,timer_started=s.timer_started,timer_seconds=s.timer_seconds,pointer_x=s.pointer_x,pointer_y=s.pointer_y,pointer_until=s.pointer_until,last_pointer=s.last_pointer,last_phone_command=case when a in ('pointer','hide') then last_phone_command else clock_timestamp() end where id=s.id;
 return cri_live_private.snapshot(s)-'id';
end $function$;

CREATE OR REPLACE FUNCTION cri_live_private.snapshot(s cri_live_private.sessions)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',s.id,'count',s.frame_count,'index',s.frame_index,'revision',s.revision,'revealed',s.revealed,'blank',s.blank,'pauseUntil',s.pause_until,'pauseMinutes',s.pause_minutes,'serverNow',clock_timestamp(),'timerStarted',s.timer_started,'timerSeconds',s.timer_seconds,'phone',s.phone_status,'expiresAt',s.expires_at,'closed',s.closed,'pointer',case when s.pointer_until>clock_timestamp() then jsonb_build_object('x',s.pointer_x,'y',s.pointer_y,'until',s.pointer_until) else null end)
$function$;

CREATE OR REPLACE FUNCTION cri_live_private.teacher(a text, sid uuid, d jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   if exists(select 1 from cri_live_private.sessions where owner_id=u and cri_live_private.valid_session(sessions)) and coalesce(d->'replace','false'::jsonb) <> 'true'::jsonb then raise exception 'session already active' using errcode='23505';end if;
   delete from cri_live_private.sessions where owner_id=u;
   insert into cri_live_private.sessions(owner_id,auth_session,organization_id,frame_count) values(u,asid,oid,n) returning * into s;
   return cri_live_private.snapshot(s);
 end if;
 select * into s from cri_live_private.sessions where id=sid and owner_id=u and auth_session=asid for update;
 if not found or not cri_live_private.valid_session(s) then raise exception 'session unavailable' using errcode='42501';end if;
 if a='state' then
   -- Keep the phone usable during short reconnects, but never let it prolong an abandoned teacher session.
   if s.teacher_seen_at<clock_timestamp()-interval '10 seconds' then update cri_live_private.sessions set teacher_seen_at=clock_timestamp() where id=s.id returning * into s;end if;
   return cri_live_private.snapshot(s);
 end if;
 if a='pair' then h:=cri_live_private.token_hash(d->>'token');if h is null then raise exception 'invalid token';end if;s.pair_hash:=h;s.pair_expires:=clock_timestamp()+interval '2 minutes';s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 elsif a='approve' then if s.phone_status<>'pending' or s.pair_expires is null or s.pair_expires<=clock_timestamp() or (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale pairing' using errcode='40001';end if;s.phone_status:='approved';s.pair_expires:=null;s.revision:=s.revision+1;
 elsif a='revoke' then s.pair_hash:=null;s.pair_expires:=null;s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 elsif a='end' then s.closed:=true;s.pair_hash:=null;s.phone_hash:=null;s.phone_status:='none';s.pointer_until:=null;s.revision:=s.revision+1;
 else s:=cri_live_private.transition(s,a,d);
 end if;
 update cri_live_private.sessions set frame_index=s.frame_index,revision=s.revision,revealed=s.revealed,blank=s.blank,pause_until=s.pause_until,pause_minutes=s.pause_minutes,timer_started=s.timer_started,timer_seconds=s.timer_seconds,closed=s.closed,pair_hash=s.pair_hash,pair_expires=s.pair_expires,phone_hash=s.phone_hash,phone_status=s.phone_status,pointer_x=s.pointer_x,pointer_y=s.pointer_y,pointer_until=s.pointer_until,last_pointer=s.last_pointer where id=s.id;
 return cri_live_private.snapshot(s);
end $function$;

CREATE OR REPLACE FUNCTION cri_live_private.transition(s cri_live_private.sessions, a text, d jsonb)
 RETURNS cri_live_private.sessions
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; x double precision; y double precision;
begin
 if a in ('pointer','hide') then
   if (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale revision' using errcode='40001'; end if;
   if a='hide' then s.pointer_until:=null; return s; end if;
   if s.blank or s.pause_until is not null then raise exception 'blank' using errcode='22023'; end if;
   if s.last_pointer is not null and s.last_pointer>clock_timestamp()-interval '200 milliseconds' then return s; end if;
   if jsonb_typeof(d->'x') is distinct from 'number' or jsonb_typeof(d->'y') is distinct from 'number' then raise exception 'invalid pointer'; end if;
   x:=(d->>'x')::double precision; y:=(d->>'y')::double precision;
   if x<0 or x>1 or y<0 or y>1 then raise exception 'invalid pointer'; end if;
   s.pointer_x:=x;s.pointer_y:=y;s.pointer_until:=clock_timestamp()+interval '2500 milliseconds';s.last_pointer:=clock_timestamp();return s;
 end if;
 if (d->>'revision')::bigint is distinct from s.revision then raise exception 'stale revision' using errcode='40001'; end if;
 if s.pause_until is not null and a not in ('pause','pause-duration') then raise exception 'break active' using errcode='22023'; end if;
 case a
 when 'pause-duration' then
   if jsonb_typeof(d->'minutes') is distinct from 'number' or d->>'minutes' not in ('2','5','10') then raise exception 'invalid break duration' using errcode='22023';end if;
   s.pause_minutes:=(d->>'minutes')::integer;
 when 'pause' then
   if s.pause_until is not null then s.pause_until:=null;else s.pause_until:=clock_timestamp()+make_interval(mins=>s.pause_minutes);end if;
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
end $function$;

commit;
