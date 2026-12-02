-- Jendela Maps — skema awal D1 (Tahap 1/3). Jalankan: npx wrangler d1 migrations apply jendela-maps --remote
-- Entitas utama = tempat; kategori = klasifikasi yang dapat berkembang (tidak ada tabel per jenis destinasi).
PRAGMA foreign_keys = ON;

CREATE TABLE regions (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('provinsi','kabupaten','kota','kecamatan')),
  parent_id TEXT REFERENCES regions(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_regions_parent ON regions(parent_id);

CREATE TABLE categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT,
  parent_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE media (
  id TEXT PRIMARY KEY, r2_key TEXT NOT NULL UNIQUE, mime_type TEXT NOT NULL,
  width INTEGER, height INTEGER, size INTEGER,
  alt_text TEXT, caption TEXT, credit TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sources (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, publisher TEXT, url TEXT,
  source_type TEXT NOT NULL DEFAULT 'lainnya' CHECK (source_type IN ('buku','jurnal','berita','situs-resmi','arsip','wawancara','pengamatan-lapangan','lainnya')),
  accessed_at TEXT, notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE places (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  summary TEXT, description TEXT, address TEXT,
  region_id TEXT REFERENCES regions(id) ON DELETE SET NULL,
  latitude REAL CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  longitude REAL CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','published','archived')),
  cover_media_id TEXT REFERENCES media(id) ON DELETE SET NULL,
  seo_title TEXT, seo_description TEXT,
  verified_at TEXT,
  -- informasi kunjungan: opsional, wajib bertanggal pembaruan bila diisi
  featured INTEGER NOT NULL DEFAULT 0,                  -- pilihan editor di beranda
  visit_hours TEXT, visit_ticket TEXT, visit_access TEXT, visit_facilities TEXT, visit_contact TEXT, visit_updated_at TEXT,
  created_by TEXT, published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_places_status ON places(status, updated_at);
CREATE INDEX idx_places_region ON places(region_id);

CREATE TABLE place_categories (
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (place_id, category_id)
);
CREATE INDEX idx_pc_category ON place_categories(category_id);

CREATE TABLE place_media ( -- galeri tempat (ekstensi dari rancangan: dokumen meminta "galeri")
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (place_id, media_id)
);

CREATE TABLE place_sources ( -- sumber/rujukan profil tempat (klaim wajib dapat ditelusuri)
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  PRIMARY KEY (place_id, source_id)
);

-- Dokumentasi tahunan: entitas TERPISAH (banyak catatan per tempat, bahkan pada tahun yang sama).
CREATE TABLE place_history (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 1000 AND 2200),
  documented_at TEXT,                                   -- YYYY | YYYY-MM | YYYY-MM-DD, sesuai date_precision
  date_precision TEXT NOT NULL DEFAULT 'year' CHECK (date_precision IN ('year','month','day')),
  title TEXT NOT NULL, description TEXT,
  change_type TEXT NOT NULL DEFAULT 'lainnya' CHECK (change_type IN ('fasilitas','akses','kondisi-fisik','fungsi','konservasi','lingkungan','lainnya')),
  source_id TEXT REFERENCES sources(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','published','archived')),
  correction_note TEXT,                                 -- catatan koreksi yang tampil publik
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_history_place ON place_history(place_id, year);

CREATE TABLE history_media (
  history_id TEXT NOT NULL REFERENCES place_history(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  comparison_group TEXT,                                -- foto dengan grup sama dibandingkan (before-after)
  PRIMARY KEY (history_id, media_id)
);

CREATE TABLE articles (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  excerpt TEXT, body TEXT,
  article_type TEXT NOT NULL DEFAULT 'tematik' CHECK (article_type IN ('sejarah','cerita-lokal','ulasan','panduan','tematik')),
  cover_media_id TEXT REFERENCES media(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','published','archived')),
  author_id TEXT, author_name TEXT, published_at TEXT,
  seo_title TEXT, seo_description TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_articles_status ON articles(status, published_at);

CREATE TABLE article_places (
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, place_id)
);

CREATE TABLE site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));

-- Jejak audit editorial. metadata = ringkasan perubahan (nama kolom + nilai lama/baru yang dipotong), bukan isi penuh.
CREATE TABLE activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT, actor_email TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT,
  result TEXT NOT NULL DEFAULT 'success', metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_logs_created ON activity_logs(created_at);

-- ===== Analytics (agregat; tanpa IP mentah, tanpa fingerprint) =====
CREATE TABLE analytics_daily (
  date TEXT NOT NULL, page_path TEXT NOT NULL, source_category TEXT NOT NULL, device_category TEXT NOT NULL, country_code TEXT NOT NULL,
  page_views INTEGER NOT NULL DEFAULT 0, visitors_estimate INTEGER NOT NULL DEFAULT 0, sessions INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (date, page_path, source_category, device_category, country_code)
);
CREATE INDEX idx_ad_path ON analytics_daily(page_path, date);
-- Total harian yang SUDAH dideduplikasi lintas halaman (jumlah baris analytics_daily tidak boleh dijumlahkan untuk visitors/sessions).
CREATE TABLE analytics_totals (
  date TEXT PRIMARY KEY, visitors INTEGER NOT NULL DEFAULT 0, sessions INTEGER NOT NULL DEFAULT 0, page_views INTEGER NOT NULL DEFAULT 0,
  bounces INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0
);
-- Catatan: kolom sessions di analytics_daily = sesi yang DIMULAI pada halaman tsb (entrance), agar jumlahnya tidak ganda.
-- Tabel dedup SEMENTARA (retensi ±2 hari, dibersihkan cron). Hanya hash acak per hari, tidak bisa dilacak lintas hari.
CREATE TABLE analytics_visitors (date TEXT NOT NULL, vid_hash TEXT NOT NULL, PRIMARY KEY (date, vid_hash));
CREATE TABLE analytics_sessions (
  date TEXT NOT NULL, sid_hash TEXT NOT NULL, pv INTEGER NOT NULL DEFAULT 1, last_ts INTEGER NOT NULL,
  PRIMARY KEY (date, sid_hash)
);
CREATE TABLE analytics_page_seen (date TEXT NOT NULL, page_path TEXT NOT NULL, vid_hash TEXT NOT NULL, PRIMARY KEY (date, page_path, vid_hash));

-- ===== Data awal (konfigurasi taksonomi, bukan konten tempat) =====
INSERT INTO categories (id,name,slug,description) VALUES
  ('c-wisata-alam','Wisata alam','wisata-alam','Pantai, gunung, danau, air terjun, dan bentang alam yang dikunjungi wisatawan.'),
  ('c-wisata-buatan','Wisata buatan','wisata-buatan','Taman, kawasan rekreasi, dan atraksi yang dibangun untuk dikunjungi.'),
  ('c-situs-sejarah','Situs sejarah','situs-sejarah','Lokasi peristiwa atau peninggalan sejarah.'),
  ('c-bangunan-bersejarah','Bangunan bersejarah','bangunan-bersejarah','Bangunan yang memiliki nilai sejarah atau arsitektural.'),
  ('c-warisan-budaya','Warisan budaya','warisan-budaya','Tempat yang terkait tradisi, seni, dan warisan budaya.'),
  ('c-desa-adat','Desa adat','desa-adat','Permukiman dengan tatanan adat yang masih hidup.'),
  ('c-museum','Museum','museum','Museum dan galeri koleksi.'),
  ('c-situs-arkeologi','Situs arkeologi','situs-arkeologi','Candi, prasasti, dan temuan arkeologis.'),
  ('c-tempat-unik','Tempat unik','tempat-unik','Tempat dengan keunikan yang sulit dikelompokkan.'),
  ('c-arsitektur-dan-landmark','Arsitektur dan landmark','arsitektur-dan-landmark','Penanda kota dan karya arsitektur yang menonjol.'),
  ('c-ruang-publik','Ruang publik','ruang-publik','Alun-alun, taman kota, dan ruang bersama.'),
  ('c-kawasan-kuliner','Kawasan kuliner','kawasan-kuliner','Kawasan yang dikenal karena kulinernya.'),
  ('c-pusat-ekonomi-lokal','Pusat ekonomi lokal','pusat-ekonomi-lokal','Pasar tradisional dan sentra ekonomi lokal.'),
  ('c-kawasan-konservasi','Kawasan konservasi','kawasan-konservasi','Taman nasional, cagar alam, dan kawasan lindung.'),
  ('c-lokasi-lingkungan-dan-edukasi','Lokasi lingkungan dan edukasi','lokasi-lingkungan-dan-edukasi','Tempat belajar tentang lingkungan dan pengetahuan.');

INSERT INTO regions (id,name,slug,type) VALUES
  ('r-aceh','Aceh','aceh','provinsi'),
  ('r-sumatera-utara','Sumatera Utara','sumatera-utara','provinsi'),
  ('r-sumatera-barat','Sumatera Barat','sumatera-barat','provinsi'),
  ('r-riau','Riau','riau','provinsi'),
  ('r-kepulauan-riau','Kepulauan Riau','kepulauan-riau','provinsi'),
  ('r-jambi','Jambi','jambi','provinsi'),
  ('r-sumatera-selatan','Sumatera Selatan','sumatera-selatan','provinsi'),
  ('r-kepulauan-bangka-belitung','Kepulauan Bangka Belitung','kepulauan-bangka-belitung','provinsi'),
  ('r-bengkulu','Bengkulu','bengkulu','provinsi'),
  ('r-lampung','Lampung','lampung','provinsi'),
  ('r-dki-jakarta','DKI Jakarta','dki-jakarta','provinsi'),
  ('r-banten','Banten','banten','provinsi'),
  ('r-jawa-barat','Jawa Barat','jawa-barat','provinsi'),
  ('r-jawa-tengah','Jawa Tengah','jawa-tengah','provinsi'),
  ('r-di-yogyakarta','DI Yogyakarta','di-yogyakarta','provinsi'),
  ('r-jawa-timur','Jawa Timur','jawa-timur','provinsi'),
  ('r-bali','Bali','bali','provinsi'),
  ('r-nusa-tenggara-barat','Nusa Tenggara Barat','nusa-tenggara-barat','provinsi'),
  ('r-nusa-tenggara-timur','Nusa Tenggara Timur','nusa-tenggara-timur','provinsi'),
  ('r-kalimantan-barat','Kalimantan Barat','kalimantan-barat','provinsi'),
  ('r-kalimantan-tengah','Kalimantan Tengah','kalimantan-tengah','provinsi'),
  ('r-kalimantan-selatan','Kalimantan Selatan','kalimantan-selatan','provinsi'),
  ('r-kalimantan-timur','Kalimantan Timur','kalimantan-timur','provinsi'),
  ('r-kalimantan-utara','Kalimantan Utara','kalimantan-utara','provinsi'),
  ('r-sulawesi-utara','Sulawesi Utara','sulawesi-utara','provinsi'),
  ('r-gorontalo','Gorontalo','gorontalo','provinsi'),
  ('r-sulawesi-tengah','Sulawesi Tengah','sulawesi-tengah','provinsi'),
  ('r-sulawesi-barat','Sulawesi Barat','sulawesi-barat','provinsi'),
  ('r-sulawesi-selatan','Sulawesi Selatan','sulawesi-selatan','provinsi'),
  ('r-sulawesi-tenggara','Sulawesi Tenggara','sulawesi-tenggara','provinsi'),
  ('r-maluku','Maluku','maluku','provinsi'),
  ('r-maluku-utara','Maluku Utara','maluku-utara','provinsi'),
  ('r-papua','Papua','papua','provinsi'),
  ('r-papua-barat','Papua Barat','papua-barat','provinsi'),
  ('r-papua-barat-daya','Papua Barat Daya','papua-barat-daya','provinsi'),
  ('r-papua-selatan','Papua Selatan','papua-selatan','provinsi'),
  ('r-papua-tengah','Papua Tengah','papua-tengah','provinsi'),
  ('r-papua-pegunungan','Papua Pegunungan','papua-pegunungan','provinsi');
