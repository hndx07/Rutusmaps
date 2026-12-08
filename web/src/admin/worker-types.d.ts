// Bundel admin mengimpor renderMd dari worker/jm/util.ts (agar pratinjau memakai renderer yang sama dengan situs publik).
// Berkas itu menyebut tipe Cloudflare di antarmuka JmEnv; tipe tersebut tidak dimuat di tsconfig web, jadi dibuat longgar di sini.
declare type D1Database = any;
declare type R2Bucket = any;
