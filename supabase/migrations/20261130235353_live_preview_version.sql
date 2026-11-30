-- Opaque version of the already authorized preview; no payload or additional data access.
CREATE OR REPLACE FUNCTION cri_live_private.snapshot(s cri_live_private.sessions)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',s.id,'count',s.frame_count,'index',s.frame_index,'revision',s.revision,'revealed',s.revealed,'blank',s.blank,'pauseUntil',s.pause_until,'pauseMinutes',s.pause_minutes,'serverNow',clock_timestamp(),'timerStarted',s.timer_started,'timerSeconds',s.timer_seconds,'phone',s.phone_status,'expiresAt',s.expires_at,'closed',s.closed,'previewVersion',case when s.phone_status='approved' and not s.closed then (select p.xmin::text from cri_live_private.previews p where p.session_id=s.id and p.frame_index=s.frame_index and p.revealed=s.revealed) else null end,'pointer',case when s.pointer_until>clock_timestamp() then jsonb_build_object('x',s.pointer_x,'y',s.pointer_y,'until',s.pointer_until) else null end)
$function$
;
