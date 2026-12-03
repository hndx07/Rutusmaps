-- Jendela Maps — konten dummy untuk pratinjau landing dan alur editorial.
-- Semua entri diberi penanda DEMO dan boleh diganti/dihapus melalui panel admin.
-- Gambar demo dilayani dari web/public/demo; saat diganti lewat admin, unggah gambar ke R2 seperti biasa.
PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO media (id, r2_key, mime_type, width, height, size, alt_text, caption, credit) VALUES
('demo-media-waterfall', 'demo/demo-waterfall.webp', 'image/webp', 680, 935, 0, 'Ilustrasi AI air terjun di tengah hutan tropis', 'Gambar dummy untuk pratinjau situs', 'Ilustrasi AI — RUtusdev'),
('demo-media-town', 'demo/demo-heritage-town.webp', 'image/webp', 975, 495, 0, 'Ilustrasi AI kawasan kota dengan bangunan kolonial', 'Gambar dummy untuk pratinjau situs', 'Ilustrasi AI — RUtusdev'),
('demo-media-volcano', 'demo/demo-volcano.webp', 'image/webp', 975, 430, 0, 'Ilustrasi AI gunung berapi saat matahari terbit', 'Gambar dummy untuk pratinjau situs', 'Ilustrasi AI — RUtusdev');

INSERT OR IGNORE INTO places
(id,title,slug,summary,description,address,region_id,latitude,longitude,status,cover_media_id,seo_title,seo_description,featured,published_at)
VALUES
('demo-place-waterfall','DEMO — Air Terjun Lembah Hijau','demo-air-terjun-lembah-hijau','Contoh profil destinasi alam untuk memperlihatkan kartu tempat, halaman detail, kategori, dan gambar sampul. Seluruh nama dan informasi pada entri ini merupakan data simulasi.','## Tentang tempat ini\n\nIni adalah **konten dummy** untuk menguji tampilan profil destinasi. Pada tahap produksi, ganti nama, deskripsi, koordinat, foto, dan informasi kunjungan dengan hasil kurasi serta verifikasi lapangan.\n\n### Catatan editorial\n\nJangan gunakan informasi simulasi ini sebagai panduan perjalanan.','Lokasi simulasi — Jawa Tengah','r-jawa-tengah',-7.35,110.20,'published','demo-media-waterfall','DEMO Air Terjun Lembah Hijau | Jendela Maps','Contoh halaman detail tempat untuk pratinjau Jendela Maps.',1,'2026-12-03T00:00:00Z'),
('demo-place-oldtown','DEMO — Koridor Kota Lama','demo-koridor-kota-lama','Contoh profil kawasan bangunan dan ruang publik. Gambar merupakan ilustrasi AI, bukan dokumentasi lokasi sebenarnya.','## Tentang kawasan\n\nProfil dummy ini memperlihatkan bagaimana informasi kawasan, ringkasan, dan foto ditampilkan. Lengkapi data produksi dengan sumber yang dapat ditelusuri, alamat yang benar, serta keterangan foto.\n\n> Konten simulasi — bukan rujukan sejarah atau informasi kunjungan.','Lokasi simulasi — Jawa Tengah','r-jawa-tengah',-6.98,110.42,'published','demo-media-town','DEMO Koridor Kota Lama | Jendela Maps','Contoh halaman kawasan untuk pratinjau Jendela Maps.',1,'2026-12-03T00:00:00Z'),
('demo-place-volcano','DEMO — Punggung Gunung Fajar','demo-punggung-gunung-fajar','Contoh profil bentang alam untuk menampilkan variasi kategori dan foto pada halaman beranda.','## Tentang bentang alam\n\nEntri ini hanya contoh struktur konten. Saat produksi, verifikasi nama geografis, titik koordinat, status kawasan, jalur akses, risiko, dan seluruh informasi kunjungan melalui sumber resmi.','Lokasi simulasi — Jawa Timur','r-jawa-timur',-7.94,112.95,'published','demo-media-volcano','DEMO Punggung Gunung Fajar | Jendela Maps','Contoh halaman bentang alam untuk pratinjau Jendela Maps.',0,'2026-12-03T00:00:00Z');

INSERT OR IGNORE INTO place_categories (place_id,category_id) VALUES
('demo-place-waterfall','c-wisata-alam'),
('demo-place-oldtown','c-bangunan-bersejarah'),
('demo-place-oldtown','c-ruang-publik'),
('demo-place-volcano','c-wisata-alam');

INSERT OR IGNORE INTO articles
(id,title,slug,excerpt,body,article_type,status,cover_media_id,author_name,published_at,seo_title,seo_description)
VALUES
('demo-article-editorial','DEMO — Cara Menyusun Dokumentasi Tempat yang Baik','demo-cara-menyusun-dokumentasi-tempat','Contoh artikel editorial untuk menguji kartu artikel, halaman baca, dan pengelolaan konten melalui panel admin.','## Mengapa dokumentasi penting?\n\nDokumentasi tempat membantu pembaca memahami konteks, perubahan, dan informasi yang tersedia tentang sebuah lokasi. Konten yang baik tidak hanya menarik, tetapi juga dapat ditelusuri sumbernya.\n\n## Elemen yang perlu disiapkan\n\n1. **Identitas tempat** — nama, alamat, wilayah, dan koordinat yang telah diverifikasi.\n2. **Deskripsi** — ringkasan yang jelas, tidak berlebihan, dan relevan.\n3. **Foto** — gunakan foto yang memiliki izin, keterangan, dan teks alternatif.\n4. **Sumber** — cantumkan referensi untuk klaim sejarah, kondisi, dan informasi kunjungan.\n5. **Pembaruan** — catat tanggal serta jenis perubahan agar pembaca memahami konteks waktunya.\n\n> Artikel ini merupakan konten dummy. Ganti dengan naskah editorial yang telah diperiksa sebelum produksi.','panduan','published','demo-media-volcano','Tim Editorial (Demo)','2026-12-03','DEMO Cara Menyusun Dokumentasi Tempat','Contoh artikel panduan untuk pratinjau Jendela Maps.');

INSERT INTO site_settings (key,value) VALUES
('hero_title','Jelajahi cerita dan tempat di sekitar Nusantara.'),
('hero_subtitle','Satu peta untuk mengenal ruang, budaya, dan perubahan.'),
('hero_intro','Jendela Maps menghubungkan direktori tempat, dokumentasi visual, dan cerita lokal. Konten yang tampil saat ini adalah data dummy untuk pratinjau desain dan alur pengelolaan.'),
('tagline','Peta, tempat, dan cerita yang terdokumentasi.'),
('description','Pratinjau Jendela Maps: direktori tempat, peta interaktif, dan dokumentasi editorial. Sebagian konten pada versi ini merupakan data simulasi.'),
('tile_1_title','Peta interaktif'),('tile_1_desc','Jelajahi titik-titik contoh di peta.'),
('tile_2_title','Warisan sejarah'),('tile_2_desc','Lihat contoh kategori bangunan dan sejarah.'),
('tile_3_title','Dokumentasi tempat'),('tile_3_desc','Telusuri profil dan catatan tempat.'),
('tile_4_title','Destinasi pilihan'),('tile_4_desc','Temukan contoh destinasi dan bentang alam.'),
('categories_title','Jelajahi menurut kategori'),('map_title','Peta contoh Nusantara'),
('featured_title','Tempat pilihan — data demo'),('history_title','Dokumentasi perubahan terbaru'),
('articles_title','Artikel & panduan — data demo'),
('footer_note','Pratinjau/demo: sebagian konten dan gambar merupakan simulasi, bukan informasi faktual lokasi.')
ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now');
