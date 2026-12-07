// Tautan media sosial footer Jendela Maps: satu sumber untuk validasi (Admin → Pengaturan, di server) dan tampilan (footer halaman Worker).
// Hanya https ke domain resmi tiap platform; admin boleh mengisi URL lengkap atau cukup @nama.
export type SocialKey = 'youtube' | 'tiktok' | 'instagram' | 'facebook';
export type Social = { key: SocialKey; label: string; hosts: string[]; base: string; svg: string };

const FILL = 'viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"';
const LINE = 'viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

export const SOCIALS: Social[] = [
  { key: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'], base: 'https://www.youtube.com/@',
    svg: `<svg ${FILL}><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z"/></svg>` },
  { key: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'], base: 'https://www.tiktok.com/@',
    svg: `<svg ${FILL}><path d="M16.6 2h-3.2v12.4a2.8 2.8 0 1 1-2-2.7V8.4a6 6 0 1 0 5.2 5.9V8.6a7.4 7.4 0 0 0 4.2 1.3V6.7a4.3 4.3 0 0 1-4.2-4.7z"/></svg>` },
  { key: 'instagram', label: 'Instagram', hosts: ['instagram.com'], base: 'https://www.instagram.com/',
    svg: `<svg ${LINE}><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r=".6"/></svg>` },
  { key: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com', 'fb.me'], base: 'https://www.facebook.com/',
    svg: `<svg ${FILL}><path d="M13.5 21v-7.8h2.6l.4-3h-3V8.3c0-.9.3-1.5 1.5-1.5h1.6V4.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21z"/></svg>` },
];

// '' = kosong; null = tidak valid; selain itu URL https yang sudah dinormalisasi.
export function normSocial(key: string, raw: unknown): string | null {
  const s = SOCIALS.find(x => x.key === key), t = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return null;
  if (!t) return '';
  let url = t;
  if (/^@?[A-Za-z0-9._-]{1,60}$/.test(t)) url = s.base + t.replace(/^@/, '');
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) url = 'https://' + t;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol === 'http:') u.protocol = 'https:';
  const h = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (u.protocol !== 'https:' || u.username || u.password || !s.hosts.some(d => h === d || h.endsWith('.' + d))) return null;
  const out = u.toString();
  return out.length <= 300 ? out : null;
}
