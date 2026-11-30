begin;
do $qa$
declare s cri_live_private.sessions; x cri_live_private.sessions; j jsonb;
begin
 s.revision:=1;s.frame_count:=3;s.frame_index:=1;s.blank:=false;s.revealed:=true;s.pause_minutes:=5;
 x:=cri_live_private.transition(s,'pause-duration','{"revision":1,"minutes":2}');
 if x.pause_minutes<>2 or x.pause_until is not null then raise exception 'duration';end if;
 x:=cri_live_private.transition(x,'pause','{"revision":2}');
 if x.pause_until<clock_timestamp()+interval '119 seconds' or x.pause_until>clock_timestamp()+interval '121 seconds' then raise exception 'deadline';end if;
 j:=cri_live_private.snapshot(x);if j->>'pauseUntil' is null or j->>'pauseMinutes'<>'2' then raise exception 'snapshot';end if;
 begin perform cri_live_private.transition(x,'next','{"revision":3}');raise exception 'navigation allowed';exception when invalid_parameter_value then null;end;
 begin perform cri_live_private.transition(x,'pointer','{"revision":3,"x":0.5,"y":0.5}');raise exception 'pointer allowed';exception when invalid_parameter_value then null;end;
 begin perform cri_live_private.transition(x,'pause-duration','{"revision":3,"minutes":3}');raise exception 'bad preset';exception when invalid_parameter_value then null;end;
 x:=cri_live_private.transition(x,'pause','{"revision":3}');
 if x.pause_until is not null or x.frame_index<>1 or not x.revealed or x.blank then raise exception 'resume';end if;
end $qa$;
rollback;
select 'PASS' as pause_gate;
