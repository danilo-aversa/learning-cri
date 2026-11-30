begin;
create function cri_question_private.latest_practice(p_edition uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare aid uuid;
begin
 if auth.uid() is null or cri_schedule_private.verified_email() is null or not cri_schedule_private.edition_access(p_edition) then raise exception 'question_attempt_forbidden' using errcode='42501';end if;
 select id into aid from cri_question_private.quiz_attempts where user_id=auth.uid() and edition_id=p_edition order by created_at desc,id desc limit 1;
 if aid is null then return null;end if;
 return cri_question_private.attempt_state(aid);
end $$;
create function public.cri_qb_latest_practice(p_edition uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select cri_question_private.latest_practice(p_edition) $$;
revoke all on function cri_question_private.latest_practice(uuid),public.cri_qb_latest_practice(uuid) from public,anon,authenticated;
grant execute on function cri_question_private.latest_practice(uuid),public.cri_qb_latest_practice(uuid) to authenticated;
commit;
