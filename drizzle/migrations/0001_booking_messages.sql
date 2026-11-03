create or replace function public.is_booking_participant(_booking uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings b where b.id = _booking and (b.client_id = auth.uid() or public.is_vendor_owner(b.vendor_id)))
$$;

create table public.booking_messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sender_id uuid not null default auth.uid(),
  body text not null default '' check (char_length(body) <= 4000),
  image_path text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or image_path is not null)
);
create index booking_messages_booking on public.booking_messages (booking_id, created_at);
grant select, insert, update on public.booking_messages to authenticated;
grant all on public.booking_messages to service_role;
alter table public.booking_messages enable row level security;
create policy "participants read messages" on public.booking_messages for select to authenticated using (public.is_booking_participant(booking_id));
create policy "participants send messages" on public.booking_messages for insert to authenticated with check (sender_id = auth.uid() and public.is_booking_participant(booking_id));
create policy "recipient marks read" on public.booking_messages for update to authenticated using (sender_id <> auth.uid() and public.is_booking_participant(booking_id));
alter publication supabase_realtime add table public.booking_messages;

create policy "participants read message images" on storage.objects for select to authenticated
  using (bucket_id = 'message-images' and public.is_booking_participant(((storage.foldername(name))[1])::uuid));
create policy "participants upload message images" on storage.objects for insert to authenticated
  with check (bucket_id = 'message-images' and public.is_booking_participant(((storage.foldername(name))[1])::uuid));