-- RentCheck migration 009
-- Advertisers can edit their own listing details and mark homes available/occupied.
-- Property search and details now require an authenticated account.
-- Run after migrations 001 through 008.

-- Stop anonymous (signed-out) users from reading listings or listing photos.
drop policy if exists "Anyone can read published properties" on public.properties;
drop policy if exists "Anyone can read photos of published properties" on public.property_photos;

create policy "Authenticated users can read published available properties"
  on public.properties for select to authenticated
  using (listing_status = 'active' and availability_status = 'available');

create policy "Authenticated users can read photos of published available properties"
  on public.property_photos for select to authenticated
  using (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id
      and p.listing_status = 'active'
      and p.availability_status = 'available'
  ));

-- Owners can update their own active/inactive listings, never verification or admin status.
create policy "Advertisers can update their own listings"
  on public.properties for update to authenticated
  using (advertiser_id = auth.uid() and public.has_role('advertiser') and listing_status in ('draft', 'active', 'inactive'))
  with check (advertiser_id = auth.uid() and public.has_role('advertiser') and listing_status in ('draft', 'active', 'inactive'));

revoke update on public.properties from anon, authenticated;
grant update (title, description, property_type, city, neighborhood, monthly_rent_etb,
              bedrooms, bathrooms, size_sqm, furnished, availability_status, updated_at)
  on public.properties to authenticated;

-- The authenticated browse policy above intentionally excludes occupied homes.
-- Owners retain their separate own-property SELECT policy from migration 003.

-- Price insights are also limited to signed-in users.
revoke execute on function public.price_insight(uuid) from anon;
grant execute on function public.price_insight(uuid) to authenticated;
