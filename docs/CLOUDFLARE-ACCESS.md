# Migrasi autentikasi admin ke Cloudflare Access

Jendela Maps memakai Cloudflare Access untuk autentikasi admin. Worker memverifikasi tanda tangan JWT Access melalui JWKS Cloudflare, memeriksa issuer, audience, masa berlaku, dan allowlist email pada setiap permintaan `/api/admin/*`. Tidak ada fallback ke Supabase Auth.

## 1. Prasyarat

1. Gunakan hostname Worker yang aktif. Path-based Access juga mendukung URL `*.workers.dev`; custom domain lebih disarankan untuk alamat produksi. Jangan aktifkan perlindungan Access pada seluruh Worker karena halaman SEO publik harus tetap terbuka.
2. Tentukan hostname publik yang sama dengan `ALLOWED_ORIGIN` di `wrangler.jsonc` (bisa hostname `workers.dev` yang aktif atau custom domain).
3. Email admin awal: `mapsjendela@gmail.com`.
4. Aktifkan Cloudflare Zero Trust / Access pada akun Cloudflare.

## 2. Buat dua Access applications

Karena website SEO publik tidak boleh ikut terkunci, lindungi hanya dua jalur berikut pada hostname yang sama:

- Application 1: Self-hosted, domain/path `HOSTNAME_ANDA/admin*`.
- Application 2: Self-hosted, domain/path `HOSTNAME_ANDA/api/admin*`.

Pada kedua aplikasi:

- Policy: **Allow**.
- Include: **Emails** = `mapsjendela@gmail.com`.
- Di Access settings, aktifkan **Independent MFA** dan izinkan Authenticator application (TOTP), lalu atur durasi MFA. Pada policy aplikasi, wajibkan MFA. One-time PIN email saja bukan MFA; ia hanya faktor login pertama.
- Pada Advanced settings masing-masing aplikasi, aktifkan **Cookie Path** sesuai path aplikasi (`/admin` dan `/api/admin`) agar cookie aplikasi tidak saling bertabrakan pada hostname yang sama.
- Jangan membuat policy Allow untuk `Everyone`.
- Catat **AUD / Application Audience (AUD) Tag** dari masing-masing aplikasi.

Kedua aplikasi diperlukan karena path admin dan API admin dilindungi secara terpisah. Worker menerima kedua AUD pada variabel `CF_ACCESS_AUD`.

## 3. Isi konfigurasi Worker

Tambahkan variabel berikut melalui `wrangler.jsonc` bagian `vars` atau dashboard Worker → Settings → Variables:

```toml
ADMIN_EMAILS = "mapsjendela@gmail.com"
CF_ACCESS_TEAM_DOMAIN = "NAMA_TIM.cloudflareaccess.com"
CF_ACCESS_AUD = "AUD_DARI_ADMIN,AUD_DARI_API"
```

`CF_ACCESS_TEAM_DOMAIN` hanya hostname team, tanpa `https://`. `CF_ACCESS_AUD` berisi dua AUD dipisahkan koma. Nilai AUD bukan secret, tetapi jangan menaruh token JWT atau private key di file konfigurasi.

Pastikan `ALLOWED_ORIGIN` sama persis dengan origin hostname yang digunakan membuka admin, misalnya `https://HOSTNAME_ANDA`. Jangan gunakan path pada nilai ini.

## 4. Deploy

```bash
npm ci
npm run typecheck
npm run build
npx wrangler deploy
```

## 5. Pengujian wajib

1. Buka `https://HOSTNAME_ANDA/admin` dalam jendela incognito. Browser harus diarahkan ke Cloudflare Access.
2. Login menggunakan `mapsjendela@gmail.com`; email lain harus ditolak.
3. Setelah login, dashboard harus tampil dan operasi baca/tulis konten D1 serta upload R2 harus berfungsi.
4. Coba akses `https://HOSTNAME_ANDA/api/admin/security/me` tanpa sesi. Harus ditolak (401/redirect Access), bukan mengembalikan data admin.
5. Kirim request langsung ke `/api/admin/places` tanpa `Cf-Access-Jwt-Assertion`. Worker harus mengembalikan 401.
6. Uji bahwa halaman publik, sitemap, robots, peta, artikel, dan media tetap dapat dibuka tanpa login.
7. Uji logout melalui tombol Keluar, lalu pastikan akses admin meminta autentikasi lagi.

## 6. Setelah migrasi

- Hapus / cabut kredensial admin Supabase hanya setelah semua tes berhasil dan dipastikan tidak dipakai modul lain.
- Jangan menghapus `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` sebelum audit modul legacy yang mungkin masih menggunakannya. `LEGACY_MODULES=0` saat ini menonaktifkan portal pelanggan dan modul RUtusdev lama.
- MFA admin ditentukan sepenuhnya oleh policy Cloudflare Access. Independent MFA dengan aplikasi authenticator tersedia di Cloudflare Access; lihat [panduan MFA Cloudflare](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/independent-mfa/).
- Jika menambah admin, tambahkan email ke `ADMIN_EMAILS` dan ke policy Allow kedua aplikasi Access. Role saat ini disetel `admin` untuk semua email yang ada di allowlist.
- Endpoint `/api/auth/login`, `/api/auth/mfa`, `/api/auth/refresh`, dan `/api/auth/logout` lama dinonaktifkan dengan HTTP 410.

## Catatan keamanan

Jangan hanya melindungi halaman `/admin`. API `/api/admin/*` wajib memiliki Access application sendiri dan Worker tetap memverifikasi JWT secara kriptografis. Cloudflare mendukung Access berbasis path termasuk hostname `workers.dev`; hindari opsi Protect this Worker jika itu akan mengunci seluruh halaman SEO publik. Lihat [dokumentasi Cloudflare Access untuk Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/). Jika konfigurasi `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, atau `ADMIN_EMAILS` kosong/salah, akses admin gagal tertutup (401).
