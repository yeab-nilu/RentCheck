-- Require advertiser identity approval before a listing can be published or
-- read by the public. Run after migration 010.

create or replace function public.publish_property(p_property_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo_count int;
begin
  perform 1 from public.properties
   where id = p_property_id
     and advertiser_id = auth.uid()
     and listing_status = 'draft';
  if not found then
    raise exception 'Property not found, or it is already published.';
  end if;

  if not exists (
    select 1
      from public.advertiser_profiles
     where user_id = auth.uid()
       and verification_status = 'verified'
  ) then
    raise exception 'Your advertiser identity must be verified before publishing listings.';
  end if;

  select count(*) into v_photo_count
    from public.property_photos
   where property_id = p_property_id;
  if v_photo_count < 3 or v_photo_count > 10 then
    raise exception 'A property needs between 3 and 10 photos (it has %).', v_photo_count;
  end if;

  update public.properties
     set listing_status = 'active', updated_at = now()
   where id = p_property_id;
end;
$$;

revoke execute on function public.publish_property(uuid) from public, anon;
grant execute on function public.publish_property(uuid) to authenticated;

-- This helper exposes only whether a specific property is publicly eligible.
-- SECURITY DEFINER is needed because anonymous visitors cannot read advertiser
-- identity records directly.
create or replace function public.is_publicly_verified_property(p_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.properties p
      join public.advertiser_profiles ap on ap.user_id = p.advertiser_id
     where p.id = p_property_id
       and p.listing_status = 'active'
       and p.availability_status = 'available'
       and ap.verification_status = 'verified'
  );
$$;

revoke execute on function public.is_publicly_verified_property(uuid)
  from public, anon, authenticated;
grant execute on function public.is_publicly_verified_property(uuid)
  to anon, authenticated;

create or replace function public.price_insight(p_property_id uuid)
returns table (scope text, similar_count int, median_rent numeric, min_rent numeric, max_rent numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with subject as (
    select id, lower(btrim(city)) as city, lower(btrim(neighborhood)) as hood, bedrooms
      from public.properties
     where id = p_property_id
       and public.is_publicly_verified_property(id)
  ),
  in_hood as (
    select 'neighborhood'::text as scope,
           count(*)::int as n,
           (percentile_cont(0.5) within group (order by p.monthly_rent_etb))::numeric as med,
           min(p.monthly_rent_etb) as lo,
           max(p.monthly_rent_etb) as hi
      from public.properties p, subject s
     where p.id <> s.id
       and p.bedrooms = s.bedrooms
       and lower(btrim(p.city)) = s.city
       and lower(btrim(p.neighborhood)) = s.hood
       and public.is_publicly_verified_property(p.id)
  ),
  in_city as (
    select 'city'::text as scope,
           count(*)::int as n,
           (percentile_cont(0.5) within group (order by p.monthly_rent_etb))::numeric as med,
           min(p.monthly_rent_etb) as lo,
           max(p.monthly_rent_etb) as hi
      from public.properties p, subject s
     where p.id <> s.id
       and p.bedrooms = s.bedrooms
       and lower(btrim(p.city)) = s.city
       and public.is_publicly_verified_property(p.id)
  )
  select scope, n, med, lo, hi from in_hood where n >= 3
  union all
  select scope, n, med, lo, hi from in_city
   where n >= 3 and not exists (select 1 from in_hood where n >= 3);
$$;

revoke execute on function public.price_insight(uuid) from public;
grant execute on function public.price_insight(uuid) to anon, authenticated;

drop policy if exists "Public can read published available properties" on public.properties;
drop policy if exists "Authenticated users can read published available properties" on public.properties;
drop policy if exists "Anyone can read published properties" on public.properties;
create policy "Verified advertisers can publish available properties"
  on public.properties for select to anon, authenticated
  using (public.is_publicly_verified_property(id));

drop policy if exists "Public can read photos of published available properties" on public.property_photos;
drop policy if exists "Authenticated users can read photos of published available properties" on public.property_photos;
drop policy if exists "Anyone can read photos of published properties" on public.property_photos;
create policy "Verified advertisers photos are publicly readable"
  on public.property_photos for select to anon, authenticated
  using (public.is_publicly_verified_property(property_id));

grant select on public.properties, public.property_photos to anon;
