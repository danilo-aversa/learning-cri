CREATE OR REPLACE FUNCTION cri_homework_private.document_list(p_course text, p_course_version integer, p_organization uuid DEFAULT NULL::uuid, p_edition uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'title',d.draft->>'title','revision',d.revision,'state',d.state,'organizationId',d.organization_id,'canEdit',cri_homework_private.can_author(d)) order by d.updated_at desc,d.id),'[]'::jsonb)
 from (select d0.* from cri_homework_private.documents d0 where (p_course is null or d0.course_id=p_course) and (p_course_version is null or d0.course_version=p_course_version) and (p_organization is null or d0.organization_id=p_organization) and (p_edition is null or exists(select 1 from public.cri_course_editions e where e.id=p_edition and e.organization_id=d0.organization_id and e.course_id=d0.course_id and e.course_version=d0.course_version)) and (cri_homework_private.can_author(d0) or (d0.state='IN_REVIEW' and d0.owner_id<>(select auth.uid()) and cri_schedule_private.member(d0.organization_id,array['reviewer']))) order by d0.updated_at desc,d0.id limit 500) d
$function$
;
CREATE OR REPLACE FUNCTION cri_homework_private.staff_editions(p_course text, p_course_version integer, p_organization uuid DEFAULT NULL::uuid, p_edition uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'organizationId',e.organization_id,'courseId',e.course_id,'courseVersion',e.course_version) order by e.title,e.id),'[]'::jsonb)
 from public.cri_course_editions e where (p_course is null or e.course_id=p_course) and (p_course_version is null or e.course_version=p_course_version) and (p_organization is null or e.organization_id=p_organization) and (p_edition is null or e.id=p_edition) and cri_homework_private.is_staff(e.id)
$function$
;
