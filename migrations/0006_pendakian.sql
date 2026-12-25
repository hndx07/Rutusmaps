-- Peta pendakian gunung: kolom opsional pada tempat + kategori yang mengisi halaman /pendakian.
-- Hanya menambah kolom (data lama tidak berubah). Jalankan SEBELUM deploy: formulir Tempat langsung menulis kolom ini.
ALTER TABLE places ADD COLUMN hike_elevation INTEGER;   -- ketinggian puncak (mdpl)
ALTER TABLE places ADD COLUMN hike_status TEXT;         -- status gunung & jalur
ALTER TABLE places ADD COLUMN hike_routes TEXT;         -- satu baris per jalur, format di shared/hiking.ts
ALTER TABLE places ADD COLUMN hike_points TEXT;         -- satu baris per titik, format di shared/hiking.ts
ALTER TABLE places ADD COLUMN hike_permit TEXT;
ALTER TABLE places ADD COLUMN hike_season TEXT;
ALTER TABLE places ADD COLUMN hike_gear TEXT;
ALTER TABLE places ADD COLUMN hike_hazards TEXT;
ALTER TABLE places ADD COLUMN hike_emergency TEXT;
ALTER TABLE places ADD COLUMN hike_updated_at TEXT;

INSERT OR IGNORE INTO categories (id,name,slug,description) VALUES
  ('c-pendakian-gunung','Pendakian gunung','pendakian-gunung','Gunung dengan jalur pendakian: basecamp, pos, sumber air, area kemah, izin, dan keselamatan.');
