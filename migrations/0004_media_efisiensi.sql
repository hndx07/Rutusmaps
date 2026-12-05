-- Efisiensi media: sidik jari berkas (tolak duplikat), penanda "sudah dioptimalkan", dan indeks pencarian.
-- sha256     = hash isi berkas yang tersimpan di R2.
-- src_sha256 = hash berkas persis seperti yang diterima server (sebelum dikonversi), agar unggahan ulang foto yang sama langsung dikenali.
-- optimized  = 1 bila berkas sudah dikecilkan (unggahan baru otomatis 1; berkas lama diproses lewat Admin → Media → Optimalkan).
-- Baris lama dibiarkan NULL/0 lalu diisi oleh tombol "Optimalkan & hitung hash" di Admin → Media.
ALTER TABLE media ADD COLUMN sha256 TEXT;
ALTER TABLE media ADD COLUMN src_sha256 TEXT;
ALTER TABLE media ADD COLUMN optimized INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_media_sha256 ON media(sha256);
CREATE INDEX idx_media_src_sha256 ON media(src_sha256);
