-- Menyamakan paket langganan (tabel plans) dengan PDF "Katalog Layanan & Daftar Harga — Revisi 2026".
-- Jalankan sesudah 20261128_001 dan 20261129_001. Aman dijalankan ulang (idempoten).
-- Harga lama (Business 125.000, Advanced 200.000, Dedicated 350.000) diganti harga katalog 2026. Langganan yang sudah berjalan
-- tidak berubah nilainya karena subscriptions.amount_monthly adalah snapshot saat disetujui.
-- Shared Hemat/Pro dibayar TAHUNAN di muka (bukan siklus bulanan portal), jadi tidak dimasukkan ke tabel ini.
-- Kuota (limits) adalah target layanan yang bisa diubah admin di tab Paket, bukan jaminan. Satuan storage/database = byte (basis 1024).
begin;

insert into public.plans (code, name, category, description, price_monthly, sort_order, limits) values
  ('CLOUD-LITE',      'Cloud Lite',      'cloud', 'Website profil/landing page; CDN/SSL dan optimasi sesuai arsitektur. Bukan untuk aplikasi database berat. Tarif Rp75.000–99.000 per bulan; nominal final dikonfirmasi admin.', 75000, 1, '{"from":true}'::jsonb),
  ('CLOUD-BUSINESS',  'Cloud Business',  'cloud', 'Alokasi target: database 500 MB, file 3 GB, 300 email notifikasi/bulan, backup mingguan retensi 4 minggu; target awal hingga 30 pengguna bersamaan (target, bukan jaminan).', 299000, 2, '{"visits":30000,"accounts":500,"database_bytes":524288000,"storage_bytes":3221225472}'::jsonb),
  ('CLOUD-ADVANCED',  'Cloud Advanced',  'cloud', 'Alokasi target: database 1 GB, file 10 GB, 1.000 email/bulan, backup harian retensi 14 hari; target awal hingga 100 pengguna bersamaan (target, bukan jaminan).', 499000, 3, '{"visits":100000,"accounts":2000,"database_bytes":1073741824,"storage_bytes":10737418240}'::jsonb),
  ('CLOUD-DEDICATED', 'Cloud Dedicated', 'cloud', 'Pengelolaan teknis mulai Rp750.000/bulan ditambah server. CPU, RAM, database, storage, backup, dan bandwidth ditentukan lewat asesmen.', 750000, 4, '{"from":true,"quote_only":true}'::jsonb),
  ('MAINT-BASIC',     'Pemeliharaan Basic (1 jam)',     'maintenance', 'Pengecekan sistem bulanan, pembaruan keamanan ringan, bantuan jam kerja; balasan awal maksimal 2 hari kerja. Jatah 1 jam/bulan, tidak diakumulasikan. Di luar jatah Rp225.000/jam.', 250000, 10, '{}'::jsonb),
  ('MAINT-BUSINESS',  'Pemeliharaan Business (2 jam)',  'maintenance', 'Basic + pemeriksaan log error, pengecekan backup bulanan, bantuan terjadwal; balasan awal maksimal 1 hari kerja. Jatah 2 jam/bulan, tidak diakumulasikan.', 500000, 11, '{}'::jsonb),
  ('MAINT-PRIORITY',  'Pemeliharaan Priority (4 jam)',  'maintenance', 'Business + prioritas antrean, uji pemulihan backup tiap 3 bulan, laporan ringkas; balasan awal maksimal 4 jam kerja. Jatah 4 jam/bulan, tidak diakumulasikan.', 1000000, 12, '{}'::jsonb)
on conflict (code) do update set
  name = excluded.name,
  category = excluded.category,
  description = excluded.description,
  price_monthly = excluded.price_monthly,
  sort_order = excluded.sort_order,
  limits = excluded.limits;

-- Paket yang tidak ada lagi di katalog 2026 dinonaktifkan (tidak dihapus agar pesanan/langganan lama tetap punya rujukan).
-- Cloud Basic Rp0 (hosting gratis) tidak ada di katalog baru; Custom Server tercakup oleh Cloud Dedicated.
update public.plans set is_active = false where code in ('CLOUD-BASIC', 'CUSTOM-SERVER');

commit;
