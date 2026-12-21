-- =====================================================================
-- RentCheck migration 001
-- Creates: profiles, user_roles, advertiser_profiles
-- Adds:    automatic profile creation at sign-up,
--          Row Level Security (who may see / change what),
--          complete_onboarding() so a new user can choose a role safely.
-- Run in Supabase: SQL Editor -> paste -> Run.
-- =====================================================================

-- ---------- 1. Tables ------------------------------------------------

-- One row per person. The id is the same as their Supabase login id.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  phone       text not null,
  full_name   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- A person can have several roles (e.g. tenant and advertiser).
-- Admin rows are added by hand by the platform owner, never by users.
create table public.user_roles (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in ('tenant', 'advertiser', 'admin')),
  created_at  timestamptz not null default now(),
  primary key (user_id, role)
);

-- Extra details for people who advertise properties.
create table public.advertiser_profiles (
  user_id              uuid primary key references public.profiles (id) on delete cascade,
  advertiser_type      text not null check (advertiser_type in ('owner', 'agent')),
  business_name        text,
  verification_status  text not null default 'not_submitted'
                       check (verification_status in ('not_submitted', 'pending', 'verified', 'rejected')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ---------- 2. Create a profile automatically at sign-up -------------

-- Supabase stores phone numbers without "+", so we add it back.
-- The phone comes from the verified login record, so users cannot fake it.
create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone)
  values (new.id, '+' || coalesce(new.phone, ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- ---------- 3. Row Level Security ------------------------------------
-- RLS = the database itself decides which rows each user may touch.

alter table public.profiles            enable row level security;
alter table public.user_roles          enable row level security;
alter table public.advertiser_profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy "Users can edit their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Users can read their own roles"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create policy "Advertisers can read their own advertiser profile"
  on public.advertiser_profiles for select to authenticated
  using (user_id = auth.uid());

create policy "Advertisers can edit their own advertiser profile"
  on public.advertiser_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- 4. Column permissions ------------------------------------
-- Supabase gives every table broad permissions by default, so we take
-- them away and give back only what is needed.
-- Result: a user can change their name and business details,
-- but NEVER their phone, their roles, or their verification status.

revoke all on public.profiles, public.user_roles, public.advertiser_profiles
  from anon, authenticated;

grant select on public.profiles, public.user_roles, public.advertiser_profiles to authenticated;
grant update (full_name)                      on public.profiles            to authenticated;
grant update (advertiser_type, business_name) on public.advertiser_profiles to authenticated;

-- ---------- 5. Onboarding function -----------------------------------
-- The only way a user gets a role. It saves the name, adds the chosen
-- roles and the advertiser details in one step (all or nothing).
-- It cannot give the admin role.

create function public.complete_onboarding(
  p_full_name        text,
  p_wants_tenant     boolean,
  p_wants_advertiser boolean,
  p_advertiser_type  text default null,
  p_business_name    text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  update public.profiles
     set full_name = v_name, updated_at = now()
   where id = v_user_id;

  if coalesce(p_wants_tenant, false) then
    insert into public.user_roles (user_id, role) values (v_user_id, 'tenant')
    on conflict do nothing;
  end if;

  if coalesce(p_wants_advertiser, false) then
    insert into public.user_roles (user_id, role) values (v_user_id, 'advertiser')
    on conflict do nothing;

    -- on conflict keeps the existing verification_status untouched
    insert into public.advertiser_profiles (user_id, advertiser_type, business_name)
    values (v_user_id, p_advertiser_type, nullif(btrim(coalesce(p_business_name, '')), ''))
    on conflict (user_id) do update
      set advertiser_type = excluded.advertiser_type,
          business_name   = excluded.business_name,
          updated_at      = now();
  end if;
end;
$$;

revoke execute on function public.complete_onboarding(text, boolean, boolean, text, text) from public, anon;
grant  execute on function public.complete_onboarding(text, boolean, boolean, text, text) to authenticated;
