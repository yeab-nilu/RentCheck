-- RentCheck migration 006: lightweight cross-listing image similarity screening.
-- Run after migrations 001-005.
--
-- Difference hashes are calculated by the browser and are user-supplied metadata.
-- They are only a screening signal: a match can be a false positive and a
-- modified image can evade detection. A flag must be reviewed by an administrator.

alter table public.property_photos
  add column if not exists image_hash text
  check (image_hash is null or image_hash ~ '^[0-9a-fA-F]{16}$');

create index if not exists property_photos_image_hash_idx
  on public.property_photos (image_hash)
  where image_hash is not null;

-- The new upload service supplies a hash with each photo row.
grant insert (property_id, storage_path, sort_order, image_hash)
  on public.property_photos to authenticated;

create or replace function public.hex_hamming_distance(p_left text, p_right text)
returns integer
language sql
immutable
strict
set search_path = ''
as $$
  select sum(
    bit_count(
      (get_byte(decode(p_left, 'hex'), n) # get_byte(decode(p_right, 'hex'), n))::bit(8)
    )
  )::integer
  from generate_series(0, 7) as n;
$$;

revoke execute on function public.hex_hamming_distance(text, text)
  from public, anon, authenticated;

create or replace function public.flag_similar_property_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_other_property_id uuid;
begin
  if new.image_hash is null then
    return new;
  end if;

  select pp.property_id
    into v_other_property_id
    from public.property_photos pp
    join public.properties other_property on other_property.id = pp.property_id
   where pp.image_hash is not null
     and pp.property_id <> new.property_id
     and other_property.listing_status <> 'removed'
     and public.hex_hamming_distance(lower(new.image_hash), lower(pp.image_hash)) <= 5
   order by pp.created_at desc
   limit 1;

  if v_other_property_id is not null then
    update public.properties
       set verification_status = 'flagged', updated_at = now()
     where id in (new.property_id, v_other_property_id);
  end if;

  return new;
end;
$$;

drop trigger if exists property_photo_similarity_screen on public.property_photos;
create trigger property_photo_similarity_screen
  after insert on public.property_photos
  for each row execute function public.flag_similar_property_photo();

-- Admins need access to flagged listing details and their public listing photos.
create policy "Admins can read all properties"
  on public.properties for select to authenticated
  using (public.has_role('admin'));

create policy "Admins can read all property photos"
  on public.property_photos for select to authenticated
  using (public.has_role('admin'));

create function public.review_property_image_flag(
  p_property_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_role('admin') then
    raise exception 'Only administrators can review image flags.';
  end if;

  if p_decision <> 'clear_flag' then
    raise exception 'Decision must be clear_flag.';
  end if;

  -- Clearing an image-similarity alert does not verify the landlord or property.
  update public.properties
     set verification_status = 'unverified',
         updated_at = now()
   where id = p_property_id
     and verification_status = 'flagged';

  if not found then
    raise exception 'Flagged property not found.';
  end if;
end;
$$;

revoke execute on function public.review_property_image_flag(uuid, text)
  from public, anon;
grant execute on function public.review_property_image_flag(uuid, text)
  to authenticated;
