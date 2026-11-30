begin;
alter table cri_live_private.sessions add column teacher_seen_at timestamptz not null default clock_timestamp();
create or replace function cri_live_private.valid_session(s cri_live_private.sessions) returns boolean language sql stable set search_path='' as $f$
 select not s.closed and s.expires_at>now() and s.teacher_seen_at>now()-interval '60 seconds'
 and exists(select 1 from auth.sessions a where a.id=s.auth_session and a.user_id=s.owner_id and (a.not_after is null or a.not_after>now()))
 and exists(select 1 from public.cri_memberships m where m.user_id=s.owner_id and m.organization_id=s.organization_id and m.active and m.role in ('admin','teacher'))
$f$;
create or replace function cri_live_private.teacher(a text, sid uuid, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $f$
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
 update cri_live_private.sessions set frame_index=s.frame_index,revision=s.revision,revealed=s.revealed,blank=s.blank,timer_started=s.timer_started,timer_seconds=s.timer_seconds,closed=s.closed,pair_hash=s.pair_hash,pair_expires=s.pair_expires,phone_hash=s.phone_hash,phone_status=s.phone_status,pointer_x=s.pointer_x,pointer_y=s.pointer_y,pointer_until=s.pointer_until,last_pointer=s.last_pointer where id=s.id;
 return cri_live_private.snapshot(s);
end $f$;
commit;
