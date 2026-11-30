begin;
drop trigger cri_live_notify_teacher on cri_live_private.sessions;
drop policy cri_live_teacher_receive on realtime.messages;
drop function cri_live_private.notify_teacher();
drop function cri_live_private.can_listen(text);
commit;
