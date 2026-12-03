-- Siklus langganan otomatis + pencatatan pemakaian (RUtusdev). Aman dijalankan ulang.
-- Jalankan di Supabase → SQL Editor SETELAH 20261128_001_customer_portal_billing.sql.
begin;

-- Kapan langganan ditangguhkan (dasar penghitungan kedaluwarsa otomatis).
alter table public.subscriptions add column if not exists suspended_at timestamptz;

-- Indeks untuk pemeriksaan harian (cron) dan pengecekan tagihan perpanjangan.
create index if not exists subscriptions_period_end_idx on public.subscriptions(period_end) where status in ('active','past_due','suspended');
create index if not exists invoices_sub_period_idx on public.billing_invoices(subscription_id, period_start);

-- Pencegah peringatan ganda: satu baris per (pelanggan, bulan, metrik, ambang).
create table if not exists public.usage_alerts (
  customer_id uuid not null references public.customers(id) on delete cascade,
  period_month date not null,
  metric_key text not null,
  level int not null check (level in (70, 85, 100)),
  created_at timestamptz not null default now(),
  primary key (customer_id, period_month, metric_key, level)
);
alter table public.usage_alerts enable row level security;
revoke all on public.usage_alerts from anon, authenticated;

-- Terapkan sekumpulan event pemakaian dalam SATU transaksi per event:
--  * key (idempotency) sudah ada  → dilewati (tidak dihitung dua kali)
--  * mode 'add'  → menambah jumlah bulan berjalan (requests, visits, egress)
--  * mode 'set'  → mengganti nilai (gauge: storage, database, akun, pengguna aktif)
-- Event yang gagal (mis. pelanggan tidak ada) di-rollback sendiri dan dihitung di 'failed'.
create or replace function public.usage_apply_batch(p_events jsonb, p_month date, p_source text default 'api')
returns jsonb language plpgsql set search_path = public as $$
declare e jsonb; k text; m_mode text; n int; q numeric; applied int := 0; dup int := 0; failed int := 0;
begin
  for e in select * from jsonb_array_elements(p_events) loop
    begin
      k := e->>'key'; m_mode := e->>'mode'; q := (e->>'quantity')::numeric;
      if k is not null then
        insert into public.usage_events(customer_id, metric_key, quantity, source, idempotency_key)
        values ((e->>'customer_id')::uuid, e->>'metric_key', q, p_source, k)
        on conflict (idempotency_key) do nothing;
        get diagnostics n = row_count;
        if n = 0 then dup := dup + 1; continue; end if;
      end if;
      insert into public.usage_monthly(customer_id, period_month, metric_key, quantity, unit, source, updated_at)
      values ((e->>'customer_id')::uuid, p_month, e->>'metric_key', q, e->>'unit', p_source, now())
      on conflict (customer_id, period_month, metric_key) do update
        set quantity = case when m_mode = 'add' then public.usage_monthly.quantity + excluded.quantity else excluded.quantity end,
            source = excluded.source, updated_at = now();
      applied := applied + 1;
    exception when others then
      failed := failed + 1;
    end;
  end loop;
  return jsonb_build_object('applied', applied, 'duplicates', dup, 'failed', failed);
end $$;
revoke all on function public.usage_apply_batch(jsonb, date, text) from public, anon, authenticated;
grant execute on function public.usage_apply_batch(jsonb, date, text) to service_role;

commit;
