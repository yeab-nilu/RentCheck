-- RentCheck migration 010
-- Restore public read-only property browsing while keeping occupied listings hidden.
-- Run after migration 009.

-- Public visitors may read only active, available listings.
drop policy if exists "Authenticated users can read published available properties" on public.properties;
drop policy if exists "Authenticated users can read photos of published available properties" on public.property_photos;
drop policy if exists "Public can read published available properties" on public.properties;
drop policy if exists "Public can read photos of published available properties" on public.property_photos;

create policy "Public can read published available properties"
  on public.properties for select to anon, authenticated
  using (listing_status = 'active' and availability_status = 'available');

create policy "Public can read photos of published available properties"
  on public.property_photos for select to anon, authenticated
  using (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id
      and p.listing_status = 'active'
      and p.availability_status = 'available'
  ));

-- Keep public access read-only; advertiser update permissions from migration 009 remain unchanged.
grant select on public.properties, public.property_photos to anon;
grant execute on function public.price_insight(uuid) to anon;
