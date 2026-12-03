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
