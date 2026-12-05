# Media: penyimpanan R2 & gambar

## Alur unggah
1. **Peramban** (Admin → Media atau toolbar editor) mengecilkan foto ke **WebP, sisi terpanjang ≤ 1.920 px** (`web/src/admin/compress.ts`). EXIF/GPS ikut terbuang. GIF tidak diubah.
2. **Server** (`worker/jm/admin.ts` → `worker/jm/mediaTools.ts`) memeriksa isi berkas (PNG/JPG/GIF/WebP, maks 5 MB, 300 unggahan/hari), menghitung **SHA-256**, dan **menolak duplikat**: bila berkas yang sama (sebelum atau sesudah dikecilkan) sudah ada, kunci lama dikembalikan dan tidak ada berkas baru. Bila peramban tidak sempat mengecilkan, server melakukannya lewat binding `IMAGES`.
3. Berkas disimpan ke R2 dengan metadata lebar asli. `/media/…?w=…` melewati transformasi bila WebP tersimpan sudah tidak lebih lebar dari yang diminta.

## Menjaga isi bucket
- **Dipakai di mana?** Sampul tempat/artikel, galeri tempat/dokumentasi, gambar di isi artikel/deskripsi (`uploads/…`), dan pengaturan situs dihitung dari satu fungsi (`usageIndex`).
- **Hapus satu gambar** yang masih dipakai di isi/sampul → server memperingatkan dan meminta konfirmasi; gambar di galeri tidak bisa dihapus sebelum dilepas.
- **Admin → Media**: meter penyimpanan (kuota gratis R2 10 GB), tab *Tidak terpakai* dan *Duplikat*, tombol **Hapus yang tidak terpakai** (admin; gambar < 24 jam dilewati), dan **Optimalkan & hitung hash** untuk berkas lama (kecilkan di tempat, kunci tetap, tautan tidak putus).
- Dashboard menampilkan ringkasan penyimpanan yang sama.

## Migrasi
`migrations/0004_media_efisiensi.sql` menambah `sha256`, `src_sha256`, `optimized`. **Jalankan sebelum/bersamaan deploy:** `npm run d1:migrate`.

## Kuota Cloudflare Images
Gratis 5.000 transformasi unik/bulan. Setiap gambar × lebar × format (AVIF/WebP) dihitung satu. Set variabel `IMG_AVIF="0"` untuk WebP saja (separuh transformasi).

## Belum dilakukan
- Penggabungan otomatis duplikat lama (perlu mengalihkan referensi di isi artikel); saat ini duplikat hanya ditandai.
- Pemindaian objek R2 yang tidak punya baris di D1 (bucket dipakai bersama modul lama, jadi tidak aman otomatis).
