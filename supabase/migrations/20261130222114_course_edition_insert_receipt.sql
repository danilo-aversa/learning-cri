-- INSERT ... RETURNING must evaluate staff visibility against the new row itself.
-- The stable edition_access lookup cannot see an uncommitted new tuple in its original snapshot.
drop policy edition_read on public.cri_course_editions;
create policy edition_read on public.cri_course_editions for select to authenticated using (
 cri_schedule_private.course_staff(organization_id,course_id) or cri_schedule_private.edition_access(id)
);