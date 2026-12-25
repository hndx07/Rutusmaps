// Mengurai keluaran AI berpenanda "@@ Nama Kolom" menjadi nilai kolom formulir admin.
// Label harus sama dengan keluaran Pembuat Prompt (PromptTool.tsx). Murni sisi-klien: hanya mengisi formulir, tidak menyimpan.
import { HIKE_FIELDS } from '../../../shared/hiking';
type Spec = Record<string, [key: string, max: number]>;
const COMMON: Spec = { 'judul seo': ['seo_title', 120], 'deskripsi seo': ['seo_description', 300], 'teks alternatif sampul': ['cover_alt', 300] };
export const MD_IMPORT: Record<string, Spec> = {
  places: { ...COMMON, judul: ['title', 160], slug: ['slug', 80], ringkasan: ['summary', 400], deskripsi: ['description', 40000],
    alamat: ['address', 500], lintang: ['latitude', 30], bujur: ['longitude', 30],
    'jam buka': ['visit_hours', 300], tiket: ['visit_ticket', 300], akses: ['visit_access', 500], fasilitas: ['visit_facilities', 500], kontak: ['visit_contact', 300],
    ...Object.fromEntries(HIKE_FIELDS.map(([k, l, max]) => [l.toLowerCase(), [k, max] as [string, number]])) },
  place_history: { judul: ['title', 200], deskripsi: ['description', 20000], 'catatan koreksi': ['correction_note', 500] },
  articles: { ...COMMON, judul: ['title', 200], slug: ['slug', 80], 'kutipan singkat': ['excerpt', 300], isi: ['body', 100000], lintang: ['latitude', 30], bujur: ['longitude', 30], penulis: ['author_name', 160], 'jenis artikel': ['article_type', 40] },
};

// Relasi diimpor berdasarkan nama yang sudah ada di CMS, bukan ID yang dibuat AI.
const RELATIONS: Record<string, Record<string, { key: string; source: string; many: boolean }>> = {
  places: { wilayah: { key: 'region_id', source: 'regions', many: false }, kategori: { key: 'category_ids', source: 'categories', many: true }, 'sumber / referensi profil': { key: 'source_ids', source: 'sources', many: true } },
  articles: { 'tempat terkait': { key: 'place_ids', source: 'places', many: true } },
};
export type Imported = { fill: Record<string, any>; labels: Record<string, string>; unknown: string[]; over: string[]; review: string[]; report: string };
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function parseMd(tab: string, raw: string, refs: Record<string, Array<Record<string, any>>> = {}): Imported {
  const spec = MD_IMPORT[tab] || {}, relations = RELATIONS[tab] || {}, out: Imported = { fill: {}, labels: {}, unknown: [], over: [], review: [], report: '' };
  let lines = raw.replace(/\r/g, '').split('\n');
  // buang pagar kode terluar (```markdown … ```) bila AI membungkus keluaran
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length > 1 && /^```/.test(lines[0].trim()) && /^```\s*$/.test(lines[lines.length - 1])) lines = lines.slice(1, -1);
  let label: string | null = null, buf: string[] = [];
  const flush = () => {
    if (label === null) return;
    const val = buf.join('\n').trim(), normalized = norm(label), relation = relations[normalized], hit = spec[normalized];
    if (normalized === 'laporan verifikasi') { if (val && val !== '-') out.report = val; return; } // bukan kolom formulir: hanya untuk dibaca admin
    if (!val || val === '-') return; // "-" = kolom sengaja kosong
    if (relation) {
      const rows = refs[relation.source] || [];
      const names = val.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
      const matched: string[] = [];
      const missing: string[] = [];
      for (const name of names) {
        const row = rows.find(r => norm(String(r.name || r.title || '')) === norm(name));
        if (row?.id && !matched.includes(String(row.id))) matched.push(String(row.id));
        else if (!row) missing.push(name);
      }
      if (matched.length) { out.fill[relation.key] = relation.many ? matched : matched[0]; out.labels[relation.key] = label; }
      if (missing.length) out.unknown.push(`${label}: ${missing.join(', ')} (nama tidak ditemukan di CMS)`);
      return;
    }
    if (!hit) { out.unknown.push(label); return; }
    const [key, max] = hit;
    if (key === 'hike_elevation') { // kolom angka: "2.930 mdpl" → 2930
      const n = /\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+/.exec(val);
      if (n) { out.fill[key] = n[0].replace(/\D/g, ''); out.labels[key] = label; }
      if (!n || /\[PERLU VERIFIKASI/i.test(val)) out.review.push(label);
      return;
    }
    out.fill[key] = val; out.labels[key] = label;
    if (val.length > max) out.over.push(`${label} (${val.length}/${max})`);
    if (/\[PERLU VERIFIKASI/i.test(val)) out.review.push(label);
  };
  for (const l of lines) {
    const m = /^@@\s*(.+?)\s*$/.exec(l);
    if (m) { flush(); label = m[1]; buf = []; } else if (label !== null) buf.push(l);
  }
  flush();
  return out;
}
