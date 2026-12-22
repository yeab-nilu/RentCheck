-- Listing conversations between renters and advertisers, with transparent,
-- read-only administrator oversight. Run after migration 011.

create table public.property_conversations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  renter_id uuid not null references public.profiles(id) on delete cascade,
  advertiser_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  renter_last_read_at timestamptz not null default now(),
  advertiser_last_read_at timestamptz not null default now(),
  constraint property_conversations_distinct_participants
    check (renter_id <> advertiser_id),
  constraint property_conversations_one_per_renter_listing
    unique (property_id, renter_id)
);

create index property_conversations_renter_recent_idx
  on public.property_conversations(renter_id, last_message_at desc);
create index property_conversations_advertiser_recent_idx
  on public.property_conversations(advertiser_id, last_message_at desc);

create table public.property_chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.property_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index property_chat_messages_conversation_recent_idx
  on public.property_chat_messages(conversation_id, created_at desc);

create table public.chat_admin_access_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null references public.profiles(id),
  conversation_id uuid references public.property_conversations(id) on delete set null,
  action text not null check (action in ('list', 'view_messages')),
  accessed_at timestamptz not null default now()
);

create index chat_admin_access_log_conversation_idx
  on public.chat_admin_access_log(conversation_id, accessed_at desc);

alter table public.property_conversations enable row level security;
alter table public.property_chat_messages enable row level security;
alter table public.chat_admin_access_log enable row level security;

create policy "Conversation participants can read conversations"
  on public.property_conversations for select to authenticated
  using (
    renter_id = auth.uid()
    or advertiser_id = auth.uid()
  );

create policy "Conversation participants can read messages"
  on public.property_chat_messages for select to authenticated
  using (
    exists (
      select 1
        from public.property_conversations c
       where c.id = property_chat_messages.conversation_id
         and (c.renter_id = auth.uid() or c.advertiser_id = auth.uid())
    )
  );

create policy "Renter and advertiser participants can send messages"
  on public.property_chat_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1
        from public.property_conversations c
       where c.id = property_chat_messages.conversation_id
         and (
           not public.has_role('admin')
           and (
             (c.renter_id = auth.uid() and public.has_role('tenant'))
             or (c.advertiser_id = auth.uid() and public.has_role('advertiser'))
           )
         )
    )
  );

create policy "Admins can read chat access history"
  on public.chat_admin_access_log for select to authenticated
  using (public.has_role('admin'));

revoke all on public.property_conversations, public.property_chat_messages, public.chat_admin_access_log
  from anon, authenticated;
grant select on public.property_conversations, public.property_chat_messages to authenticated;
grant insert (conversation_id, sender_id, body) on public.property_chat_messages to authenticated;
grant select on public.chat_admin_access_log to authenticated;

create function public.start_property_conversation(p_property_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_renter_id uuid := auth.uid();
  v_advertiser_id uuid;
  v_conversation_id uuid;
begin
  if v_renter_id is null or not public.has_role('tenant') or public.has_role('admin') then
    raise exception 'Only signed-in renters can message an advertiser.';
  end if;

  select advertiser_id
    into v_advertiser_id
    from public.properties
   where id = p_property_id
     and public.is_publicly_verified_property(id);

  if v_advertiser_id is null then
    raise exception 'This listing is not available for messaging.';
  end if;
  if v_advertiser_id = v_renter_id then
    raise exception 'You cannot start a conversation with yourself.';
  end if;

  insert into public.property_conversations (property_id, renter_id, advertiser_id)
  values (p_property_id, v_renter_id, v_advertiser_id)
  on conflict (property_id, renter_id) do update
    set updated_at = now()
  returning id into v_conversation_id;

  return v_conversation_id;
end;
$$;

revoke execute on function public.start_property_conversation(uuid) from public, anon;
grant execute on function public.start_property_conversation(uuid) to authenticated;

create function public.mark_property_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.has_role('admin') then
    raise exception 'Administrator access is read-only.';
  end if;

  update public.property_conversations
     set renter_last_read_at = case when renter_id = auth.uid() then now() else renter_last_read_at end,
         advertiser_last_read_at = case when advertiser_id = auth.uid() then now() else advertiser_last_read_at end
   where id = p_conversation_id
     and (renter_id = auth.uid() or advertiser_id = auth.uid());

  if not found then
    raise exception 'Conversation not found or access denied.';
  end if;
end;
$$;

revoke execute on function public.mark_property_conversation_read(uuid) from public, anon;
grant execute on function public.mark_property_conversation_read(uuid) to authenticated;

create function public.get_property_chat_inbox()
returns table (
  conversation_id uuid,
  property_id uuid,
  property_title text,
  city text,
  neighborhood text,
  participant_role text,
  other_party_name text,
  last_message text,
  last_message_at timestamptz,
  unread_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         c.property_id,
         p.title,
         p.city,
         p.neighborhood,
         case when c.renter_id = auth.uid() then 'renter' else 'advertiser' end::text,
         case when c.renter_id = auth.uid()
           then coalesce(ap.business_name, advertiser.full_name, 'Advertiser')
           else coalesce(renter.full_name, 'Renter')
         end::text,
         latest.body,
         c.last_message_at,
         (select count(*)::integer
            from public.property_chat_messages unread
           where unread.conversation_id = c.id
             and unread.sender_id <> auth.uid()
             and unread.created_at > case
               when c.renter_id = auth.uid() then c.renter_last_read_at
               else c.advertiser_last_read_at
             end)
    from public.property_conversations c
    join public.properties p on p.id = c.property_id
    join public.profiles renter on renter.id = c.renter_id
    join public.profiles advertiser on advertiser.id = c.advertiser_id
    left join public.advertiser_profiles ap on ap.user_id = c.advertiser_id
    left join lateral (
      select message.body
        from public.property_chat_messages message
       where message.conversation_id = c.id
       order by message.created_at desc, message.id desc
       limit 1
    ) latest on true
   where auth.uid() is not null
     and (c.renter_id = auth.uid() or c.advertiser_id = auth.uid())
   order by c.last_message_at desc
   limit 100;
$$;

revoke execute on function public.get_property_chat_inbox() from public, anon;
grant execute on function public.get_property_chat_inbox() to authenticated;

create function public.get_admin_property_chat_inbox()
returns table (
  conversation_id uuid,
  property_id uuid,
  property_title text,
  city text,
  neighborhood text,
  renter_name text,
  advertiser_name text,
  last_message text,
  last_message_at timestamptz,
  message_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_role('admin') then
    raise exception 'Only administrators can monitor conversations.';
  end if;

  insert into public.chat_admin_access_log (admin_id, action)
  values (auth.uid(), 'list');

  return query
  select c.id,
         c.property_id,
         p.title,
         p.city,
         p.neighborhood,
         coalesce(renter.full_name, 'Renter'),
         coalesce(advertiser.full_name, 'Advertiser'),
         latest.body,
         c.last_message_at,
         (select count(*)::integer
            from public.property_chat_messages message
           where message.conversation_id = c.id)
    from public.property_conversations c
    join public.properties p on p.id = c.property_id
    join public.profiles renter on renter.id = c.renter_id
    join public.profiles advertiser on advertiser.id = c.advertiser_id
    left join lateral (
      select message.body
        from public.property_chat_messages message
       where message.conversation_id = c.id
       order by message.created_at desc, message.id desc
       limit 1
    ) latest on true
   order by c.last_message_at desc
   limit 100;
end;
$$;

revoke execute on function public.get_admin_property_chat_inbox() from public, anon;
grant execute on function public.get_admin_property_chat_inbox() to authenticated;

create function public.get_admin_property_chat_messages(p_conversation_id uuid)
returns table (id uuid, sender_id uuid, sender_name text, body text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_role('admin') then
    raise exception 'Only administrators can monitor conversations.';
  end if;
  if not exists (
    select 1 from public.property_conversations
     where property_conversations.id = p_conversation_id
  ) then
    raise exception 'Conversation not found.';
  end if;

  insert into public.chat_admin_access_log (admin_id, conversation_id, action)
  values (auth.uid(), p_conversation_id, 'view_messages');

  return query
  select message.id,
         message.sender_id,
         coalesce(profile.full_name, 'RentCheck user'),
         message.body,
         message.created_at
    from public.property_chat_messages message
    join public.profiles profile on profile.id = message.sender_id
   where message.conversation_id = p_conversation_id
   order by message.created_at, message.id;
end;
$$;

revoke execute on function public.get_admin_property_chat_messages(uuid) from public, anon;
grant execute on function public.get_admin_property_chat_messages(uuid) to authenticated;

create function public.update_property_chat_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.property_conversations
     set last_message_at = new.created_at,
         updated_at = new.created_at
   where id = new.conversation_id;
  return new;
end;
$$;

create trigger property_chat_message_activity
  after insert on public.property_chat_messages
  for each row execute function public.update_property_chat_activity();

do $$
begin
  alter publication supabase_realtime add table public.property_chat_messages;
exception
  when duplicate_object then null;
  when undefined_object then
    raise notice 'Supabase realtime publication not found; add property_chat_messages to supabase_realtime manually.';
end;
$$;
