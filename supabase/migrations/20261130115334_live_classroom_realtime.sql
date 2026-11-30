begin;
-- Realtime carries an empty invalidation, never lesson material, identity, token or state.
create function cri_live_private.can_listen(topic text) returns boolean language sql stable security definer set search_path='' as $f$
 select ((select auth.jwt())->>'is_anonymous')='false'
 and exists(select 1 from cri_live_private.sessions s where 'cri-live:'||s.id::text=topic
 and s.owner_id=(select auth.uid()) and s.auth_session::text=((select auth.jwt())->>'session_id') and cri_live_private.valid_session(s))
$f$;
revoke all on function cri_live_private.can_listen(text) from public,anon,authenticated;
grant execute on function cri_live_private.can_listen(text) to authenticated;
create policy cri_live_teacher_receive on realtime.messages for select to authenticated using (
 extension='broadcast' and (select cri_live_private.can_listen(realtime.topic()))
);
create function cri_live_private.notify_teacher() returns trigger language plpgsql security definer set search_path='' as $f$
begin
 if new.revision is distinct from old.revision or new.pointer_until is distinct from old.pointer_until then
  begin
   perform realtime.send('{}'::jsonb,'changed','cri-live:'||new.id::text,true);
  exception when others then
   -- Fail safe: RPC remains authoritative and clients poll when Realtime is unavailable.
   raise log 'Learning CRI live invalidation unavailable';
  end;
 end if;
 return new;
end $f$;
revoke all on function cri_live_private.notify_teacher() from public,anon,authenticated;
create trigger cri_live_notify_teacher after update on cri_live_private.sessions for each row execute function cri_live_private.notify_teacher();
commit;
