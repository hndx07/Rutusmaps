// Validasi & normalisasi tautan video (YouTube, TikTok, Instagram). Dipakai Worker (render Markdown) dan panel admin (tombol Video).
// Prinsip keamanan: URL dari editor TIDAK PERNAH dipakai sebagai src. Hanya ID hasil regex ketat yang diambil,
// lalu URL embed dan URL tonton dibangun ulang dari templat tetap. Host dicocokkan persis (bukan akhiran), wajib https,
// tanpa kredensial/port, tanpa spasi atau karakter pemecah atribut.
export type EmbedProvider = 'youtube' | 'tiktok' | 'instagram';
export type Embed = {
  provider: EmbedProvider;
  ref: string;               // youtube: ID 11 karakter · tiktok: ID angka · instagram: "p|reel|tv/KODE"
  kind: 'wide' | 'tall';     // rasio tampilan: 16:9 atau vertikal
  watch: string;             // URL kanonis untuk tautan "Buka di …"
  label: string;             // nama tampilan penyedia
};
export const EMBED_LABEL: Record<EmbedProvider, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const TT_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
const IG_HOSTS = new Set(['instagram.com', 'www.instagram.com']);
export const REF_RE: Record<EmbedProvider, RegExp> = {
  youtube: /^[A-Za-z0-9_-]{11}$/,
  tiktok: /^\d{8,25}$/,
  instagram: /^(?:p|reel|tv)\/[A-Za-z0-9_-]{5,30}$/,
};
const TT_USER = /^@[A-Za-z0-9._]{1,40}$/;
const IG_TYPES: Record<string, string> = { p: 'p', reel: 'reel', reels: 'reel', tv: 'tv' };

export function parseEmbed(input: unknown): Embed | null {
  const s = String(input ?? '').trim();
  if (!s || s.length > 300 || /[\s<>"'`\\]/.test(s)) return null;
  let u: URL; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase(), seg = u.pathname.split('/').filter(Boolean);

  if (YT_HOSTS.has(h)) {
    let id = '', tall = false;
    if (h === 'youtu.be') id = seg[0] || '';
    else if (seg[0] === 'watch') id = u.searchParams.get('v') || '';
    else if (seg[0] === 'shorts') { id = seg[1] || ''; tall = true; }
    else if (['embed', 'live', 'v'].includes(seg[0] || '')) id = seg[1] || '';
    if (!REF_RE.youtube.test(id)) return null;
    return { provider: 'youtube', ref: id, kind: tall ? 'tall' : 'wide', watch: tall ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`, label: 'YouTube' };
  }
  if (TT_HOSTS.has(h)) {
    // Hanya bentuk panjang @pengguna/video/ID. Tautan pendek (vm.tiktok.com, /t/…) tidak bisa dipastikan tujuannya tanpa mengikuti pengalihan, jadi ditolak.
    if (seg.length === 3 && TT_USER.test(seg[0]) && seg[1] === 'video' && REF_RE.tiktok.test(seg[2]))
      return { provider: 'tiktok', ref: seg[2], kind: 'tall', watch: `https://www.tiktok.com/${seg[0]}/video/${seg[2]}`, label: 'TikTok' };
    return null;
  }
  if (IG_HOSTS.has(h)) {
    let t = '', code = '';
    if (IG_TYPES[seg[0] || '']) { t = IG_TYPES[seg[0]]; code = seg[1] || ''; }
    else if (seg.length >= 3 && IG_TYPES[seg[1]]) { t = IG_TYPES[seg[1]]; code = seg[2]; } // /namaakun/p/KODE/
    const ref = `${t}/${code}`;
    if (!t || !REF_RE.instagram.test(ref)) return null;
    return { provider: 'instagram', ref, kind: 'tall', watch: `https://www.instagram.com/${ref}/`, label: 'Instagram' };
  }
  return null;
}
