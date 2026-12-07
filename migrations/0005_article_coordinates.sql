-- Koordinat artikel bersifat opsional; digunakan untuk menempatkan artikel di peta.
ALTER TABLE articles ADD COLUMN latitude REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90);
ALTER TABLE articles ADD COLUMN longitude REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180);
CREATE INDEX IF NOT EXISTS idx_articles_coordinates ON articles(status, latitude, longitude);
