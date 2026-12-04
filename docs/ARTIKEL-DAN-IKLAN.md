# Artikel, SEO, feed, dan iklan AdSense

## Menulis artikel (Markdown)
Editor di Admin → Artikel punya toolbar. Sintaks yang didukung:

| Tulis | Hasil |
|---|---|
| `# Judul bagian` / `## Sub-judul` | `h2` / `h3` (masuk daftar isi otomatis bila ≥ 3 judul) |
| `**tebal**`, `*miring*`, `` `kode` `` | tebal, miring, kode |
| `[teks](https://…)` | tautan (tautan luar: `rel="noopener"`, tanpa `ugc`) |
| `- poin` / `1. langkah` | daftar poin / bernomor |
| `> kutipan` (baris terakhir `> — Nama` = sumber) | kutipan |
| `\| A \| B \|` + baris `\|---\|---\|` (`:---:` tengah, `---:` kanan) | tabel (bisa digeser di layar kecil) |
| `![alt](uploads/… "keterangan")` | gambar responsif; ukuran, alt, keterangan, dan kredit diambil dari menu Media |
| ```` ``` ```` blok kode ```` ``` ```` | blok kode |
| `---` | garis pemisah |

Gambar hanya dari unggahan sendiri (tombol 🖼 di toolbar mengunggah dan menyisipkan barisnya). Gambar dari situs lain sengaja tidak dirender: CSP memblokirnya.

## Otomatis di halaman artikel
Estimasi waktu baca (200 kata/menit), daftar isi, artikel sebelum/sesudah, 3 artikel terkait (tempat yang sama → jenis yang sama → terbaru), tanggal diperbarui, `og:article:*`.
Data terstruktur `Article`: `author` selalu ada (nama penulis bila diisi, jika tidak organisasi Jendela Maps), `image` (cadangan `og-image.png`), `wordCount`, `timeRequired`, `articleSection`, `mentions` (tempat terkait).

## Feed
`/feed.xml` (RSS 2.0) dan `/atom.xml` (Atom), 30 artikel terbaru dengan isi lengkap; `<link rel="alternate">` ada di setiap halaman dan tautan "Umpan RSS" di footer.

## Iklan Google AdSense
Aktif **hanya** bila Admin → Pengaturan → *Iklan Google AdSense* diisi. Kosongkan ID penayang untuk mematikan seluruhnya.

1. Daftarkan situs di AdSense. Tag `<meta name="google-adsense-account">` dipasang otomatis di semua halaman (verifikasi tanpa memuat skrip iklan), dan `/ads.txt` dibuat otomatis dari ID penayang.
2. Isi **ID penayang** (`ca-pub-…`) dan **ID slot** (AdSense → Iklan → Per unit iklan → unit *Display*, responsif). Satu ID slot boleh dipakai untuk tengah dan akhir.
3. Aturan tampil: artikel < 300 kata tanpa iklan. Slot = 1 + kata/600 (maks. 4): 1 slot → akhir saja; ≥ 2 → satu di tengah (setelah paragraf ke-3), tambahan tiap ±600 kata, dan satu di akhir. Beranda, hero, header, direktori, wilayah, dan peta tidak pernah beriklan. Slot berlabel "Iklan", tinggi minimum tetap, tidak melayang.
4. **Persetujuan**: banner muncul setelah ID diisi; skrip AdSense (`public/jm-ads.js`) baru dimuat setelah "Setuju". "Tolak", Do Not Track, atau Global Privacy Control = tanpa skrip iklan. Footer dan Kebijakan Privasi punya tombol "Atur persetujuan iklan".
5. **CSP**: halaman artikel yang menampilkan slot memakai CSP ketat berbasis nonce (`worker/security.ts` → `adsCsp`), satu-satunya bentuk yang didukung Google. Halaman lain tetap memakai CSP lama. **Setelah mengisi ID, uji dulu** dengan `CSP_REPORT_ONLY="1"`, buka satu artikel panjang, periksa konsol, lalu kembalikan ke `"0"`.
6. **Kebijakan Privasi**: `/kebijakan-privasi` (tertaut di footer dan sitemap). Isi *Admin → Pengaturan → Email kontak* agar alamat kontak tampil. Teks ini templat yang disesuaikan dengan perilaku situs; mintakan tinjauan hukum sebelum dipakai resmi.

Catatan: pengunjung dari Uni Eropa/Inggris/Swiss memerlukan CMP bersertifikat Google (mis. fitur *Privacy & messaging* bawaan AdSense). Banner bawaan ini ditujukan untuk audiens Indonesia.
