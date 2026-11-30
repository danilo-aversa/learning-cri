begin;
alter table public.cri_calendar_events
 add column delivery_mode text not null default 'unspecified' check (delivery_mode in ('unspecified','in_person','online')),
 add column meeting_url text not null default '' check (length(meeting_url)<=1000 and (meeting_url='' or meeting_url ~ '^https://[^[:space:]]+$')),
 add column equipment text not null default '' check (length(equipment)<=1000);
alter table public.cri_calendar_events add constraint calendar_delivery_fields check (
 (delivery_mode='unspecified' and meeting_url='') or
 (delivery_mode='in_person' and length(btrim(place))>0 and meeting_url='') or
 (delivery_mode='online' and place='')
);
grant insert(delivery_mode,meeting_url,equipment), update(delivery_mode,meeting_url,equipment) on public.cri_calendar_events to authenticated;
commit;