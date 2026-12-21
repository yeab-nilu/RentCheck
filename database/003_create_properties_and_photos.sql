-- =====================================================================
-- RentCheck migration 003
-- Creates: properties, property_photos, the "property-photos" storage bucket
-- Adds:    has_role() helper, security rules, publish_property()
-- Run after 001 and 002.
-- =====================================================================

-- ---------- 1. Helper: does the logged-in user have a role? ----------
create function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = p_role
  );
$$;

revoke execute on function public.has_role(text) from public, anon;
grant  execute on function public.has_role(text) to authenticated;

-- ---------- 2. Tables ------------------------------------------------

create table public.properties (
  id                   uuid primary key default gen_random_uuid(),
  advertiser_id        uuid not null references public.profiles (id) on delete cascade,
  title                text not null check (char_length(btrim(title)) between 5 and 100),
  description          text not null check (char_length(btrim(description)) between 20 and 2000),
  property_type        text not null check (property_type in
                         ('apartment', 'condominium', 'house', 'villa', 'studio', 'room')),
  city                 text not null check (char_length(btrim(city)) between 2 and 60),
  neighborhood         text not null check (char_length(btrim(neighborhood)) between 2 and 80),
  monthly_rent_etb     numeric(12, 2) not null check (monthly_rent_etb > 0 and monthly_rent_etb <= 100000000),
  bedrooms             int not null check (bedrooms between 0 and 20),   -- 0 = studio or single room
  bathrooms            int not null check (bathrooms between 0 and 20),
  size_sqm             int check (size_sqm is null or size_sqm between 5 and 5000),
  furnished            boolean not null default false,

  -- draft    = being created (photos still uploading), not visible to anyone else
  -- active   = published
  -- inactive = hidden by the advertiser;  suspended / removed = set by an admin
  listing_status       text not null default 'draft'
                       check (listing_status in ('draft', 'active', 'inactive', 'suspended', 'removed')),
  availability_status  text not null default 'available'
                       check (availability_status in ('available', 'rented', 'unavailable')),
  -- set by admins only (a later feature)
  verification_status  text not null default 'unverified'
                       check (verification_status in ('unverified', 'verified', 'flagged')),

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index properties_advertiser_id_idx on public.properties (advertiser_id);

create table public.property_photos (
  id            uuid primary key default gen_random_uuid(),
  property_id   uuid not null references public.properties (id) on delete cascade,
  storage_path  text not null unique,                 -- e.g. <user id>/<property id>/<file>.jpg
  sort_order    int not null default 0 check (sort_order between 0 and 9),   -- 0 = cover photo
  created_at    timestamptz not null default now()
);

create index property_photos_property_id_idx on public.property_photos (property_id);

-- ---------- 3. Row Level Security ------------------------------------

-- Counts the photos of a property. It is a function because a security rule
-- on a table is not allowed to read that same table directly.
create function public.count_photos_of_property(p_property_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.property_photos where property_id = p_property_id;
$$;

revoke execute on function public.count_photos_of_property(uuid) from public, anon;
grant  execute on function public.count_photos_of_property(uuid) to authenticated;

alter table public.properties      enable row level security;
alter table public.property_photos enable row level security;

create policy "Advertisers can read their own properties"
  on public.properties for select to authenticated
  using (advertiser_id = auth.uid());

create policy "Advertisers can add properties for themselves"
  on public.properties for insert to authenticated
  with check (advertiser_id = auth.uid() and public.has_role('advertiser'));

create policy "Advertisers can read photos of their own properties"
  on public.property_photos for select to authenticated
  using (exists (
    select 1 from public.properties p
    where p.id = property_photos.property_id and p.advertiser_id = auth.uid()
  ));

-- A photo row may only point to the advertiser's own property, only to a file
-- inside their own folder, and a property may have at most 10 photos.
create policy "Advertisers can add photos to their own properties"
  on public.property_photos for insert to authenticated
  with check (
    exists (
      select 1 from public.properties p
      where p.id = property_photos.property_id and p.advertiser_id = auth.uid()
    )
    and property_photos.storage_path like
        auth.uid()::text || '/' || property_photos.property_id::text || '/%'
    and public.count_photos_of_property(property_photos.property_id) < 10
  );

-- ---------- 4. Column permissions ------------------------------------
-- An advertiser can fill in the details, but can NEVER set listing_status
-- (only publish_property() does), or verification_status (admins only).

revoke all on public.properties, public.property_photos from anon, authenticated;

grant select on public.properties, public.property_photos to authenticated;
grant insert (advertiser_id, title, description, property_type, city, neighborhood,
              monthly_rent_etb, bedrooms, bathrooms, size_sqm, furnished)
  on public.properties to authenticated;
grant insert (property_id, storage_path, sort_order) on public.property_photos to authenticated;

-- ---------- 5. Publishing -------------------------------------------
-- A property becomes visible only after it has 3 to 10 photos.

create function public.publish_property(p_property_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo_count int;
begin
  perform 1 from public.properties
   where id = p_property_id and advertiser_id = auth.uid() and listing_status = 'draft';
  if not found then
    raise exception 'Property not found, or it is already published.';
  end if;

  select count(*) into v_photo_count from public.property_photos where property_id = p_property_id;
  if v_photo_count < 3 or v_photo_count > 10 then
    raise exception 'A property needs between 3 and 10 photos (it has %).', v_photo_count;
  end if;

  update public.properties
     set listing_status = 'active', updated_at = now()
   where id = p_property_id;
end;
$$;

revoke execute on function public.publish_property(uuid) from public, anon;
grant  execute on function public.publish_property(uuid) to authenticated;

-- ---------- 6. Photo storage -----------------------------------------
-- Public bucket: anyone with the photo link can view it (listings are public).
-- Only advertisers can upload, and only into a folder named after their own user id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-photos', 'property-photos', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Advertisers can upload photos into their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'property-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.has_role('advertiser')
  );

create policy "Advertisers can delete photos in their own folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'property-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
