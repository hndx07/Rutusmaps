// Data pendakian gunung: satu sumber untuk formulir admin, impor Markdown, Pembuat Prompt, validasi server, dan halaman publik.
export const HIKE_CATEGORY = 'pendakian-gunung';
export const HIKE_CATEGORY_NAME = 'Pendakian gunung'; // sama dengan migrations/0006_pendakian.sql

// [kolom, label = penanda "@@ …" pada keluaran AI, batas karakter]
export const HIKE_FIELDS: [key: string, label: string, max: number][] = [
  ['hike_elevation', 'Ketinggian puncak (mdpl)', 10],
  ['hike_status', 'Status gunung & jalur', 500],
  ['hike_routes', 'Jalur pendakian', 4000],
  ['hike_points', 'Titik pendakian', 12000],
  ['hike_permit', 'Izin, biaya & kuota', 1000],
  ['hike_season', 'Musim pendakian', 500],
  ['hike_gear', 'Perlengkapan', 1500],
  ['hike_hazards', 'Bahaya & mitigasi', 1500],
  ['hike_emergency', 'Kontak darurat', 500],
];
export const HIKE_KEYS = HIKE_FIELDS.map(f => f[0]);

export const POINT_TYPES: Record<string, string> = { basecamp: 'Basecamp', pos: 'Pos', 'sumber-air': 'Sumber air', 'area-kemah': 'Area kemah', puncak: 'Puncak', bahaya: 'Titik rawan', lainnya: 'Lainnya' };
export const LEVELS = ['mudah', 'sedang', 'sulit', 'sangat sulit'];
export const ROUTE_FORMAT = 'Nama jalur | Basecamp & desa | Jarak sekali jalan (km) | Estimasi waktu naik | Kesulitan | Status atau catatan';
export const POINT_FORMAT = 'Nama jalur | Jenis | Nama titik | Lintang | Bujur | Ketinggian (mdpl) | Catatan';

export type HikeRoute = { name: string; basecamp: string; distance: string; duration: string; level: string; note: string };
export type HikePoint = { route: string; type: string; name: string; lat: number | null; lng: number | null; elevation: string; note: string };

const BLANK = /^[-–—]?$/;
const cell = (s: string | undefined) => { const v = (s || '').trim(); return BLANK.test(v) ? '' : v; };
// Baris → sel. Sel terakhir menampung sisa teks, jadi "|" di dalam catatan tidak menghilangkan isi.
const rows = (txt: unknown, n: number) => String(txt ?? '').split('\n').map((l, i) => ({ i: i + 1, l: l.trim().replace(/^[-*•]\s+/, '') })).filter(x => !BLANK.test(x.l))
  .map(({ i, l }) => { const a = l.split('|'); return { i, c: [...a.slice(0, n - 1), a.slice(n - 1).join('|')].map(cell) }; });

export function parseRoutes(txt: unknown): { rows: HikeRoute[]; errors: string[] } {
  const out: HikeRoute[] = [], errors: string[] = [];
  for (const { i, c } of rows(txt, 6)) {
    const [name, basecamp, distance, duration, level, note] = c;
    if (!name) { errors.push(`Jalur pendakian baris ${i}: nama jalur kosong.`); continue; }
    out.push({ name, basecamp, distance, duration, level, note });
  }
  return { rows: out, errors };
}

// Koordinat kosong ("-") boleh: titik tetap masuk daftar, tetapi tidak digambar di peta.
export function parsePoints(txt: unknown): { rows: HikePoint[]; errors: string[] } {
  const out: HikePoint[] = [], errors: string[] = [];
  for (const { i, c } of rows(txt, 7)) {
    const [route, rawType, name, la, lo, elevation, note] = c, at = `Titik pendakian baris ${i}`;
    const type = rawType.toLowerCase().replace(/\s+/g, '-');
    if (!name) { errors.push(`${at}: nama titik kosong. Format: ${POINT_FORMAT}`); continue; }
    if (!Object.hasOwn(POINT_TYPES, type)) { errors.push(`${at}: jenis "${rawType}" tidak dikenal. Pakai: ${Object.keys(POINT_TYPES).join(', ')}.`); continue; }
    if (!la !== !lo) { errors.push(`${at}: isi lintang dan bujur bersamaan, atau "-" pada keduanya.`); continue; }
    const lat = la ? Number(la) : null, lng = lo ? Number(lo) : null;
    if ((lat !== null && !(Math.abs(lat) <= 90)) || (lng !== null && !(Math.abs(lng) <= 180))) { errors.push(`${at}: koordinat harus angka desimal memakai titik, mis. -7.45300 | 110.44000.`); continue; }
    out.push({ route, type, name, lat, lng, elevation, note });
  }
  return { rows: out, errors };
}
export const hasHike = (p: Record<string, unknown>) => HIKE_KEYS.some(k => p[k] != null && String(p[k]).trim() !== '');
