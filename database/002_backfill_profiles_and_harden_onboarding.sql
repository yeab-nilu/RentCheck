-- =====================================================================
-- RentCheck migration 002
-- Fixes accounts that were created BEFORE migration 001 was run
-- (they have a login but no profile row), and makes complete_onboarding()
-- create the profile itself if it is ever missing.
-- Safe to run more than once. Run after 001.
-- =====================================================================

-- 1. Give every existing login a profile
insert into public.profiles (id, phone)
select id, '+' || coalesce(phone, '')
from auth.users
on conflict (id) do nothing;

-- 2. Same function as before, but it creates the profile if missing
create or replace function public.complete_onboarding(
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
$$;
