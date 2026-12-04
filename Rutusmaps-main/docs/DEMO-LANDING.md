# Konten dummy & landing demo

Migration `0002_demo_landing_content.sql` menambahkan tiga profil tempat, satu artikel, pengaturan teks landing, dan tiga gambar ilustrasi AI. Semua entri memakai awalan `DEMO`/`demo-` dan ditandai sebagai simulasi; koordinat maupun deskripsi tidak boleh dipakai sebagai informasi lokasi faktual.

## Penerapan

Dari root repository:

```bash
npx wrangler d1 migrations apply jendela-maps --remote
npm run build
npm run deploy
```

Jika ingin mencoba di database lokal, gunakan `npm run d1:migrate:local` lalu `npm run dev:api`.

## Mengedit setelah masuk admin

- **SEO & Pengaturan**: judul, subjudul, paragraf hero, tagline, deskripsi, empat kartu landing, dan judul setiap bagian.
- **Tempat**: edit/hapus tiga tempat demo, ubah status terbit, koordinat, deskripsi, kategori, dan gambar sampul.
- **Artikel & Editorial**: edit/hapus artikel demo dan ganti isi serta gambar.
- **Media**: gambar demo ditampilkan sebagai aset statis. Untuk menggantinya, unggah foto baru lalu pilih file tersebut pada formulir Tempat/Artikel.

Gambar demo berada di `web/public/demo/`. Bila menghapus data demo dari panel admin, aset statisnya tidak otomatis ikut terhapus. Hapus file tersebut dari repository hanya jika sudah tidak digunakan.

**Sebelum produksi:** ganti/hapus seluruh konten DEMO, verifikasi sumber dan koordinat, gunakan foto yang memiliki izin, lalu periksa halaman beranda, peta, detail tempat, artikel, dan sitemap.

## Menghapus data demo (menuju situs live)

Migration `0003_remove_demo_content.sql` menghapus semua baris ber-id `demo-*` (tempat, artikel, gambar) beserta bidang teks landing yang mengandung kata demo/dummy/simulasi/pratinjau/contoh; data asli tidak disentuh. Pengaturan landing disimpan sebagai satu baris `key='site'` berisi JSON, dan Worker juga menyembunyikan teks berlabel demo saat membaca pengaturan (`siteSettings` di `worker/jm/store.ts`), sehingga landing bersih walau datanya belum dibersihkan. Urutan yang disarankan:

```bash
npx wrangler d1 export jendela-maps --remote --output=backup-sebelum-hapus-demo.sql   # cadangan
npx wrangler d1 migrations apply jendela-maps --remote
git rm -r web/public/demo                                                               # gambar demo statis
npm run deploy
```

Sebelum menjalankannya, isi dulu minimal beberapa tempat asli lewat admin (status **published**, koordinat terisi, gambar sampul), karena beranda, peta, dan kategori kosong bila belum ada tempat terbit.
