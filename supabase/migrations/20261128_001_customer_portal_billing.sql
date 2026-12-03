-- Portal pelanggan & langganan (RUtusdev). Aman dijalankan ulang (IF NOT EXISTS / ON CONFLICT).
-- Jalankan di Supabase → SQL Editor SETELAH supabase/schema.sql. Jangan menimpa schema.sql.
-- Semua nominal = rupiah bulat (bigint). Akses data HANYA lewat Worker (service-role) setelah JWT diverifikasi:
-- RLS aktif tanpa policy = anon/authenticated ditolak (deny-by-default), sama seperti tabel lain di proyek ini.
begin;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null,
  whatsapp text,
  status text not null default 'pending_verification' check (status in ('pending_verification','active','suspended','closed')),
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  category text not null,
  description text,
  price_monthly bigint not null check (price_monthly >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  -- limits: kunci = metric_key (visits, accounts, active_users, requests, storage_bytes, database_bytes, egress_bytes) → batas bulanan.
  -- Kunci khusus: quote_only (true = harga final ditetapkan admin saat persetujuan), from (true = harga "mulai dari").
  limits jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  plan_id uuid not null references public.plans(id),
  status text not null default 'pending_review' check (status in ('pending_review','awaiting_payment','paid','approved','rejected','cancelled')),
  amount bigint not null check (amount >= 0),          -- snapshot harga saat dipesan (harga dari server, bukan browser)
  requested_at timestamptz not null default now(),
  notes text,
  admin_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  plan_id uuid not null references public.plans(id),
  order_id uuid references public.orders(id),
  status text not null default 'pending' check (status in ('pending','trialing','active','past_due','suspended','cancelled','expired')),
  amount_monthly bigint not null default 0 check (amount_monthly >= 0),  -- snapshot nilai bulanan (dasar MRR; tidak berubah bila harga paket diubah)
  period_start timestamptz,
  period_end timestamptz,
  next_billing_at timestamptz,
  cancel_at_period_end boolean not null default false,
  suspended_reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  subscription_id uuid references public.subscriptions(id),
  invoice_no text unique not null,
  period_start date,
  period_end date,
  amount bigint not null check (amount >= 0),
  paid_amount bigint not null default 0 check (paid_amount >= 0),
  status text not null default 'draft' check (status in ('draft','issued','partially_paid','paid','overdue','void')),
  due_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- Pembayaran manual (transfer) yang diverifikasi admin; provider lain menyusul saat gateway terpasang.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.billing_invoices(id),
  provider text not null default 'manual',
  external_reference text,
  amount bigint not null check (amount > 0),
  status text not null default 'confirmed' check (status in ('confirmed','void')),
  paid_at timestamptz not null default now(),
  recorded_by uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists payments_ref_uniq on public.payments(provider, external_reference) where external_reference is not null;

create table if not exists public.usage_monthly (
  customer_id uuid not null references public.customers(id),
  period_month date not null,
  metric_key text not null,
  quantity numeric(20,4) not null default 0,
  unit text not null,
  source text not null,
  updated_at timestamptz not null default now(),
  primary key (customer_id, period_month, metric_key)
);

-- Event mentah (opsional, retensi 30–90 hari). Hindari satu baris per hit aset statis/CDN.
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers(id),
  metric_key text not null,
  quantity numeric(20,4) not null default 1,
  event_at timestamptz not null default now(),
  source text not null,
  idempotency_key text unique
);

create index if not exists orders_customer_created_idx on public.orders(customer_id, created_at desc);
create index if not exists orders_status_idx on public.orders(status, created_at desc);
create index if not exists subscriptions_customer_status_idx on public.subscriptions(customer_id, status);
create index if not exists subscriptions_next_billing_idx on public.subscriptions(next_billing_at) where status = 'active';
create index if not exists invoices_customer_due_idx on public.billing_invoices(customer_id, due_at desc);
create index if not exists invoices_status_due_idx on public.billing_invoices(status, due_at);
create index if not exists payments_invoice_idx on public.payments(invoice_id);
create index if not exists usage_monthly_period_idx on public.usage_monthly(period_month desc, customer_id);
create index if not exists usage_events_customer_idx on public.usage_events(customer_id, event_at desc);

alter table public.customers enable row level security;
alter table public.plans enable row level security;
alter table public.orders enable row level security;
alter table public.subscriptions enable row level security;
alter table public.billing_invoices enable row level security;
alter table public.payments enable row level security;
alter table public.usage_monthly enable row level security;
alter table public.usage_events enable row level security;
-- Sengaja TIDAK ada policy: akses browser langsung ditolak. Worker memakai service-role (melewati RLS) dan WAJIB memfilter
-- customer_id dari JWT yang sudah diverifikasi (lihat worker/customer.ts).
revoke all on public.customers, public.plans, public.orders, public.subscriptions, public.billing_invoices,
  public.payments, public.usage_monthly, public.usage_events from anon, authenticated;

-- KPI dasbor admin: dihitung di database (satu baris), bukan di browser.
create or replace view public.billing_kpi with (security_invoker = true) as
select
  (select count(*) from public.customers)                                                                   as customers_total,
  (select count(*) from public.customers where status = 'active')                                          as customers_active,
  (select count(*) from public.subscriptions where status = 'active')                                       as subs_active,
  (select coalesce(sum(amount_monthly), 0) from public.subscriptions where status = 'active')               as mrr,
  (select count(*) from public.subscriptions where status = 'active' and next_billing_at >= now() and next_billing_at < now() + interval '7 days')  as renewals_7d,
  (select count(*) from public.subscriptions where status = 'active' and next_billing_at >= now() and next_billing_at < now() + interval '30 days') as renewals_30d,
  (select coalesce(sum(amount - paid_amount), 0) from public.billing_invoices where status in ('issued','partially_paid','overdue')) as unpaid_amount,
  (select count(*) from public.billing_invoices where status in ('issued','partially_paid','overdue') and due_at < now()) as overdue_count,
  (select coalesce(sum(amount - paid_amount), 0) from public.billing_invoices where status in ('issued','partially_paid','overdue') and due_at < now()) as overdue_amount,
  (select count(*) from public.orders where status = 'pending_review')                                      as orders_pending;
revoke all on public.billing_kpi from anon, authenticated;

-- Katalog awal. HARGA MENGIKUTI KATALOG SITUS (shared/katalog.ts, bagian 05 Cloud hosting & server), bukan angka usulan lain.
-- Kuota (limits) hanyalah target penjualan yang bisa diubah admin di tab Paket; bukan batas teknis resmi Cloudflare/Supabase.
insert into public.plans (code, name, category, description, price_monthly, sort_order, limits) values
  ('CLOUD-BASIC',     'Cloud Basic',     'cloud', 'Website statis/ringan memakai infrastruktur gratis sesuai kuota dan ketentuan provider (SSL, CDN). Domain, perubahan konten, dan fitur dinamis tidak termasuk.', 0,      1, '{}'::jsonb),
  ('CLOUD-BUSINESS',  'Cloud Business',  'cloud', 'Aplikasi dinamis ringan; API/database bersama; pemakaian wajar.',                                                                                           125000, 2, '{"visits":30000,"accounts":500}'::jsonb),
  ('CLOUD-ADVANCED',  'Cloud Advanced',  'cloud', 'Database lebih aktif; kebutuhan backup dan monitoring lebih intensif.',                                                                                     200000, 3, '{"visits":100000,"accounts":2000}'::jsonb),
  ('CLOUD-DEDICATED', 'Cloud Dedicated', 'cloud', 'Isolasi infrastruktur/database; kapasitas disesuaikan. Harga final ditetapkan setelah analisis kebutuhan.',                                         350000, 4, '{"from":true,"quote_only":true}'::jsonb),
  ('CUSTOM-SERVER',   'Custom Server',   'cloud', 'VPS/server khusus; resource dan konfigurasi sesuai kebutuhan. Penawaran khusus.',                                                                           0,      5, '{"quote_only":true}'::jsonb)
on conflict (code) do nothing;

commit;
