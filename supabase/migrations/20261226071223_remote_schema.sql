SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.admin_review_property_report (
  p_report_id   uuid,
  p_status      text,
  p_admin_notes text DEFAULT NULL::text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
end; $function$;

CREATE OR REPLACE FUNCTION public.complete_onboarding (
  p_full_name        text,
  p_wants_tenant     boolean,
  p_wants_advertiser boolean,
  p_advertiser_type  text    DEFAULT NULL::text,
  p_business_name    text    DEFAULT NULL::text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_user_id uuid := auth.uid();
  v_name    text := btrim(coalesce(p_full_name, ''));
begin
  if v_user_id is null then
    raise exception 'You must be logged in.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Name must be between 2 and 80 characters.';
  end if;
  if not (coalesce(p_wants_tenant, false) or coalesce(p_wants_advertiser, false)) then
    raise exception 'Choose at least one role.';
  end if;
  if coalesce(p_wants_advertiser, false)
     and coalesce(p_advertiser_type, '') not in ('owner', 'agent') then
    raise exception 'Advertiser type must be owner or agent.';
  end if;

  insert into public.profiles (id, phone, full_name)
  select u.id, '+' || coalesce(u.phone, ''), v_name
  from auth.users u
  where u.id = v_user_id
  on conflict (id) do update
    set full_name = excluded.full_name, updated_at = now();

  if coalesce(p_wants_tenant, false) then
    insert into public.user_roles (user_id, role) values (v_user_id, 'tenant')
    on conflict do nothing;
  end if;

  if coalesce(p_wants_advertiser, false) then
    insert into public.user_roles (user_id, role) values (v_user_id, 'advertiser')
    on conflict do nothing;

    insert into public.advertiser_profiles (user_id, advertiser_type, business_name)
    values (v_user_id, p_advertiser_type, nullif(btrim(coalesce(p_business_name, '')), ''))
    on conflict (user_id) do update
      set advertiser_type = excluded.advertiser_type,
          business_name   = excluded.business_name,
          updated_at      = now();
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.count_photos_of_property (
  p_property_id uuid
)
  RETURNS integer
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select count(*)::int from public.property_photos where property_id = p_property_id;
$function$;

CREATE OR REPLACE FUNCTION public.create_profile_for_new_user()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  insert into public.profiles (id, phone)
  values (new.id, '+' || coalesce(new.phone, ''));
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.flag_similar_property_photo()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.has_role (
  p_role text
)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = p_role
  );
$function$;

CREATE OR REPLACE FUNCTION public.hex_hamming_distance (
  p_left  text,
  p_right text
)
  RETURNS integer
  LANGUAGE sql
  IMMUTABLE
  STRICT
  SET search_path TO ''
  AS $function$
  select sum(
    bit_count(
      (get_byte(decode(p_left, 'hex'), n) # get_byte(decode(p_right, 'hex'), n))::bit(8)
    )
  )::integer
  from generate_series(0, 7) as n;
$function$;

CREATE OR REPLACE FUNCTION public.price_insight (
  p_property_id uuid
)
  RETURNS TABLE (
    scope         text,
    similar_count integer,
    median_rent   numeric,
    min_rent      numeric,
    max_rent      numeric
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.publish_property (
  p_property_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.review_advertiser_verification (
  p_request_id   uuid,
  p_decision     text,
  p_review_notes text DEFAULT NULL::text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_user_id uuid;
begin
  if auth.uid() is null or not public.has_role('admin') then
    raise exception 'Only administrators can review verification requests.';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  select user_id into v_user_id
    from public.advertiser_verification_requests
   where id = p_request_id and status = 'pending'
   for update;

  if v_user_id is null then
    raise exception 'Pending verification request not found.';
  end if;

  update public.advertiser_verification_requests
     set status = p_decision,
         review_notes = nullif(btrim(coalesce(p_review_notes, '')), ''),
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         updated_at = now()
   where id = p_request_id;

  update public.advertiser_profiles
     set verification_status = case when p_decision = 'approved' then 'verified' else 'rejected' end,
         updated_at = now()
   where user_id = v_user_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.review_property_image_flag (
  p_property_id uuid,
  p_decision    text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.submit_advertiser_verification (
  p_request_id                  uuid,
  p_legal_name                  text,
  p_document_type               text,
  p_identity_document_path      text,
  p_authorization_document_path text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_user_id uuid := auth.uid();
  v_legal_name text := btrim(coalesce(p_legal_name, ''));
begin
  if v_user_id is null then
    raise exception 'You must be logged in.';
  end if;

  if not public.has_role('advertiser') then
    raise exception 'Only advertisers can submit verification.';
  end if;

  if char_length(v_legal_name) < 3 or char_length(v_legal_name) > 120 then
    raise exception 'Enter a valid legal name.';
  end if;

  if p_document_type not in ('national_id', 'passport', 'driving_license') then
    raise exception 'Choose a valid identity document type.';
  end if;

  if p_identity_document_path not like v_user_id::text || '/' || p_request_id::text || '/identity-%'
     or p_authorization_document_path not like v_user_id::text || '/' || p_request_id::text || '/authorization-%' then
    raise exception 'Invalid document storage path.';
  end if;

  if not exists (
    select 1 from storage.objects
    where bucket_id = 'verification-documents'
      and name = p_identity_document_path
  ) or not exists (
    select 1 from storage.objects
    where bucket_id = 'verification-documents'
      and name = p_authorization_document_path
  ) then
    raise exception 'Both verification documents must be uploaded first.';
  end if;

  insert into public.advertiser_verification_requests (
    id, user_id, legal_name, document_type,
    identity_document_path, authorization_document_path
  )
  values (
    p_request_id, v_user_id, v_legal_name, p_document_type,
    p_identity_document_path, p_authorization_document_path
  );

  update public.advertiser_profiles
     set verification_status = 'pending', updated_at = now()
   where user_id = v_user_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.submit_property_report (
  p_property_id uuid,
  p_category    text,
  p_description text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
end; $function$;

