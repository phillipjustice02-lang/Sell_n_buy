-- Run this in Supabase SQL Editor. Create a private admin user in Authentication first,
-- then insert/update that user's profile role to 'admin' using the SQL below.
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 email text, role text not null default 'buyer' check (role in ('buyer','admin')),
 created_at timestamptz not null default now()
);
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(), name text not null, price numeric(12,2) not null,
 description text default '', stock integer not null default 0, category text not null default 'Other',
 photo_url text, active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(), buyer_id uuid references auth.users(id) on delete set null,
 buyer_name text not null, phone text not null, address text not null, city text not null,
 note text default '', total numeric(12,2) not null, status text not null default 'New Order'
 check(status in ('New Order','Out for Delivery','Delivered')), created_at timestamptz not null default now()
);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null, product_name text not null,
 unit_price numeric(12,2) not null, quantity integer not null check(quantity > 0)
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(), order_id uuid references public.orders(id) on delete cascade,
 buyer_id uuid references auth.users(id) on delete cascade, message text not null,
 read boolean not null default false, created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.notifications enable row level security;

create or replace function public.is_admin() returns boolean language sql stable security definer
set search_path=public as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin') $$;

-- Profile access: signed-in users can read their own profile; admins can read all.
create policy "profile self or admin read" on public.profiles for select using (id=auth.uid() or public.is_admin());
create policy "profile self insert" on public.profiles for insert with check (id=auth.uid() and role='buyer');
create policy "admin profile update" on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- Public shop catalogue; only admins can change products.
create policy "public read active products" on public.products for select using (active=true or public.is_admin());
create policy "admin manage products" on public.products for all using (public.is_admin()) with check (public.is_admin());

-- Guest checkout is intentionally supported. Customers should not be able to read all orders.
-- INSERT policy allows guest order creation; admin can read/update all orders.
create policy "guest and signed in create order" on public.orders for insert with check (true);
create policy "admin read orders" on public.orders for select using (public.is_admin());
create policy "admin update orders" on public.orders for update using (public.is_admin()) with check (public.is_admin());

create policy "order items insert for checkout" on public.order_items for insert with check (true);
create policy "admin read order items" on public.order_items for select using (public.is_admin());
create policy "admin manage order items" on public.order_items for all using (public.is_admin()) with check (public.is_admin());

create policy "buyer notification read" on public.notifications for select using (buyer_id=auth.uid() or public.is_admin());
create policy "admin create notification" on public.notifications for insert with check (public.is_admin());

-- Storage bucket for product photos (public read, admin upload).
insert into storage.buckets(id,name,public) values ('product-photos','product-photos',true)
on conflict(id) do nothing;
create policy "public view product photos" on storage.objects for select using (bucket_id='product-photos');
create policy "admin upload product photos" on storage.objects for insert with check (bucket_id='product-photos' and public.is_admin());
create policy "admin update product photos" on storage.objects for update using (bucket_id='product-photos' and public.is_admin());

-- Enable Realtime on tables used by the app.
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.orders;

-- After creating the first admin through Supabase Authentication, run:
-- update public.profiles set role='admin' where email='YOUR_ADMIN_EMAIL';
-- Create profile row if needed:
-- insert into public.profiles(id,email,role)
-- select id,email,'admin' from auth.users where email='YOUR_ADMIN_EMAIL'
-- on conflict(id) do update set role='admin';
