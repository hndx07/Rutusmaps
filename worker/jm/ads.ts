// Iklan Google AdSense (opsional). Aktif HANYA bila ID penayang diisi di Admin → Pengaturan → Iklan.
// Prinsip: slot berlabel "Iklan" dengan tinggi tetap (tidak menggeser halaman), hanya di isi artikel yang cukup panjang;
// beranda, hero, header, direktori, dan peta tidak pernah memuat iklan. Skrip iklan baru dimuat setelah pengunjung menyetujui (public/jm-ads.js).
import { esc } from './util';
import type { MdBlock } from './util';

export type AdCfg = { client: string; mid?: string; end?: string };
export const ADS_KEYS = ['adsense_client', 'adsense_slot_tengah', 'adsense_slot_akhir'];
export const CLIENT_RE = /^ca-pub-\d{10,20}$/, SLOT_RE = /^\d{6,20}$/;
// ID sertifikasi Google yang baku untuk baris ads.txt AdSense.
export const ADS_TXT_CERT = 'f08c47fec0942fa0';

export function adConfig(ads: Record<string, string> | undefined): AdCfg | null {
  const client = (ads?.adsense_client || '').trim(), mid = (ads?.adsense_slot_tengah || '').trim(), end = (ads?.adsense_slot_akhir || '').trim();
  if (!CLIENT_RE.test(client)) return null;
  const m = SLOT_RE.test(mid) ? mid : undefined, e = SLOT_RE.test(end) ? end : undefined;
  return { client, mid: m || e, end: e || m };
}
export const adsTxt = (cfg: AdCfg) => `google.com, pub-${cfg.client.slice(7)}, DIRECT, ${ADS_TXT_CERT}\n`;

// Nonce acak per respons untuk CSP ketat yang disyaratkan AdSense.
export const nonce = (): string => { const b = new Uint8Array(18); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_'); };

const slot = (cfg: AdCfg, pos: 'tengah' | 'akhir') => {
  const id = pos === 'tengah' ? cfg.mid : cfg.end; if (!id) return '';
  return `<aside class="ad" aria-label="Iklan" data-pos="${pos}"><small>Iklan</small><ins class="adsbygoogle" data-ad-client="${esc(cfg.client)}" data-ad-slot="${esc(id)}" data-ad-format="auto" data-full-width-responsive="true"></ins></aside>`;
};

export const MIN_WORDS = 300, WORDS_PER_SLOT = 600, MAX_SLOTS = 4;
// Aturan penempatan (per artikel):
//  • < 300 kata: tanpa iklan (halaman tipis tidak layak beriklan).
//  • Total slot = 1 + kata/600, maksimal 4. Satu slot = hanya di akhir artikel; dua atau lebih = satu slot di tengah
//    (setelah paragraf ke-3), slot tengah berikutnya tiap ±600 kata, dan satu slot di akhir.
//  • Slot hanya diselipkan sesudah paragraf biasa, tidak di antara judul dan isinya, dan tidak di ±250 kata terakhir.
export function placeAds(blocks: MdBlock[], words: number, cfg: AdCfg | null): { html: string; slots: number } {
  const join = (xs: string[]) => xs.join('\n');
  if (!cfg || (!cfg.mid && !cfg.end) || words < MIN_WORDS) return { html: join(blocks.map(b => b.html)), slots: 0 };
  const total = Math.min(MAX_SLOTS, 1 + Math.floor(words / WORDS_PER_SLOT)), mids = Math.max(0, total - 1);
  const out: string[] = []; let paras = 0, since = 0, placed = 0, seen = 0;
  blocks.forEach((b, i) => {
    out.push(b.html); seen += b.words; since += b.words; if (b.kind === 'p') paras++;
    const next = blocks[i + 1], remaining = words - seen;
    if (placed >= mids || b.kind !== 'p' || !next || next.kind === 'fig' || remaining < 250) return;
    if (placed === 0 ? paras === 3 : since >= WORDS_PER_SLOT) { const s = slot(cfg, 'tengah'); if (s) { out.push(s); placed++; since = 0; } }
  });
  const end = slot(cfg, 'akhir'); if (end) { out.push(end); placed++; }
  return { html: join(out), slots: placed };
}
