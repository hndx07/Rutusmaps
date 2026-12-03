-- Bukti pembayaran transfer yang diunggah pelanggan lewat portal. Aman dijalankan ulang.
-- Jalankan di Supabase → SQL Editor SETELAH migration 20261128_001, 20261129_001, dan 20261130_001.
-- Berkas disimpan privat di R2 (awalan proofs/); hanya bisa dibuka admin lewat Worker.
begin;
create table if not exists public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.billing_invoices(id),
  customer_id uuid not null references public.customers(id),
  object_key text not null,
  mime text not null,
  sender_name text not null,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  admin_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
-- maksimal satu bukti yang menunggu pemeriksaan per tagihan
create unique index if not exists payment_proofs_one_pending on public.payment_proofs(invoice_id) where status = 'pending';
create index if not exists payment_proofs_status_idx on public.payment_proofs(status, created_at desc);
alter table public.payment_proofs enable row level security;
revoke all on public.payment_proofs from anon, authenticated;
commit;
