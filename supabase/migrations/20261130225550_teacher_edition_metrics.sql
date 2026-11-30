
-- Teacher reporting exposes only minimal educational metrics, never private Reader payloads.
create function cri_schedule_private.teacher_edition_metrics(p_edition uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'edition_id',e.id,'course_id',e.course_id,'organization_id',e.organization_id,'course_version',e.course_version,
   'enrolled',coalesce(n.enrolled,0),'waiting',coalesce(w.waiting,0)
 ) order by e.id),'[]'::jsonb)
 from public.cri_course_editions e
 join public.cri_course_versions v on v.organization_id=e.organization_id and v.course_id=e.course_id and v.course_version=e.course_version and v.status='published'
 cross join lateral (select count(*) enrolled from public.cri_course_enrollments x
 join public.cri_memberships m on m.organization_id=e.organization_id and m.user_id=x.user_id and m.role='learner' and m.active
 where x.edition_id=e.id) n
 cross join lateral (select count(*) waiting from cri_homework_private.assignments a
 join cri_homework_private.recipients r on r.assignment_id=a.id
 join public.cri_course_enrollments x on x.edition_id=e.id and x.user_id=r.learner_id
 join public.cri_memberships m on m.organization_id=e.organization_id and m.user_id=x.user_id and m.role='learner' and m.active
 where a.edition_id=e.id and not a.cancelled and r.state in ('SUBMITTED','IN_REVIEW')) w
 where auth.uid() is not null and (p_edition is null or e.id=p_edition)
 and cri_schedule_private.active_course_staff(e.organization_id,e.course_id)
$$;
create function cri_schedule_private.teacher_edition_results(p_edition uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare e public.cri_course_editions; v public.cri_course_versions;
begin
 select * into e from public.cri_course_editions where id=p_edition;
 if not found or auth.uid() is null or not cri_schedule_private.active_course_staff(e.organization_id,e.course_id) then
   raise exception 'edition_forbidden' using errcode='42501';
 end if;
 select * into v from public.cri_course_versions where organization_id=e.organization_id and course_id=e.course_id and course_version=e.course_version and status='published';
 if not found then raise exception 'edition_forbidden' using errcode='42501';end if;
 return (
   select coalesce(jsonb_agg(jsonb_build_object(
    'learner_id',n.user_id,'display_name',coalesce(nullif(btrim(p.display_name),''),'Corsista '||left(n.user_id::text,8)),
    'completed',coalesce(c.completed,0),'total',v.unit_count,'homework_assigned',coalesce(w.assigned,0),'homework_waiting',coalesce(w.waiting,0),'homework_graded',coalesce(w.graded,0)
   ) order by coalesce(p.display_name,''),n.user_id),'[]'::jsonb)
   from public.cri_course_enrollments n
   join public.cri_memberships m on m.organization_id=e.organization_id and m.user_id=n.user_id and m.role='learner' and m.active
   left join public.cri_profiles p on p.user_id=n.user_id
   left join public.cri_course_progress pr on pr.edition_id=e.id and pr.version_id=v.id and pr.user_id=n.user_id and pr.kind='reader'
   cross join lateral (select count(*) completed from public.cri_course_units u where u.version_id=v.id
    and jsonb_typeof(pr.payload->'completed')='array' and (pr.payload->'completed') ? u.lesson_id) c
   cross join lateral (select count(*) assigned,count(*) filter(where r.state in ('SUBMITTED','IN_REVIEW')) waiting,count(*) filter(where r.state='GRADED') graded
     from cri_homework_private.assignments a join cri_homework_private.recipients r on r.assignment_id=a.id
     where a.edition_id=e.id and not a.cancelled and r.learner_id=n.user_id) w
   where n.edition_id=e.id
 );
end $$;
create function public.cri_teacher_edition_metrics(p_edition uuid default null)
returns jsonb language sql stable set search_path='' as $$select cri_schedule_private.teacher_edition_metrics(p_edition)$$;
create function public.cri_teacher_edition_results(p_edition uuid)
returns jsonb language sql stable set search_path='' as $$select cri_schedule_private.teacher_edition_results(p_edition)$$;
revoke all on function cri_schedule_private.teacher_edition_metrics(uuid),cri_schedule_private.teacher_edition_results(uuid),public.cri_teacher_edition_metrics(uuid),public.cri_teacher_edition_results(uuid) from public,anon;
grant execute on function cri_schedule_private.teacher_edition_metrics(uuid),cri_schedule_private.teacher_edition_results(uuid),public.cri_teacher_edition_metrics(uuid),public.cri_teacher_edition_results(uuid) to authenticated;
comment on function public.cri_teacher_edition_results(uuid) is 'Active course staff only: exact published edition enrollment and completed lesson count. No notes, quiz answers, response text or private study history.';
