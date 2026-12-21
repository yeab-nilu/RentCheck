-- RentCheck Phase 5: tenant reports, private evidence, and admin investigation.
-- Run after migrations 001-007 in Supabase SQL Editor.

create table public.property_reports (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('fake_listing','duplicate_listing','ownership_concern','misleading_information','suspicious_payment','harassment_or_safety','other')),
  description text not null check (char_length(btrim(description)) between 20 and 2000),
  status text not null default 'pending' check (status in ('pending','in_review','resolved','rejected')),
  admin_notes text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index property_reports_status_created_idx on public.property_reports(status, created_at desc);
create index property_reports_reporter_idx on public.property_reports(reporter_id, created_at desc);
create unique index one_open_report_per_tenant_property
  on public.property_reports(property_id, reporter_id)
  where status in ('pending','in_review');

create table public.property_report_evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.property_reports(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  created_at timestamptz not null default now()
);

create table public.property_report_activity (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.property_reports(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  old_status text,
  new_status text not null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.property_reports enable row level security;
alter table public.property_report_evidence enable row level security;
alter table public.property_report_activity enable row level security;

create policy "Tenants can view their own reports and admins can view all"
 on public.property_reports for select to authenticated
 using (reporter_id = auth.uid() or public.has_role('admin'));
create policy "Reporters and admins can view evidence"
 on public.property_report_evidence for select to authenticated
 using (exists (select 1 from public.property_reports r where r.id = report_id and (r.reporter_id = auth.uid() or public.has_role('admin'))));
create policy "Reporters can attach evidence to their own reports"
 on public.property_report_evidence for insert to authenticated
 with check (exists (select 1 from public.property_reports r where r.id = report_id and r.reporter_id = auth.uid()));
create policy "Reporters and admins can view report activity"
 on public.property_report_activity for select to authenticated
 using (exists (select 1 from public.property_reports r where r.id = report_id and (r.reporter_id = auth.uid() or public.has_role('admin'))));

revoke all on public.property_reports, public.property_report_evidence, public.property_report_activity from anon, authenticated;
grant select on public.property_reports, public.property_report_evidence, public.property_report_activity to authenticated;
grant insert (report_id, storage_path, file_name) on public.property_report_evidence to authenticated;

create or replace function public.submit_property_report(
 p_property_id uuid, p_category text, p_description text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_report_id uuid;
begin
 if auth.uid() is null then raise exception 'Please sign in before submitting a report.'; end if;
 if not public.has_role('tenant') then raise exception 'Only tenant accounts can submit property reports.'; end if;
 if p_category not in ('fake_listing','duplicate_listing','ownership_concern','misleading_information','suspicious_payment','harassment_or_safety','other') then raise exception 'Choose a valid report reason.'; end if;
 if char_length(btrim(coalesce(p_description,''))) < 20 or char_length(btrim(p_description)) > 2000 then raise exception 'Please provide between 20 and 2000 characters of details.'; end if;
 if not exists (select 1 from public.properties p where p.id=p_property_id and p.listing_status in ('active','inactive','suspended')) then raise exception 'This property cannot be reported.'; end if;
 insert into public.property_reports(property_id,reporter_id,category,description)
 values (p_property_id,auth.uid(),p_category,btrim(p_description)) returning id into v_report_id;
 insert into public.property_report_activity(report_id,actor_id,old_status,new_status,note)
 values (v_report_id,auth.uid(),null,'pending','Report submitted by tenant.');
 return v_report_id;
end; $$;
revoke execute on function public.submit_property_report(uuid,text,text) from public, anon;
grant execute on function public.submit_property_report(uuid,text,text) to authenticated;

create or replace function public.admin_review_property_report(
 p_report_id uuid, p_status text, p_admin_notes text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old_status text;
begin
 if auth.uid() is null or not public.has_role('admin') then raise exception 'Administrator access required.'; end if;
 if p_status not in ('in_review','resolved','rejected') then raise exception 'Invalid report decision.'; end if;
 if char_length(coalesce(p_admin_notes,'')) > 2000 then raise exception 'Notes cannot exceed 2000 characters.'; end if;
 select status into v_old_status from public.property_reports where id=p_report_id for update;
 if not found then raise exception 'Report not found.'; end if;
 update public.property_reports set status=p_status, admin_notes=nullif(btrim(coalesce(p_admin_notes,'')),''), reviewed_by=auth.uid(), reviewed_at=now(), updated_at=now() where id=p_report_id;
 insert into public.property_report_activity(report_id,actor_id,old_status,new_status,note)
 values (p_report_id,auth.uid(),v_old_status,p_status,nullif(btrim(coalesce(p_admin_notes,'')),''));
end; $$;
revoke execute on function public.admin_review_property_report(uuid,text,text) from public, anon;
grant execute on function public.admin_review_property_report(uuid,text,text) to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('report-evidence','report-evidence',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
create policy "Tenant uploads evidence for own report"
 on storage.objects for insert to authenticated
 with check (bucket_id='report-evidence' and (storage.foldername(name))[1]=auth.uid()::text and exists (
   select 1 from public.property_reports r where r.id=((storage.foldername(name))[2])::uuid and r.reporter_id=auth.uid()
 ));
create policy "Reporters and admins can read report evidence files"
 on storage.objects for select to authenticated
 using (bucket_id='report-evidence' and exists (
   select 1 from public.property_report_evidence e join public.property_reports r on r.id=e.report_id
   where e.storage_path=name and (r.reporter_id=auth.uid() or public.has_role('admin'))
 ));
