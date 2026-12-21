-- =====================================================================
-- RentCheck migration 004
-- Lets anyone (even without logging in) browse PUBLISHED properties and
-- their photos, and adds a price comparison helper.
-- Run after 001, 002 and 003.
-- =====================================================================

-- ---------- 1. Who may read what -------------------------------------
-- Drafts, hidden, suspended and removed listings stay private to their owner
-- (the "own properties" rules from migration 003 still apply as well).

create policy "Anyone can read published properties"
  on public.properties for select to anon, authenticated
  using (listing_status = 'active');

create policy "Anyone can read photos of published properties"
  on public.property_photos for select to anon, authenticated
  using (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id and p.listing_status = 'active'
  ));

grant select on public.properties, public.property_photos to anon;

-- Faster searching and sorting of published properties
create index properties_browse_idx
  on public.properties (listing_status, availability_status, monthly_rent_etb);

-- ---------- 2. Price comparison --------------------------------------
-- For one published property, returns the typical rent of SIMILAR homes:
-- same neighborhood and same number of bedrooms. If fewer than 3 such homes
-- exist, it widens to the whole city. If still fewer than 3, it returns nothing
-- (too little data to say anything fair).
-- Only totals are returned, never other advertisers' details.

create function public.price_insight(p_property_id uuid)
returns table (scope text, similar_count int, median_rent numeric, min_rent numeric, max_rent numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with subject as (
    select id, lower(btrim(city)) as city, lower(btrim(neighborhood)) as hood, bedrooms
    from public.properties
    where id = p_property_id and listing_status = 'active'
  ),
  in_hood as (
    select 'neighborhood'::text as scope,
           count(*)::int as n,
           (percentile_cont(0.5) within group (order by p.monthly_rent_etb))::numeric as med,
           min(p.monthly_rent_etb) as lo,
           max(p.monthly_rent_etb) as hi
    from public.properties p, subject s
    where p.listing_status = 'active' and p.id <> s.id and p.bedrooms = s.bedrooms
      and lower(btrim(p.city)) = s.city and lower(btrim(p.neighborhood)) = s.hood
  ),
  in_city as (
    select 'city'::text as scope,
           count(*)::int as n,
           (percentile_cont(0.5) within group (order by p.monthly_rent_etb))::numeric as med,
           min(p.monthly_rent_etb) as lo,
           max(p.monthly_rent_etb) as hi
    from public.properties p, subject s
    where p.listing_status = 'active' and p.id <> s.id and p.bedrooms = s.bedrooms
      and lower(btrim(p.city)) = s.city
  )
  select scope, n, med, lo, hi from in_hood where n >= 3
  union all
  select scope, n, med, lo, hi from in_city
   where n >= 3 and not exists (select 1 from in_hood where n >= 3);
$$;

revoke execute on function public.price_insight(uuid) from public;
grant  execute on function public.price_insight(uuid) to anon, authenticated;
