-- RentCheck migration 005: private advertiser identity and authorization review.
-- Run after migrations 001-004.

create table public.advertiser_verification_requests (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  legal_name text not null check (char_length(btrim(legal_name)) between 3 and 120),
  document_type text not null check (document_type in ('national_id', 'passport', 'driving_license')),
  identity_document_path text not null,
  authorization_document_path text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  review_notes text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index advertiser_verification_user_idx
  on public.advertiser_verification_requests(user_id, created_at desc);

create unique index one_pending_verification_per_advertiser
  on public.advertiser_verification_requests(user_id)
  where status = 'pending';

alter table public.advertiser_verification_requests enable row level security;

create policy "Advertisers can read their own verification requests"
  on public.advertiser_verification_requests for select to authenticated
  using (user_id = auth.uid());

create policy "Admins can read all verification requests"
  on public.advertiser_verification_requests for select to authenticated
  using (public.has_role('admin'));

revoke all on public.advertiser_verification_requests from anon, authenticated;
grant select on public.advertiser_verification_requests to authenticated;

-- Admins can inspect advertiser profile details when reviewing a request.
create policy "Admins can read advertiser profiles"
  on public.advertiser_profiles for select to authenticated
  using (public.has_role('admin'));

-- The bucket is private: documents are never exposed through public URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification-documents',
  'verification-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- Each advertiser can upload only into their own folder.
create policy "Advertisers upload their own verification documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.has_role('advertiser')
  );

-- Owners and admins can read private documents. Admins use signed URLs in the review screen.
create policy "Owners and admins can read verification documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'verification-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.has_role('admin')
    )
  );

create policy "Owners can delete their own verification documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'verification-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Users cannot directly insert or edit review rows. Submission goes through this function.
create function public.submit_advertiser_verification(
  p_request_id uuid,
  p_legal_name text,
  p_document_type text,
  p_identity_document_path text,
  p_authorization_document_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.submit_advertiser_verification(uuid, text, text, text, text)
  from public, anon;
grant execute on function public.submit_advertiser_verification(uuid, text, text, text, text)
  to authenticated;

-- Only an admin can approve or reject. The browser cannot update review status directly.
create function public.review_advertiser_verification(
  p_request_id uuid,
  p_decision text,
  p_review_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke execute on function public.review_advertiser_verification(uuid, text, text)
  from public, anon;
grant execute on function public.review_advertiser_verification(uuid, text, text)
  to authenticated;
