# Jendela Maps — adaptasi RUtusdev (sesuai PDF v1.0, 2 Desember 2026)

Dokumen ini = **Tahap 0 (audit & baseline)** + panduan setup tahap yang sudah dikerjakan + daftar yang belum.

## Status per tahap (PDF §15)

| Tahap | Status | Catatan |
|---|---|---|
| 0 Audit & baseline | ✅ | Bagian "Audit" di bawah |
| 1 Fondasi Cloudflare | ✅ kode | D1 (`DB`), R2 (`MEDIA`), migrasi `migrations/0001_jendela_maps.sql`, rate limit collector. **Anda perlu membuat D1/R2 & mengisi `database_id`.** |
| 2 Auth & CMS | ⚠️ sebagian | CMS + RBAC admin/editor/viewer + audit log (D1) ✅. **Better Auth BELUM** — login admin masih Supabase Auth (+MFA) lewat jembatan yang sudah ada. Lihat "Better Auth". |
| 3 Data inti | ✅ | places, categories, regions, sources, media, place_history, history_media, articles + relasi |
| 4 Publik & peta | ✅ | Semua rute PDF §9 (+ `/wilayah` indeks), SSR, MapLibre (`/peta`, peta ringkas beranda) |
| 5 Analytics | ✅ | Collector first-party di Worker → agregat harian D1 → dasbor admin (7/30/90 hari, banding periode lalu) |
| 6 SEO & kualitas | ✅ kode | SSR + metadata + canonical + OG + JSON-LD + sitemap (+gambar) + robots. Uji Lighthouse/crawler **belum dijalankan** |
| 7 Migrasi & cutover | ⏳ | Tidak ada data Supabase yang dimigrasi; modul lama hanya dimatikan (flag), belum dihapus |

## Setup

```bash
npm install                                   # termasuk maplibre-gl
npx wrangler d1 create jendela-maps           # salin database_id ke wrangler.jsonc
npx wrangler r2 bucket create jendela-maps-media
npm run d1:migrate                            # remote  (lokal: npm run d1:migrate:local)
# isi di wrangler.jsonc: ALLOWED_ORIGIN (domain final), d1 database_id
# opsional: MAP_STYLE_URL (+ MAP_ALLOWED_ORIGINS), CF_BEACON_TOKEN, ANALYTICS_RETENTION_DAYS (400)
npm run deploy
```

Admin: `/admin/` (akun Supabase yang sudah terdaftar di `admin_profiles`; role `admin`/`editor`/`viewer` dipakai apa adanya).
`web/.env` masih memuat `VITE_TURNSTILE_SITE_KEY` dan `VITE_SITE_URL` karena `check:release` lama memeriksanya.

### Peta (MapLibre) — keputusan yang perlu Anda ambil
MapLibre hanya library. Tanpa `MAP_STYLE_URL`, peta tampil **tanpa tile** (latar polos + penanda + klaster) sehingga tetap berfungsi dan tidak melanggar ketentuan siapa pun.
Pilih penyedia tile/glyph/sprite (cek lisensi, kuota, atribusi), isi `MAP_STYLE_URL`; origin style otomatis masuk CSP.
Bila style merujuk host lain (tile/glyph), tambahkan di `MAP_ALLOWED_ORIGINS` (pisahkan spasi/koma).
Style harus memakai font glyph yang tersedia (label jumlah klaster memakai `Noto Sans Regular`; ubah di `web/src/jm-map.ts` bila penyedia Anda berbeda).

## Alur editorial & aturan data
- Draft → Review → Published (+ Archived). **Editor** hanya boleh draft/review; **admin** menerbitkan/mengarsipkan/menghapus. Dipaksa di server (`worker/jm/admin.ts` + `PERM` di `worker/index.ts`).
- Syarat terbit: tempat butuh judul+slug+ringkasan; dokumentasi tahunan **wajib punya sumber**; artikel butuh isi.
- Dokumentasi = entitas terpisah (`place_history`): banyak catatan/tahun, banyak foto/catatan, `date_precision` (year/month/day) — label tanggal publik tidak pernah lebih presisi dari sumber. Format `documented_at` mengikuti ketepatan (YYYY / YYYY-MM / YYYY-MM-DD).
- Timeline publik hanya menampilkan tahun berdata; celah ditandai "Belum ada dokumentasi: 2013–2016" (tidak ada data sintetis).
- Before-after hanya tampil bila ≥2 foto **sekelompok** (kolom "grup perbandingan") dari catatan berbeda & waktu berbeda, dan keduanya punya teks alt/keterangan.
- Format kolom "Foto" di formulir: `uploads/… | teks alt | grup perbandingan | keterangan | kredit` (unggah lewat menu Media lebih dulu).
- Informasi kunjungan bertanggal otomatis (kosong = hari ini saat isinya berubah).
- Jejak audit: tabel `activity_logs` (D1) mencatat siapa, aksi, entitas, dan ringkasan perubahan; tampil di menu **Jejak Audit** (admin).

## Analytics — definisi (juga tampil di dasbor)
Pengunjung = ID acak first-party **per hari** (localStorage 30 hari), dijumlahkan per hari pada rentang >1 hari. Sesi = jeda <30 menit. Bounce = sesi 1 page view. Durasi = waktu tab terlihat yang dilaporkan saat halaman ditinggalkan (cenderung kurang). Tanpa IP/fingerprint; DNT & GPC dihormati; bot disaring lewat User-Agent; dedup memakai tabel sementara (dibuang cron setelah 2 hari); agregat dipangkas sesuai retensi.
Tidak ada angka contoh: dasbor kosong sampai ada kunjungan nyata. Cloudflare Web Analytics ikut aktif bila `CF_BEACON_TOKEN` diisi.

## Audit (Tahap 0) — modul RUtusdev lama
| Area | Isi | Perlakuan sekarang |
|---|---|---|
| Frontend publik `web/src/App.tsx` dst. (landing agensi, Swarm, Deck, CodeRain, Chat, Catalog, Contact) | SPA React | **Tidak lagi dilayani** (`/` kini SSR Jendela Maps). File masih ada, belum dihapus |
| Portal pelanggan `web/src/portal/*`, `worker/customer.ts`, `lifecycle.ts`, `shared/billing.ts`, migrasi `supabase/migrations/*` | Penagihan/langganan | Nonaktif (`LEGACY_MODULES=0`): rute `/portal`, `/api/customer`, `/api/usage`, cron penagihan |
| CRM/keuangan di admin (`Billing.tsx`, `Pipeline` di `Views.tsx`, tabel leads/deals/invoices di `TABLES`) | Supabase | Menu dan API dimatikan (404) kecuali `LEGACY_MODULES=1` |
| Chatbot `worker/chat*.ts`, `shared/chatFaq.ts`, `Chat.tsx` | Workers AI | Nonaktif |
| SEO lama `worker/pages.ts`, `seoPages.ts`, `katalog*`, `panduan*`, `caraKerja*` | `/jasa`, `/layanan`, `/articles`… | Nonaktif (flag) |
| Auth admin (`adminLogin/Mfa/Refresh`, cookie HttpOnly, MFA, tab Keamanan) | Supabase Auth | **Dipertahankan** (jembatan sampai Better Auth) |
| Media `/media/*` (R2 + Cloudflare Images) | R2 | **Dipakai ulang** (bucket baru `jendela-maps-media`) |
| `security.ts`, rate limit, `_headers`, check-release | — | Dipakai ulang; CSP ditambah `worker-src blob:` + origin peta |
| Supabase (REST via `sb()`) | Auth, `admin_profiles`, log login, modul lama | Hanya dipakai untuk login admin & tab Keamanan. **Jangan putus/hapus proyek Supabase** sebelum Better Auth lulus uji |

### Setelah staging lulus — baru boleh dihapus
`web/src/{App,Swarm,Deck,Dots,CodeRain,Chat,Catalog,Contact,Reveal,Defer,Loader*}.tsx` (cek `Loader` masih dipakai admin), `web/src/portal/`, `web/src/admin/Billing.tsx`, `worker/{customer,lifecycle,chat,chatSearch,pages,seoPages,katalogPages,panduanCloud,caraKerja,caraKerjaSvg,bookingPage,projects,pdf,mail}.ts`, `shared/{billing,plansKatalog,katalog*,seo*,chatFaq,siteFacts,formOptions,caraKerjaMeta,panduanMeta}.ts`, `supabase/migrations/*`, `web/public/{infografis,artikel,booking.js,admin/cetak.*}`, dan `CATATAN-PERUBAHAN-*.md` lama. Hapus bertahap sambil menjalankan `npm run typecheck`.

## Better Auth (belum dikerjakan — alasan & rencana)
Paket `better-auth` tidak bisa dipasang/diuji di lingkungan pembuatan perubahan ini, jadi integrasi tidak ditulis "buta". Seam sudah siap: semua endpoint CMS menerima objek `{id,email,role}` dari `auth()` di `worker/index.ts` → ganti implementasi `auth()` (dan `/api/auth/*`) dengan Better Auth + adapter D1 tanpa menyentuh `worker/jm/*`.
Urutan aman: (1) pasang Better Auth + tabel auth di migrasi `0002`, **tanpa** endpoint registrasi publik; (2) seed akun admin lewat skrip lokal bertoken, bukan endpoint; (3) petakan role ke admin/editor/viewer; (4) rate limit login (binding `RATE_LIMITER` sudah ada); (5) uji RBAC negatif tiap role; (6) baru matikan jalur Supabase.
MFA saat ini disediakan Supabase; di Better Auth aktifkan plugin 2FA agar `REQUIRE_MFA` tetap bermakna.

## Yang sengaja berbeda / ekstensi dari PDF
- Tabel tambahan: `place_media` (galeri), `place_sources` (sumber profil tempat), `site_settings`, `analytics_totals` (total harian terdedup), tabel dedup sementara `analytics_visitors/sessions/page_seen`.
- Kolom tambahan: `places.featured`, `places.visit_*`, `place_history.correction_note`, `articles.article_type`.
- Kolom `analytics_daily.sessions` = sesi yang **dimulai** di halaman itu (agar tidak ganda); total pengunjung/sesi diambil dari `analytics_totals`, bukan menjumlah baris `analytics_daily`.
- Pengelompokan `/destinasi`, `/sejarah`, `/tempat-unik` → kategori ada di `shared/jm.ts` (`CATEGORY_GROUPS`); sesuaikan bila perlu.
- Pencarian memakai `LIKE` (cukup untuk MVP); pencarian lanjutan (FTS) termasuk rilis lanjutan.
- Wilayah awal: 38 provinsi; kabupaten/kota/kecamatan ditambah admin lewat menu Wilayah.

## Belum diuji
Telah diuji dengan SQLite (skema, CRUD, RBAC status, validasi tanggal/sumber, render SSR, sitemap, analytics, bot/DNT). **Belum** diuji: Wrangler/D1 sungguhan, `vite build` (maplibre-gl), tampilan visual halaman & panel admin di browser, Lighthouse, restore backup D1/R2 (jalankan `wrangler d1 export` + uji restore sebelum cutover), dan `.github/workflows/backup.yml` masih mencadangkan Supabase — tambahkan ekspor D1.
