// Mengurai keluaran AI berpenanda "@@ Nama Kolom" menjadi nilai kolom formulir admin.
// Label harus sama dengan keluaran Pembuat Prompt (PromptTool.tsx). Murni sisi-klien: hanya mengisi formulir, tidak menyimpan.
type Spec = Record<string, [key: string, max: number]>;
const COMMON: Spec = { 'judul seo': ['seo_title', 120], 'deskripsi seo': ['seo_description', 300], 'teks alternatif sampul': ['cover_alt', 300] };
export const MD_IMPORT: Record<string, Spec> = {
  places: { ...COMMON, judul: ['title', 160], slug: ['slug', 80], ringkasan: ['summary', 400], deskripsi: ['description', 40000],
    'jam buka': ['visit_hours', 300], tiket: ['visit_ticket', 300], akses: ['visit_access', 500], fasilitas: ['visit_facilities', 500], kontak: ['visit_contact', 300], lintang: ['latitude', 20], bujur: ['longitude', 20] },
  place_history: { judul: ['title', 200], deskripsi: ['description', 20000], 'catatan koreksi': ['correction_note', 500] },
  articles: { ...COMMON, judul: ['title', 200], slug: ['slug', 80], 'kutipan singkat': ['excerpt', 300], isi: ['body', 100000] },
};
export type Imported = { fill: Record<string, string>; labels: Record<string, string>; unknown: string[]; over: string[]; review: string[]; report: string };
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function parseMd(tab: string, raw: string): Imported {
  const spec = MD_IMPORT[tab] || {}, out: Imported = { fill: {}, labels: {}, unknown: [], over: [], review: [], report: '' };
  let lines = raw.replace(/\r/g, '').split('\n');
  // buang pagar kode terluar (```markdown … ```) bila AI membungkus keluaran
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length > 1 && /^```/.test(lines[0].trim()) && /^```\s*$/.test(lines[lines.length - 1])) lines = lines.slice(1, -1);
  let label: string | null = null, buf: string[] = [];
  const flush = () => {
    if (label === null) return;
    const val = buf.join('\n').trim(), hit = spec[norm(label)];
    if (norm(label) === 'laporan verifikasi') { if (val && val !== '-') out.report = val; return; } // bukan kolom formulir: hanya untuk dibaca admin
    if (!hit) { out.unknown.push(label); return; }
    if (!val || val === '-') return; // "-" = kolom sengaja kosong
    const [key, max] = hit;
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
