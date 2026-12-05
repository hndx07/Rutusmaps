// URL gambar ramah SEO: /media/uploads/<uuid>/<slug-dari-alt>.<ext>
// Kunci R2 tetap uploads/<uuid>.<ext>; segmen slug hanya hiasan untuk mesin pencari dan diabaikan server (lihat media() di worker/index.ts).
// URL lama /media/uploads/<uuid>.<ext> tetap berfungsi. Tanpa teks alt, URL jatuh kembali ke bentuk lama.
import { slugify } from './jm';
const KEY = /^uploads\/([0-9a-f-]{36})\.(png|jpg|webp|gif)$/;
export function mediaSlug(text?: string | null): string {
  let s = slugify(String(text ?? ''));
  if (s.length > 60) { s = s.slice(0, 60); const i = s.lastIndexOf('-'); if (i > 20) s = s.slice(0, i); } // potong di batas kata
  return s.replace(/-+$/, '');
}
export function mediaPath(key: string, name?: string | null): string {
  const m = KEY.exec(key), s = mediaSlug(name);
  return m && s ? `/media/uploads/${m[1]}/${s}.${m[2]}` : `/media/${key}`;
}
