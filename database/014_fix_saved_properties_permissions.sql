-- RentCheck migration 014: fix "permission denied for table saved_properties".
-- Run in the Supabase SQL Editor. Safe to re-run.
-- Creates the table if missing and (re)applies grants and policies.

create table if not exists public.saved_properties (
  tenant_id   uuid not null references public.profiles (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (tenant_id, property_id)
);

alter table public.saved_properties enable row level security;

grant select, insert, update, delete on public.saved_properties to authenticated;
revoke all on public.saved_properties from anon;

drop policy if exists "Tenants can view their saved properties" on public.saved_properties;
create policy "Tenants can view their saved properties"
  on public.saved_properties for select to authenticated
  using (tenant_id = auth.uid());

drop policy if exists "Tenants can save properties" on public.saved_properties;
create policy "Tenants can save properties"
  on public.saved_properties for insert to authenticated
  with check (tenant_id = auth.uid() and public.has_role('tenant'));

drop policy if exists "Tenants can update saved properties" on public.saved_properties;
create policy "Tenants can update saved properties"
  on public.saved_properties for update to authenticated
  using (tenant_id = auth.uid())
  with check (tenant_id = auth.uid());

drop policy if exists "Tenants can remove saved properties" on public.saved_properties;
create policy "Tenants can remove saved properties"
  on public.saved_properties for delete to authenticated
  using (tenant_id = auth.uid());
