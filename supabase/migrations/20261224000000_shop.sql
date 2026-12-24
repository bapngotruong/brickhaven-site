-- Brickhaven shop: customer accounts, orders and VietQR payments (payOS).
-- Money never touches this database: payOS shows the QR, the bank moves the money, payOS calls payos-webhook.
-- Customers can read only their own orders (RLS). Every write goes through the Edge Functions (service role).

create extension if not exists pg_cron;

-- what can be bought with VietQR; digital prices live here, print prices come from the sheet (catalog function)
create table if not exists public.catalog_items (
  sku        text primary key,
  slug       text not null,
  kind       text not null check (kind in ('digital', 'print')),
  name       text not null,
  price_vnd  integer check (price_vnd is null or price_vnd > 0),   -- digital only; null for print
  files      text[] not null default '{}',                         -- digital: object paths in the private 'digital' bucket
  available_from timestamptz,                                     -- not sold before this (unaired episodes)
  active     boolean not null default true
);

create table if not exists public.settings (
  key   text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values
  ('ship_fee_vnd', '30000'),
  ('free_ship_from_vnd', '300000'),           -- print subtotal from which shipping is free
  ('payment_minutes', '15'),                  -- the QR expires after this
  ('address_keep_days', '90'),                -- name/phone/address deleted this long after an order is completed or cancelled
  ('admin_emails', '[]')                      -- emails allowed on admin.html
on conflict (key) do nothing;

create sequence if not exists public.order_code_seq start 100001;

create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_code      bigint not null unique default nextval('public.order_code_seq'),   -- payOS orderCode; shown as BH-<code>
  user_id         uuid references auth.users (id) on delete set null,
  email           text,
  lang            text not null default 'vi' check (lang in ('en', 'vi')),
  status          text not null default 'pending'
                  check (status in ('pending', 'paid', 'processing', 'shipped', 'completed', 'cancelled', 'expired', 'refunded')),
  has_print       boolean not null default false,
  subtotal        integer not null check (subtotal >= 0),
  shipping        integer not null default 0 check (shipping >= 0),
  total           integer not null check (total > 0),
  ship_name       text,
  ship_phone      text,
  ship_address    text,
  ship_province   text,
  note            text,
  tracking        text,
  payment_link_id text,
  checkout_url    text,
  payos_reference text,
  expires_at      timestamptz,
  paid_at         timestamptz,
  shipped_at      timestamptz,
  closed_at       timestamptz,          -- completed / cancelled / refunded: the address clock starts here
  personal_purged boolean not null default false,
  sheet_row       integer,              -- first row of this order in the sheet tab 'Đơn hàng'
  late_payment    boolean not null default false,   -- paid after the QR had expired (money arrived anyway)
  created_at      timestamptz not null default now()
);
create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);

create table if not exists public.order_items (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders (id) on delete cascade,
  sku        text not null,
  name       text not null,
  kind       text not null check (kind in ('digital', 'print')),
  qty        integer not null check (qty between 1 and 20),
  unit_price integer not null check (unit_price > 0)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- raw webhook calls, for audits ("did payOS really tell us?")
create table if not exists public.payment_events (
  id          bigint generated always as identity primary key,
  order_code  bigint,
  valid       boolean not null,
  payload     jsonb not null,
  received_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ row level security
alter table public.catalog_items  enable row level security;
alter table public.settings       enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.payment_events enable row level security;

drop policy if exists "own orders" on public.orders;
create policy "own orders" on public.orders for select to authenticated using (user_id = auth.uid());
drop policy if exists "own order items" on public.order_items;
create policy "own order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
-- catalog_items, settings, payment_events: no policy = no access from the browser (functions use the service role)

-- ------------------------------------------------------------------ the 'digital' bucket: private, read only through signed URLs
insert into storage.buckets (id, name, public) values ('digital', 'digital', false) on conflict (id) do nothing;

-- ------------------------------------------------------------------ housekeeping
create or replace function public.shop_housekeeping() returns void language plpgsql security definer set search_path = public as $$
declare keep_days int := coalesce((select (value #>> '{}')::int from settings where key = 'address_keep_days'), 90);
begin
  -- unpaid orders whose QR expired (a late payment still turns them into 'paid' in payos-webhook)
  update orders set status = 'expired' where status = 'pending' and expires_at < now() - interval '5 minutes';
  -- personal data is kept only as long as returns can happen
  update orders set ship_name = null, ship_phone = null, ship_address = null, note = null, personal_purged = true
   where not personal_purged and (
         (status in ('completed', 'cancelled', 'refunded') and closed_at < now() - make_interval(days => keep_days))
      or (status = 'expired' and created_at < now() - interval '7 days'));
  delete from payment_events where received_at < now() - interval '400 days';
end $$;
revoke all on function public.shop_housekeeping() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'shop-housekeeping';
select cron.schedule('shop-housekeeping', '*/10 * * * *', 'select public.shop_housekeeping()');
