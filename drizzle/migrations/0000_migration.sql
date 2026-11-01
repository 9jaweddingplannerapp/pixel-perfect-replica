
create type public.app_role as enum ('client','vendor','system_admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  city text,
  state text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "own profile update" on public.profiles for update to authenticated using (auth.uid() = id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "own roles read" on public.user_roles for select to authenticated using (auth.uid() = user_id);

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create table public.vendor_categories (
  id serial primary key,
  name text not null unique,
  sort int not null default 0,
  active boolean not null default true
);
grant select on public.vendor_categories to anon, authenticated;
grant all on public.vendor_categories to service_role;
alter table public.vendor_categories enable row level security;
create policy "categories public" on public.vendor_categories for select to anon, authenticated using (active);
create policy "admin manage categories" on public.vendor_categories for all to authenticated using (public.has_role(auth.uid(),'system_admin')) with check (public.has_role(auth.uid(),'system_admin'));
insert into public.vendor_categories (name, sort) values
('Event Planner',1),('Caterer',2),('Cook',3),('Makeup Artist',4),('Hair Stylist',5),('Photographer',6),('Videographer',7),('Decorator',8),('MC',9),('DJ',10),('Live Band',11),('Bridal Wear',12),('Groom Wear',13),('Fashion Designer',14),('Aso Ebi',15),('Cake Designer',16),('Invitations and Stationery',17),('Venue',18),('Rentals',19),('Transportation',20),('Security',21),('Ushers',22),('Florist',23),('Souvenirs',24),('Traditional Wedding Specialist',25),('Other',26);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  business_name text not null,
  categories text[] not null default '{}',
  city text, state text,
  service_areas text,
  description text,
  social_links text[] not null default '{}',
  price_range text,
  phone text,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  decline_reason text,
  created_at timestamptz not null default now()
);
grant select on public.vendors to anon;
grant select, update on public.vendors to authenticated;
grant all on public.vendors to service_role;
alter table public.vendors enable row level security;
create policy "approved vendors public" on public.vendors for select to anon, authenticated using (status = 'approved');
create policy "vendor reads own" on public.vendors for select to authenticated using (auth.uid() = user_id);
create policy "admin reads vendors" on public.vendors for select to authenticated using (public.has_role(auth.uid(),'system_admin'));
create policy "vendor updates own" on public.vendors for update to authenticated using (auth.uid() = user_id);
create policy "admin updates vendors" on public.vendors for update to authenticated using (public.has_role(auth.uid(),'system_admin'));

create or replace function public.vendors_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if array_length(new.categories,1) > 3 then raise exception 'A vendor may have at most 3 categories'; end if;
  if tg_op = 'UPDATE' and (new.status is distinct from old.status or new.decline_reason is distinct from old.decline_reason)
     and auth.uid() is not null and not public.has_role(auth.uid(),'system_admin') then
    raise exception 'Only administrators can change vendor approval status';
  end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then raise exception 'Cannot change owner'; end if;
  return new;
end $$;
create trigger vendors_guard before insert or update on public.vendors for each row execute function public.vendors_guard();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare r text := coalesce(new.raw_user_meta_data->>'role','client');
begin
  insert into public.profiles (id, full_name, phone, city, state)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
          new.raw_user_meta_data->>'phone', new.raw_user_meta_data->>'city', new.raw_user_meta_data->>'state');
  if r = 'vendor' then
    insert into public.user_roles (user_id, role) values (new.id, 'vendor');
    insert into public.vendors (user_id, business_name, categories, city, state, service_areas, description, social_links, phone)
    values (new.id, coalesce(new.raw_user_meta_data->>'business_name','My Business'),
      coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'categories')), '{}'),
      new.raw_user_meta_data->>'city', new.raw_user_meta_data->>'state',
      new.raw_user_meta_data->>'service_areas', new.raw_user_meta_data->>'description',
      coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'social_links')), '{}'),
      new.raw_user_meta_data->>'phone');
  else
    insert into public.user_roles (user_id, role) values (new.id, 'client');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.wedding_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  couple_names text not null,
  hashtag text,
  wedding_type text not null default 'Both' check (wedding_type in ('Traditional','White','Both')),
  wedding_date date,
  city text, state text, venue text,
  guest_count int,
  total_budget numeric not null default 0,
  currency text not null default 'NGN',
  amount_paid numeric not null default 0,
  cultural_requirements text, priorities text, notes text,
  status text not null default 'Planning',
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.wedding_plans to authenticated;
grant all on public.wedding_plans to service_role;
alter table public.wedding_plans enable row level security;
create policy "own plans" on public.wedding_plans for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.owns_plan(_plan uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.wedding_plans where id = _plan and user_id = auth.uid())
$$;

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  category text not null, description text,
  estimated numeric not null default 0, actual numeric not null default 0, paid numeric not null default 0,
  expense_date date, notes text,
  created_at timestamptz not null default now()
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  name text not null, description text, due_date date,
  priority text not null default 'Medium', done boolean not null default false, notes text,
  created_at timestamptz not null default now()
);
create table public.guests (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  name text not null, contact text, group_name text,
  invitation_status text not null default 'Not sent', rsvp_status text not null default 'Pending',
  party_size int not null default 1, notes text,
  created_at timestamptz not null default now()
);
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  name text not null, role text, contact text, responsibilities text, notes text,
  created_at timestamptz not null default now()
);
create table public.saved_vendors (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (plan_id, vendor_id)
);
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['budget_items','tasks','guests','team_members','saved_vendors','ai_conversations','ai_messages'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "plan owner" on public.%I for all to authenticated using (public.owns_plan(plan_id)) with check (public.owns_plan(plan_id))', t);
  end loop;
end $$;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wedding_plans(id) on delete cascade,
  client_id uuid not null,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  couple_names text, wedding_date date,
  service text not null,
  requested_at timestamptz,
  location text,
  service_method text not null check (service_method in ('HOME SERVICE','WALK-IN','VENDOR LOCATION','EVENT/VENUE SERVICE')),
  details text, guest_count int, notes text,
  status text not null default 'PENDING_VENDOR_CONFIRMATION' check (status in ('PENDING_VENDOR_CONFIRMATION','CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED','DECLINED','RESCHEDULE_REQUESTED')),
  vendor_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
grant select, insert, update on public.bookings to authenticated;
grant all on public.bookings to service_role;
alter table public.bookings enable row level security;
create or replace function public.is_vendor_owner(_vendor uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vendors where id = _vendor and user_id = auth.uid())
$$;
create policy "client insert booking" on public.bookings for insert to authenticated
  with check (client_id = auth.uid() and public.owns_plan(plan_id) and status = 'PENDING_VENDOR_CONFIRMATION'
    and exists (select 1 from public.vendors v where v.id = vendor_id and v.status = 'approved'));
create policy "participants read booking" on public.bookings for select to authenticated using (client_id = auth.uid() or public.is_vendor_owner(vendor_id));
create policy "participants update booking" on public.bookings for update to authenticated using (client_id = auth.uid() or public.is_vendor_owner(vendor_id));

create or replace function public.bookings_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare is_vendor boolean := public.is_vendor_owner(old.vendor_id);
begin
  if new.client_id <> old.client_id or new.vendor_id <> old.vendor_id or new.plan_id <> old.plan_id then
    raise exception 'Cannot reassign booking'; end if;
  if new.status is distinct from old.status then
    if is_vendor then
      if not (
        (old.status = 'PENDING_VENDOR_CONFIRMATION' and new.status in ('CONFIRMED','DECLINED','RESCHEDULE_REQUESTED')) or
        (old.status = 'CONFIRMED' and new.status in ('IN_PROGRESS','RESCHEDULE_REQUESTED','CANCELLED')) or
        (old.status = 'IN_PROGRESS' and new.status = 'COMPLETED')
      ) then raise exception 'Invalid status change'; end if;
    elsif old.client_id = auth.uid() then
      if not (
        (new.status = 'CANCELLED' and old.status in ('PENDING_VENDOR_CONFIRMATION','CONFIRMED','RESCHEDULE_REQUESTED')) or
        (old.status = 'RESCHEDULE_REQUESTED' and new.status = 'PENDING_VENDOR_CONFIRMATION')
      ) then raise exception 'Invalid status change'; end if;
    else raise exception 'Not allowed'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger bookings_guard before update on public.bookings for each row execute function public.bookings_guard();

create unique index bookings_no_dup on public.bookings (plan_id, vendor_id, service) where status = 'PENDING_VENDOR_CONFIRMATION';
