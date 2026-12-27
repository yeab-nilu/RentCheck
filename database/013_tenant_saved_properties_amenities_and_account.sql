-- RentCheck migration 013: tenant functionality.
-- Adds: property amenities, saved (favorite) properties, the full list of
-- report reasons tenants asked for, a safe public advertiser-info lookup,
-- and a way to keep the profile phone in sync after a phone change.
-- Run after 001-012. Safe to re-run.

-- ---------- 1. Amenities on properties --------------------------------
alter table public.properties
  add column if not exists amenities text[] not null default '{}';

alter table public.properties
  drop constraint if exists properties_amenities_check;
alter table public.properties
  add constraint properties_amenities_check check (
    amenities <@ array[
      'parking', 'security_guard', 'generator', 'water_supply', 'elevator',
      'balcony', 'garden', 'internet', 'kitchen', 'laundry',
      'air_conditioning', 'furnished_kitchen'
    ]::text[]
  );

-- Advertisers may set amenities when creating/editing their listings
-- (column-level grants from 003/009 do not cover the new column).
grant insert (amenities) on public.properties to authenticated;
grant update (amenities) on public.properties to authenticated;

-- ---------- 2. Saved (favorite) properties ----------------------------
create table if not exists public.saved_properties (
  tenant_id   uuid not null references public.profiles (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (tenant_id, property_id)
);
create index if not exists saved_properties_tenant_created_idx
  on public.saved_properties (tenant_id, created_at desc);

alter table public.saved_properties enable row level security;

drop policy if exists "Tenants can view their saved properties" on public.saved_properties;
create policy "Tenants can view their saved properties"
  on public.saved_properties for select to authenticated
  using (tenant_id = auth.uid());

drop policy if exists "Tenants can save properties" on public.saved_properties;
create policy "Tenants can save properties"
  on public.saved_properties for insert to authenticated
  with check (tenant_id = auth.uid() and public.has_role('tenant'));

drop policy if exists "Tenants can remove saved properties" on public.saved_properties;
create policy "Tenants can remove saved properties"
  on public.saved_properties for delete to authenticated
  using (tenant_id = auth.uid());

revoke all on public.saved_properties from anon, authenticated;
grant select, insert, delete on public.saved_properties to authenticated;

-- A tenant keeps seeing a property they saved even if it is later rented
-- or unpublished, so their saved list never shows broken entries.
drop policy if exists "Tenants can read properties they saved" on public.properties;
create policy "Tenants can read properties they saved"
  on public.properties for select to authenticated
  using (exists (
    select 1 from public.saved_properties s
    where s.property_id = properties.id and s.tenant_id = auth.uid()
  ));

drop policy if exists "Tenants can read photos of properties they saved" on public.property_photos;
create policy "Tenants can read photos of properties they saved"
  on public.property_photos for select to authenticated
  using (exists (
    select 1 from public.saved_properties s
    where s.property_id = property_photos.property_id and s.tenant_id = auth.uid()
  ));

-- ---------- 3. Full tenant report reasons -----------------------------
-- New reasons: fake photos, non-existent property, impersonating the
-- owner, incorrect price/details, suspicious phone number or scam.
-- The old values stay valid so existing reports keep working.
alter table public.property_reports
  drop constraint if exists property_reports_category_check;
alter table public.property_reports
  add constraint property_reports_category_check check (category in (
    'fake_photos', 'nonexistent_property', 'duplicate_listing',
    'impersonation', 'incorrect_price_or_details', 'suspicious_phone_or_scam',
    'fake_listing', 'ownership_concern', 'misleading_information',
    'suspicious_payment', 'harassment_or_safety', 'other'
  ));

create or replace function public.submit_property_report(
 p_property_id uuid, p_category text, p_description text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_report_id uuid;
begin
 if auth.uid() is null then raise exception 'Please sign in before submitting a report.'; end if;
 if not public.has_role('tenant') then raise exception 'Only tenant accounts can submit property reports.'; end if;
 if p_category not in (
   'fake_photos','nonexistent_property','duplicate_listing','impersonation',
   'incorrect_price_or_details','suspicious_phone_or_scam','fake_listing',
   'ownership_concern','misleading_information','suspicious_payment',
   'harassment_or_safety','other'
 ) then raise exception 'Choose a valid report reason.'; end if;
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

-- ---------- 4. Public advertiser information --------------------------
-- Tenants can see who advertises a published property and whether that
-- advertiser's identity is verified. Phone numbers are never exposed.
create or replace function public.public_advertiser_info(p_property_id uuid)
returns table (
  display_name text,
  advertiser_type text,
  business_name text,
  identity_verified boolean
)
language sql stable security definer set search_path = '' as $$
  select
    coalesce(nullif(btrim(ap.business_name), ''), nullif(btrim(pr.full_name), ''), 'RentCheck advertiser'),
    ap.advertiser_type,
    ap.business_name,
    coalesce(ap.verification_status = 'verified', false)
  from public.properties p
  join public.profiles pr on pr.id = p.advertiser_id
  left join public.advertiser_profiles ap on ap.user_id = p.advertiser_id
  where p.id = p_property_id
    and p.listing_status = 'active'
    and p.availability_status = 'available';
$$;
revoke execute on function public.public_advertiser_info(uuid) from public;
grant execute on function public.public_advertiser_info(uuid) to anon, authenticated;

-- ---------- 5. Keep profile phone in sync after a phone change --------
-- The login phone is changed through Supabase Auth (OTP verified); this
-- copies the verified number into the profile row afterwards.
create or replace function public.sync_my_phone()
returns text
language plpgsql security definer set search_path = '' as $$
declare v_phone text;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  select '+' || coalesce(u.phone, '') into v_phone
  from auth.users u where u.id = auth.uid();
  update public.profiles set phone = v_phone, updated_at = now()
  where id = auth.uid();
  return v_phone;
end; $$;
revoke execute on function public.sync_my_phone() from public, anon;
grant execute on function public.sync_my_phone() to authenticated;
