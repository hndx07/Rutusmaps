// Header keamanan untuk SEMUA respons Worker (API, halaman SSR, media, dan aset statis dari ASSETS).
// Daftar domain di CSP mengikuti yang benar-benar dipakai: Turnstile, Google Fonts, Cloudflare Web Analytics.
// Tingkat perlindungan disetarakan dengan (dan di beberapa bagian melampaui) proyek Muhiba:
// CSP + upgrade-insecure-requests, X-Frame-Options, HSTS, COOP, CORP (API & admin), Permissions-Policy diperluas,
// CSP super-ketat khusus /api/*, dan Cache-Control: no-store untuk halaman admin & API.
// Peta (MapLibre): memerlukan worker blob:, serta origin penyedia tile/glyph/sprite. Origin diambil dari MAP_STYLE_URL dan MAP_ALLOWED_ORIGINS (opsional).
const cspFor = (mapOrigins: string, strictStyle = false): string => (strictStyle ? CSP_BASE.replace(STYLE_LOOSE, STYLE_STRICT) : CSP_BASE).replace("img-src 'self' data: blob:", `img-src 'self' data: blob:${mapOrigins}`).replace("connect-src 'self' https://cloudflareinsights.com", `connect-src 'self' https://cloudflareinsights.com${mapOrigins}`);
// Halaman publik SSR Jendela Maps (ditandai X-Jm-Csp: strict oleh worker/jm/public.ts) tidak memakai <style> inline maupun
// atribut style=: semua gaya ada di /jm.css, /jm-embed.css, /jm-map.css, dan efek JS memakai CSSOM (el.style.x) yang tidak
// dibatasi CSP. Jadi 'unsafe-inline' dibuang di halaman itu (temuan PASIF-01). Landing React lama & portal tetap memakai
// kebijakan longgar karena Loader.tsx menyisipkan <style>.
const STYLE_LOOSE = "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com";
const STYLE_STRICT = "style-src 'self' https://fonts.googleapis.com";
const CSP_BASE = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // 'unsafe-inline': React memakai atribut style
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://cdn.simpleicons.org",
  "connect-src 'self' https://cloudflareinsights.com",
  // Video tersemat (shared/embed.ts): hanya tiga origin ini; iframe baru dibuat setelah pengunjung menekan tombol putar (public/jm-embed.js).
  "frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://www.tiktok.com https://www.instagram.com",
  "worker-src 'self' blob:",
  "child-src blob:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

// Halaman dengan slot iklan AdSense. Google hanya mendukung CSP ketat (nonce + 'strict-dynamic') karena daftar domain iklan berubah-ubah
// (lihat support.google.com/adsense/answer/16283098). Dengan 'strict-dynamic', hanya skrip bernonce (dan yang dimuatnya) yang jalan:
// semua <script> di halaman itu diberi nonce oleh worker/jm/views.ts. Gambar/frame/koneksi dilonggarkan ke https: karena iklan
// dimuat dari banyak domain. Kelonggaran ini HANYA dipakai pada halaman artikel yang benar-benar menampilkan slot iklan.
const adsCsp = (nonce: string): string => [
  "default-src 'self'",
  `script-src 'nonce-${nonce}' 'unsafe-inline' 'unsafe-eval' 'strict-dynamic' https: http:`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https:",
  'frame-src https:',
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

// Respons JSON/API tidak pernah perlu memuat sumber daya apa pun.
const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

// Mikrofon hanya dibuka untuk halaman publik (fitur suara chatbot) dan hanya untuk origin sendiri; API dan panel admin tetap menutupnya.
const PERMISSION_BASE = [
  'accelerometer=()', 'autoplay=()', 'bluetooth=()', 'camera=()', 'display-capture=()', 'geolocation=()', 'gyroscope=()',
  'magnetometer=()', 'midi=()', 'payment=()', 'publickey-credentials-get=()', 'serial=()', 'usb=()', 'xr-spatial-tracking=()',
];
const PERMISSIONS_PUBLIC = [...PERMISSION_BASE, 'microphone=(self)'].join(', ');
const PERMISSIONS_LOCKED = [...PERMISSION_BASE, 'microphone=()'].join(', ');

// reportOnly = true: CSP hanya dilaporkan di konsol browser (tidak memblokir). Dipakai untuk uji pertama setelah deploy.
export function secure(r: Response, reportOnly: boolean, pathname = '/', mapSources: (string | undefined)[] = []): Response {
  const mapOrigins = [...new Set(mapSources.flatMap(x => (x || '').split(/[\s,]+/)).map(u => { try { const o = new URL(u); return o.protocol === 'https:' ? o.origin : ''; } catch { return ''; } }).filter(Boolean))].map(o => ' ' + o).join('');
  // Respons pengalihan 101/WebSocket tidak boleh dibungkus ulang.
  if (r.status === 101) return r;
  const h = new Headers(r.headers);
  const isApi = /^\/api(\/|$)/i.test(pathname), isAdmin = /^\/admin(\/|$)/i.test(pathname);
  const cspName = reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy';
  // Nonce dari halaman beriklan: dibuang dari respons dan hanya dipakai bila bentuknya aman (mencegah injeksi header).
  const nonce = h.get('X-Jm-Nonce') || ''; h.delete('X-Jm-Nonce');
  const strictStyle = h.get('X-Jm-Csp') === 'strict'; h.delete('X-Jm-Csp');
  h.set(cspName, isApi ? API_CSP : /^[A-Za-z0-9_-]{16,64}$/.test(nonce) ? adsCsp(nonce) : cspFor(mapOrigins, strictStyle));
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', isApi || isAdmin ? 'no-referrer' : 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', isApi || isAdmin ? PERMISSIONS_LOCKED : PERMISSIONS_PUBLIC);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('X-Permitted-Cross-Domain-Policies', 'none');
  h.set('X-DNS-Prefetch-Control', 'off');
  h.set('Origin-Agent-Cluster', '?1');
  // API & panel admin: tidak boleh dibaca situs lain dan tidak boleh disimpan di cache bersama/peramban.
  if (isApi || isAdmin) { h.set('Cross-Origin-Resource-Policy', 'same-origin'); h.set('X-Robots-Tag', 'noindex, nofollow, noarchive'); }
  if (isApi && !h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
  if (isAdmin && (h.get('Content-Type') || '').includes('text/html')) h.set('Cache-Control', 'no-store');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
