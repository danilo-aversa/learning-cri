-- Keep central history synchronized with future managed practice-only releases.
-- The receipt is inserted only after the canonical release units are complete.
-- A failed import aborts the same publication transaction.
begin;
create function cri_question_private.pin_managed_release() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 perform cri_question_private.import_version(new.version_id);
 return new;
end $$;
revoke all on function cri_question_private.pin_managed_release() from public,anon,authenticated;
create trigger qb_pin_managed_release after insert on cri_schedule_private.course_release_receipts
for each row execute function cri_question_private.pin_managed_release();
commit;
