-- RentCheck migration 013: saved (favorite) properties for tenants.
-- Run after 001-012. Safe to re-run.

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

-- A tenant keeps seeing a property they saved even if it is later
-- rented or unpublished, so their saved list never shows broken entries.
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
