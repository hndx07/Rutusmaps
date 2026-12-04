-- Jendela Maps — HAPUS konten dummy dari 0002_demo_landing_content.sql sebelum situs live.
-- Aman dijalankan berulang. Hanya menghapus baris ber-id 'demo-*'; data asli Anda tidak disentuh.
PRAGMA foreign_keys = ON;

-- 1) Tempat demo (galeri, riwayat, sumber, kategori, relasi artikel ikut terhapus lewat ON DELETE CASCADE)
DELETE FROM places WHERE id LIKE 'demo-%';
-- 2) Artikel demo
DELETE FROM articles WHERE id LIKE 'demo-%';
-- 3) Gambar demo (setelah tempat/artikel yang memakainya dihapus)
DELETE FROM media WHERE id LIKE 'demo-%';

-- 4) Teks landing berlabel demo: hapus agar kembali ke teks bawaan situs. Judul/tagline Anda sendiri tidak diubah.
DELETE FROM site_settings WHERE key IN (
  'hero_intro','description','footer_note',
  'tile_1_desc','tile_2_desc','tile_3_desc','tile_4_desc',
  'map_title','featured_title','articles_title'
);
