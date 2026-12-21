-- RentCheck migration 007: allow verified admins to read platform-wide
-- profile and role counts for the administrator dashboard.
-- Run after migrations 001-006.

create policy "Admins can read all profiles for platform administration"
  on public.profiles for select to authenticated
  using (public.has_role('admin'));

create policy "Admins can read all user roles for platform administration"
  on public.user_roles for select to authenticated
  using (public.has_role('admin'));
