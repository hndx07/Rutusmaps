import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CONTACT, contactLinks, CONTACT_ICON, KATALOG_PDF } from '../../shared/siteFacts';
import WorldWalk from './WorldWalk';
// Kanvas Swarm (dekoratif, di bawah layar) dipisah dari bundel utama; Suspense fallback null karena kotak .art sudah punya ukuran dari CSS.
const Swarm = lazy(() => import('./Swarm'));
import Defer from './Defer';
import Deck from './Deck';
import { useDragScroll } from './useDragScroll';
import Reveal from './Reveal';
import Catalog from './Catalog';
import { onScrollFrame, clamp, reducedMotion } from './scroll';
import { useContentState } from './useContent';
import { imgProps } from './media';
import { STEPS } from '../../shared/siteFacts';
import { KATALOG, ICON_SVG, promoHint } from '../../shared/katalog';
import { PANDUAN_PATH, PANDUAN_TITLE, PANDUAN_DATE, PANDUAN_COVER } from '../../shared/panduanMeta';
import { CARA_PATH, CARA_TITLE, CARA_DATE, CARA_COVER } from '../../shared/caraKerjaMeta';
import { NAV_REGIONS, NAV_OFFERS } from '../../shared/seoNav';
import type { Article, Client, Content, Project, Service, Stats, Testimonial } from './types';

const COVER = /^uploads\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/;
const SLUG = /^[a-z0-9-]+$/;
const httpUrl = (u?: string) => (u && /^https?:\/\//.test(u) ? u : '');
// Artikel panduan statis (bukan dari CMS): selalu jadi kartu pertama di bagian Artikel.
const PANDUAN_CARD: Article = { title: PANDUAN_TITLE, href: PANDUAN_PATH, created_at: PANDUAN_DATE, cover_src: PANDUAN_COVER };
const CARA_CARD: Article = { title: CARA_TITLE, href: CARA_PATH, created_at: CARA_DATE, cover_src: CARA_COVER };
const tanggal = (s?: string) => (s ? new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase() : '');
const inisial = (s: string) => (s.trim()[0] || 'R').toUpperCase();

// Logo RUtusdev: tiga kotak di bawah mengikuti warna teks, kotak atas selalu biru (#4755F6, lihat .m-top di styles.css).
function Mark() {
  return (
    <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
      <rect className="m-top" x="9" y="5" width="6" height="6" rx="1.5" />
      <rect x="2" y="13" width="6" height="6" rx="1.5" /><rect x="9" y="13" width="6" height="6" rx="1.5" /><rect x="16" y="13" width="6" height="6" rx="1.5" />
    </svg>
  );
}

// ---- Pencarian navbar: indeks statis (halaman, katalog, wilayah) + konten CMS (artikel, karya, layanan), dicari di sisi browser ----
type SItem = { t: string; d?: string; h: string; g: string; k?: string };
const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const STATIC_SEARCH: SItem[] = [
  { t: 'Cara kerja & sistem layanan', d: 'Alur pemesanan, paket, hosting, biaya, jaminan', h: CARA_PATH, g: 'Halaman', k: 'proses alur biaya' },
  { t: 'Layanan & harga', d: 'Pilih sesuai kebutuhan; harga promo dan normal', h: '/layanan', g: 'Halaman', k: 'harga biaya tarif katalog paket promo normal' },
  { t: 'Semua layanan & wilayah', d: 'Jasa website per wilayah Jawa Tengah', h: '/jasa', g: 'Halaman' },
  { t: 'Booking konsultasi', d: 'Jadwalkan konsultasi', h: '/booking', g: 'Halaman', k: 'jadwal kontak' },
  { t: 'Portal pelanggan', d: 'Masuk, tagihan, langganan, pemakaian', h: '/portal', g: 'Halaman', k: 'login masuk akun konsumen' },
  ...([['#work', 'Karya', 'Proyek yang sudah kami bangun'], ['#process', 'Proses', 'Tahapan pengerjaan'], ['#technology', 'Teknologi', 'Stack yang kami gunakan'], ['#layanan', 'Layanan & harga', 'Pilih layanan; harga promo dan normal'], ['#articles', 'Artikel', 'Tulisan dan panduan'], ['#contact', 'Kontak', 'Hubungi kami lewat WhatsApp atau email']] as const).map(([h, t, d]) => ({ t, d, h, g: 'Bagian halaman' })),
  ...KATALOG.map(k => ({ t: k.short, d: promoHint(k), h: `/layanan/${k.slug}`, g: 'Layanan', k: k.title + ' ' + k.summary + ' ' + k.groups.flatMap(gr => gr.items.map(i => i.n)).join(' ') })),
  ...NAV_OFFERS.map(([sl, l]) => ({ t: l, h: `/jasa/${sl}`, g: 'Layanan' })),
  ...NAV_REGIONS.map(([sl, n]) => ({ t: `Jasa website ${n}`, h: `/jasa/${sl}`, g: 'Wilayah' })),
];
function runSearch(items: SItem[], q: string): SItem[] {
  const full = norm(q).trim(), tokens = full.split(/[^a-z0-9]+/).filter(Boolean);
  if (!tokens.length) return [];
  const out: [number, SItem][] = [];
  for (const it of items) {
    const title = norm(it.t), hay = title + ' ' + norm(it.d || '') + ' ' + norm(it.k || '') + ' ' + norm(it.g);
    if (!tokens.every(t => hay.includes(t))) continue;
    let sc = title.includes(full) ? 4 : 0;
    for (const t of tokens) { if (title.includes(t)) sc += 2; if (title.startsWith(t)) sc += 1; }
    out.push([sc, it]);
  }
  return out.sort((x, y) => y[0] - x[0]).slice(0, 8).map(x => x[1]);
}
function SearchIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></svg>;
}
function SearchField({ q, setQ, inputRef, onEnter, onEsc }: { q: string; setQ: (v: string) => void; inputRef: RefObject<HTMLInputElement>; onEnter: () => void; onEsc: () => void }) {
  return (
    <div className="srch-field">
      <input ref={inputRef} type="search" inputMode="search" enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder="Cari layanan, harga, artikel…" aria-label="Cari di situs"
        value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } else if (e.key === 'Escape') onEsc(); }} />
      <span className="srch-ico"><SearchIcon /></span>
    </div>
  );
}
function SearchResults({ q, results }: { q: string; results: SItem[] }) {
  if (!q.trim()) return null;
  return (
    <ul className="srch-list">
      {results.length
        ? results.map(r => <li key={r.g + r.h + r.t}><a href={r.h}><b>{r.t}</b><small><i>{r.g}</i>{r.d ? ' · ' + r.d : ''}</small></a></li>)
        : <li className="srch-none">Tidak ada hasil untuk “{q.trim()}”. <a href="#contact">Tanyakan langsung →</a></li>}
    </ul>
  );
}

function Nav({ c }: { c: Content | null }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState('dark');
  const [dd, setDd] = useState(false);  // menu "Layanan & harga" (dropdown desktop / akordeon seluler)
  const [sr, setSr] = useState(false);  // panel pencarian desktop
  const [q, setQ] = useState('');
  const mInput = useRef<HTMLInputElement>(null), dInput = useRef<HTMLInputElement>(null);
  const links: [string, string][] = [['/cara-kerja', 'Cara kerja'], ['#work', 'Karya'], ['#process', 'Proses'], ['#technology', 'Teknologi'], ['#articles', 'Artikel'], ['#contact', 'Kontak']];
  const index = useMemo(() => {
    const dyn: SItem[] = [];
    for (const a of c?.articles ?? []) { const h = a.href || (a.slug && SLUG.test(a.slug) ? `/articles/${a.slug}` : ''); if (h) dyn.push({ t: a.title, d: a.excerpt, h, g: 'Artikel' }); }
    for (const p of c?.projects ?? []) if (p.slug && SLUG.test(p.slug)) dyn.push({ t: p.title, d: p.summary, h: `/work/${p.slug}`, g: 'Karya', k: [p.category, ...(p.technologies || [])].filter(Boolean).join(' ') });
    for (const v of c?.services ?? []) if (v.slug && SLUG.test(v.slug)) dyn.push({ t: v.title, d: v.summary, h: `/services/${v.slug}`, g: 'Layanan' });
    return [...dyn, ...STATIC_SEARCH];
  }, [c]);
  const results = useMemo(() => runSearch(index, q), [index, q]);
  const searching = q.trim().length > 0;
  const closeAll = () => { setOpen(false); setDd(false); setSr(false); setQ(''); };
  const go = () => { const r = results[0]; if (r) { closeAll(); window.location.href = r.h; } };
  useEffect(() => {
    if (!dd && !sr) return;
    const close = () => { setDd(false); setSr(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDd(false); setSr(false); } };
    document.addEventListener('click', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
  }, [dd, sr]);
  // Menu, dropdown, dan pencarian menutup otomatis begitu halaman digulir (ambang 8px). Saat kolom cari sedang fokus, abaikan:
  // papan ketik seluler menggeser tampilan dan tidak boleh menutup menu.
  useEffect(() => {
    if (!open && !dd && !sr) return;
    const y0 = window.scrollY, f = () => { if (document.activeElement instanceof HTMLInputElement) return; if (Math.abs(window.scrollY - y0) > 8) { setOpen(false); setDd(false); setSr(false); } };
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, [open, dd, sr]);
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-nav]'));
    let cur = 'dark';
    return onScrollFrame(() => {
      let t = 'dark';
      for (const e of els) { const r = e.getBoundingClientRect(); if (r.top <= 36 && r.bottom > 36) t = e.dataset.nav || 'dark'; }
      if (t === cur) return undefined;  // render ulang header hanya saat warnanya benar-benar berganti
      cur = t;
      return () => setTheme(t);
    });
  }, []);
  return (
    <header className={`nav nav-${theme}${open ? ' is-open' : ''}`}>
      <a className="logo" href="#top"><Mark />RUtusdev</a>
      <nav className={'nav-links' + (open ? ' open' : '')} aria-label="Menu utama" onClick={e => { if ((e.target as HTMLElement).closest('a')) closeAll(); }}>
        <div className="nav-m-only nav-m-search">
          <SearchField q={q} setQ={setQ} inputRef={mInput} onEnter={go} onEsc={() => setQ('')} />
          <SearchResults q={q} results={results} />
        </div>
        {!searching && <>
          <div className={'nav-dd' + (dd ? ' open' : '')}>
            <button type="button" className="nav-dd-btn" aria-haspopup="true" aria-expanded={dd} onClick={e => { e.stopPropagation(); setDd(v => !v); setSr(false); }}>Layanan &amp; harga<i aria-hidden="true" /></button>
            <div className="nav-dd-menu"><div className="nav-dd-panel">
              {KATALOG.filter(k => k.kind === 'price').map(k => (
                <a key={k.slug} href={`/layanan/${k.slug}`}>
                  <span className="ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICON_SVG[k.icon] }} /></span>
                  <span><b>{k.short}</b><small>{promoHint(k)}</small></span>
                </a>
              ))}
              <a className="nav-dd-all" href="#layanan" onClick={closeAll}>Bantu saya memilih ↓</a>
              <a className="nav-dd-all" href="/layanan">Lihat semua layanan &amp; harga →</a>
            </div></div>
          </div>
          {links.map(([h, t]) => <a key={h} href={h}>{t}</a>)}
          <a className="nav-m-only nav-dl" href={KATALOG_PDF.url} target="_blank" rel="noopener">{KATALOG_PDF.label} (PDF)</a>
          <a className="btn btn-blue nav-m-only nav-m-cta" href="#contact">Hubungi kami</a>
        </>}
      </nav>
      <div className="nav-actions">
        <button type="button" className="nav-search-btn" aria-label="Cari" aria-expanded={sr} onClick={e => { e.stopPropagation(); setDd(false); setSr(v => { if (!v) window.setTimeout(() => dInput.current?.focus(), 40); return !v; }); }}><SearchIcon /></button>
        <a className="btn btn-ghost nav-dl-btn" href={KATALOG_PDF.url} target="_blank" rel="noopener">{KATALOG_PDF.label}</a>
        <a className="btn btn-ghost" href="/portal">Masuk</a>
        <a className="btn btn-blue nav-contact" href="#contact">Hubungi kami</a>
        <button className="burger" aria-label={open ? 'Tutup menu' : 'Menu'} aria-expanded={open} onClick={() => setOpen(o => !o)}><i /><i /><i /></button>
      </div>
      <div className={'nav-search-pop' + (sr ? ' open' : '')} onClick={e => e.stopPropagation()}>
        <SearchField q={q} setQ={setQ} inputRef={dInput} onEnter={go} onEsc={() => { setQ(''); setSr(false); }} />
        <SearchResults q={q} results={results} />
      </div>
    </header>
  );
}

// Kelompok teknologi yang benar-benar digunakan pada implementasi RUtusDev.
// Satu indeks aktif dibagikan oleh Hero dan bagian Teknologi agar keduanya selalu sinkron.
type TechItem = { name: string; slug: string; color: string; src?: string };
type TechGroup = { label: string; items: TechItem[] };
const TECH_GROUPS: TechGroup[] = [
  { label: 'Cloud & Hosting', items: [
    { name: 'Cloudflare', slug: 'cloudflare', color: 'F38020' },
    { name: 'Vercel', slug: 'vercel', color: 'FFFFFF' },
    { name: 'Netlify', slug: 'netlify', color: '00C7B7' },
    { name: 'AWS', slug: 'aws', color: 'FF9900', src: '/tech/aws.svg' },
  ] },
  { label: 'Backend & BaaS', items: [
    { name: 'Supabase', slug: 'supabase', color: '3FCF8E' },
    { name: 'Firebase', slug: 'firebase', color: 'FFCA28' },
    { name: 'Appwrite', slug: 'appwrite', color: 'F02E65' },
    { name: 'PocketBase', slug: 'pocketbase', color: 'B8DBE4' },
  ] },
  { label: 'Frontend Framework', items: [
    { name: 'React', slug: 'react', color: '61DAFB' },
    { name: 'Vue', slug: 'vuedotjs', color: '4FC08D' },
    { name: 'Svelte', slug: 'svelte', color: 'FF3E00' },
    { name: 'Next.js', slug: 'nextdotjs', color: 'FFFFFF' },
  ] },
  { label: 'Database', items: [
    { name: 'PostgreSQL', slug: 'postgresql', color: '4169E1' },
    { name: 'MySQL', slug: 'mysql', color: '4479A1' },
    { name: 'MongoDB', slug: 'mongodb', color: '47A248' },
    { name: 'SQLite', slug: 'sqlite', color: '003B57' },
  ] },
];
const TECH_ROTATE_MS = 2500;
const ALL_TECH: TechItem[] = TECH_GROUPS.flatMap(g => g.items);
function TechLogo({ item, compact = false }: { item: TechItem; compact?: boolean }) {
  return (
    <span className={'tech-logo' + (compact ? ' compact' : '') + (item.color === 'FFFFFF' ? ' on-white' : '')}>
      <img src={item.src || `https://cdn.simpleicons.org/${item.slug}/${item.color}`} alt="" aria-hidden="true" loading={compact ? 'eager' : 'lazy'} decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
      <b>{item.name}</b>
    </span>
  );
}
// Ticker teknologi ala Docker: satu pengatur waktu untuk empat slot. Tiap 2,5 detik HANYA satu slot yang ganti merek
// (bergiliran 1→2→3→4), dengan geser tipis ke atas + memudar; slot lain diam. Kelompok teknologi tidak ditampilkan di Hero.
function useTickCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    const t = window.setInterval(() => setN(x => x + 1), TECH_ROTATE_MS);
    return () => window.clearInterval(t);
  }, []);
  return n;
}
// Jumlah pergantian slot ke-j setelah n detak: detak ke-k menggerakkan slot (k-1) % jumlahSlot.
const slotAdv = (n: number, j: number) => Math.floor((n + TECH_GROUPS.length - 1 - j) / TECH_GROUPS.length);
function TickSlot({ items, adv }: { items: TechItem[]; adv: number }) {
  const cur = adv % items.length, prev = adv > 0 ? (adv - 1) % items.length : null;
  return (
    <div className="hero-slot">
      {prev !== null && <span className="hero-tick out" key={'o' + adv} aria-hidden="true"><TechLogo item={items[prev]} compact /></span>}
      <span className={'hero-tick' + (adv > 0 ? ' in' : '')} key={'i' + adv}><TechLogo item={items[cur]} compact /></span>
    </div>
  );
}
function HeroTech() {
  const n = useTickCount();
  return <div className="hero-ticker" aria-live="off">{TECH_GROUPS.map((g, i) => <TickSlot key={g.label} items={g.items} adv={slotAdv(n, i)} />)}</div>;
}

function Hero({ h }: { h: { eyebrow?: string; headline?: string; headline_dim?: string; subheadline?: string; cta_primary?: string; cta_secondary?: string } }) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current!;
    if (reducedMotion()) return;
    const body = el.querySelector<HTMLElement>('.hero-in')!, globe = el.querySelector<HTMLElement>('.ww')!;
    const corners = el.querySelector<HTMLElement>('.corners')!;
    let H = el.offsetHeight, lastHp = -1;
    const ro = new ResizeObserver(() => { H = el.offsetHeight; }); ro.observe(el);
    const off = onScrollFrame(y => {
      const hp = clamp(y / (H * 0.55));
      if (hp === 1 && lastHp === 1) return undefined;  // hero sudah di luar layar: tidak ada yang perlu digambar ulang
      lastHp = hp;
      const cs = clamp(1 - y / (H * 0.4));
      return () => {
      // teks naik sambil mengecil & memudar; globe bergerak lebih lambat (paralaks)
      body.style.transform = `translate3d(0,${(-hp * 80).toFixed(1)}px,0) scale(${(1 - hp * 0.06).toFixed(3)})`; body.style.opacity = String(clamp(1 - hp * 1.25));
      globe.style.transform = `translate3d(0,${(hp * 70).toFixed(1)}px,0)`;
      // sudut bawah membulat besar → kotak, lebih lama & lebih jelas
      corners.style.setProperty('--s', String(cs));
      };
    });
    return () => { ro.disconnect(); off(); };
  }, []);
  return (
    <section className="hero hero-globe" data-nav="light" ref={root}>
      <WorldWalk />
      <div className="wrap hero-in">
        <p className="badge"><i className="dot" />{h.eyebrow || 'Software house & jasa pembuatan website Jawa Tengah'}</p>
        <h1><b>{h.headline || 'Kami membangun pengalaman digital'}</b><br /><span>{h.headline_dim || 'yang menggerakkan bisnis Anda.'}</span></h1>
        <div className="hero-side">
          <p className="lead">{h.subheadline || 'Website, aplikasi web, dan solusi digital custom — dirancang, dibangun, dan diluncurkan sampai siap dipakai.'}</p>
          <div className="row"><a className="btn btn-blue" href="#work">{h.cta_primary || 'Lihat karya'}</a><a className="btn btn-ghost" href="#contact">{h.cta_secondary || 'Jadwalkan konsultasi'}</a></div>
        </div>
      </div>
      <div className="wrap hero-logos" aria-label="Teknologi yang kami gunakan">
        <HeroTech />
      </div>
      <i className="corners bottom" aria-hidden="true" />
    </section>
  );
}

// Kerangka pemuatan: ukuran mendekati kartu asli agar tidak ada layout shift. Memakai kelas sendiri (bukan .cell/.dcard/.acard) supaya tidak ikut animasi reveal.
const Sk = ({ w = '100%', h = 14, mt = 12 }: { w?: string; h?: number; mt?: number }) => <i className="sk" style={{ width: w, height: h, marginTop: mt }} />;

function Services({ items, loading }: { items: Service[]; loading?: boolean }) {
  return (
    <section className="light svc" id="services" data-nav="light">
      <div className="wrap">
        <Reveal>
        <p className="pill">Mengapa RUtusdev</p>
        <h2><b>Semua yang bisnis butuhkan untuk tampil online.</b> <span>Dibangun agar mudah dirawat.</span></h2>
        <p className="lead dim">Satu studio untuk strategi, desain, pengembangan, dan perawatan produk digital Anda, dengan lingkungan yang aman dan terpisah.</p>
        </Reveal>
        <div className="panel" aria-busy={loading || undefined}>
          {loading ? [0, 1].map(i => (
            <div className="skcell" key={i} aria-hidden="true"><Sk h={170} mt={0} /><Sk w="60%" h={26} mt={30} /><Sk /><Sk w="85%" /><Sk w="40%" h={16} mt={24} /></div>
          )) : items.length ? items.map((s, i) => (
            // Dua layanan pertama tetap memakai tumpukan kartu geser (Deck) + kode berputar; sisanya kartu biasa.
            // Garis pemisah disesuaikan agar rapi di grid 2 kolom walau layanan lebih dari dua.
            <article className="cell" key={s.title} style={i >= 2 ? { borderTop: '1px solid var(--line)', ...(i % 2 === 0 ? { borderLeft: 0 } : {}) } : undefined}>
              {i < 2 && <Deck variant={i === 0 ? 'web' : 'app'} />}
              <h3>{s.title}</h3><p>{s.summary}</p>
              <p className="links">{s.slug && SLUG.test(s.slug) && <a href={`/services/${s.slug}`}>Lihat detail <i>→</i></a>}<a href="#contact">Minta penawaran <i>→</i></a></p></article>
          )) : (<>
            <article className="cell">
              <Deck variant="web" />
              <h3>Website &amp; landing page</h3>
              <p>Company profile dan landing page cepat, responsif, dan siap SEO dengan CMS yang bisa Anda kelola sendiri.</p>
              <p className="links"><a href="#layanan">Lihat layanan &amp; harga <i>→</i></a><a href="#contact">Minta penawaran <i>→</i></a></p>
            </article>
            <article className="cell">
              <Deck variant="app" />
              <h3>Aplikasi web &amp; sistem informasi</h3>
              <p>Dashboard, sistem informasi, dan aplikasi custom yang mengikuti alur kerja bisnis Anda, bukan sebaliknya.</p>
              <p className="links"><a href="#contact">Diskusikan ide Anda <i>→</i></a></p>
            </article>
          </>)}
        </div>
      </div>
    </section>
  );
}

function ProjectCard({ p }: { p: Project }) {
  const demo = httpUrl(p.demo_url), meta = [p.category, ...(p.technologies || [])].filter(Boolean).join(' · ');
  return (
    <article className="dcard">
      <div className="dhead"><h3>{p.slug && SLUG.test(p.slug) ? <a href={`/work/${p.slug}`}>{p.title}</a> : p.title}</h3>
        {p.slug && SLUG.test(p.slug) && <a className="pillbtn" href={`/work/${p.slug}`}>Selengkapnya <i>↳</i></a>}</div>
      {p.cover_key && COVER.test(p.cover_key) && <img className="cover" loading="lazy" decoding="async" {...imgProps(p.cover_key, '(max-width: 760px) 100vw, 640px', 960)} alt={p.title} />}
      <p>{p.summary}</p><p className="meta">{meta}</p>
      {demo && <p className="links"><a href={demo} target="_blank" rel="noopener noreferrer">Lihat demo <i>→</i></a></p>}
    </article>
  );
}

function Work({ items, loading }: { items: Project[]; loading?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  useDragScroll(track, [loading, items.length]);  // mouse: klik-tahan lalu seret; sentuh memakai gulir bawaan
  const go = (dir: number) => { const el = track.current; if (el) el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.55), behavior: reducedMotion() ? 'auto' : 'smooth' }); };
  return (
    <section className="sandbg" id="work" data-nav="light">
      <Reveal className="wrap">
        <p className="pill">Karya pilihan</p>
        <h2><b>Bukti, bukan janji.</b> <span>Studi kasus yang bisa Anda lihat sendiri.</span></h2>
        <div className="dnav" aria-label="Geser karya"><button type="button" onClick={() => go(-1)} aria-label="Karya sebelumnya">←</button><button type="button" onClick={() => go(1)} aria-label="Karya berikutnya">→</button></div>
      </Reveal>
      <div className="dscroll wrap" ref={track} aria-busy={loading || undefined}>
        {loading ? [0, 1].map(i => (
          <div className="skdcard" key={i} aria-hidden="true"><Sk w="70%" h={28} mt={0} /><Sk h={150} mt={22} /><Sk /><Sk w="55%" /></div>
        )) : items.length ? items.map(p => <ProjectCard key={p.slug || p.title} p={p} />) : (<>
          <article className="dcard">
            <div className="dhead"><h3>Dibangun terpisah dan aman</h3><a className="pillbtn" href="#contact">Pelajari <i>↳</i></a></div>
            <div className="nest" aria-hidden="true">
              <div className="box b1"><span>Situs klien</span><div><em>Halaman</em><em>SEO</em><em>Formulir</em></div></div>
              <div className="box b2"><span>CMS admin</span><div><em>Konten</em><em>Media</em></div></div>
              <div className="box b3"><span>API Worker</span></div>
            </div>
          </article>
        </>)}
      </div>
    </section>
  );
}

function Badge({ children, dotted, hex }: { children: string; dotted?: boolean; hex?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="seal" aria-hidden="true">
      {hex ? <polygon points="50,6 88,28 88,72 50,94 12,72 12,28" fill="none" stroke="#fff" strokeWidth="2" />
        : <circle cx="50" cy="50" r="40" fill="none" stroke="#fff" strokeWidth={dotted ? 3 : 2} strokeDasharray={dotted ? '0.1 6' : undefined} strokeLinecap="round" />}
      <text x="50" y="56" textAnchor="middle" fill="#fff" fontSize="17" fontWeight="500" fontFamily="Space Grotesk, sans-serif">{children}</text>
    </svg>
  );
}

function Quote({ x }: { x: Testimonial }) {
  const nama = x.client_name || 'Klien';
  return (
    <figure className="qcard"><blockquote>“{x.quote}”</blockquote>
      <figcaption><span className="av">{inisial(nama)}</span><span><b>{nama}</b>{x.organization ? `, ${x.organization}` : ''}</span></figcaption></figure>
  );
}

// Hanya data asli: testimoni & statistik berasal dari CMS (Admin → Testimoni / Pengaturan). Kosong = tidak tampil.
function statList(st?: Stats): [string, string][] {
  const o: [string, string][] = [];
  if (st?.projects?.trim()) o.push([st.projects.trim(), 'Proyek selesai']);
  if (st?.timeline?.trim()) o.push([st.timeline.trim(), 'Minggu hingga situs live']);
  o.push(['1×24', 'Jam kerja untuk balasan pertama']);
  return o;
}

function Trust({ t, stats }: { t: Testimonial[]; stats?: Stats }) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current!, cr = el.querySelector<HTMLElement>('.corners')!;
    if (reducedMotion()) { cr.style.setProperty('--s', '1'); return; }
    let last = '';
    return onScrollFrame((_, vh) => {
      const s = String(clamp(el.getBoundingClientRect().top / (vh * 0.45)));
      if (s === last) return undefined;  // sudut sudah penuh/di luar jangkauan: lewati
      last = s;
      return () => cr.style.setProperty('--s', s);
    });
  }, []);
  const qs = t.slice(0, 2), st = statList(stats), cells: ReactNode[] = [];
  for (let i = 0; i < Math.max(qs.length, st.length); i++) {
    if (qs[i]) cells.push(<Quote key={'q' + i} x={qs[i]} />);
    if (st[i]) cells.push(<div className="stat" key={'s' + i}><b>{st[i][0]}</b><span>{st[i][1]}</span></div>);
  }
  cells.push(<div className="art" key="art" aria-hidden="true"><Suspense fallback={null}><Swarm /></Suspense></div>);
  return (
    <section className="blue" id="trust" data-nav="blue" ref={root}>
      <i className="corners top" aria-hidden="true" />
      <div className="wrap">
        <p className="pill pill-blue">Bersama klien</p>
        <h2><b>Fondasi tepercaya untuk proyek klien dari berbagai skala.</b></h2>
        <div className="bgrid">{cells}</div>
        <div className="seals-h"><svg viewBox="0 0 76 24" className="checks" aria-hidden="true">{[12, 38, 64].map(cx => <g key={cx}><circle cx={cx} cy="12" r="10" fill="none" stroke="#fff" strokeWidth="1.5" /><path d={`M${cx - 4} 12.5l3 3 5-6`} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /></g>)}</svg>
          <h3>Keamanan yang dapat Anda percaya</h3></div>
        <div className="seals">
          <div className="sealcard"><Badge>RLS</Badge><span>Akses data ditolak secara bawaan</span></div>
          <div className="sealcard"><Badge hex>Bot</Badge><span>Turnstile dan honeypot di formulir</span></div>
          <div className="sealcard"><Badge dotted>8 KB</Badge><span>Batas ukuran dan laju permintaan</span></div>
          <div className="sealcard"><Badge>Kunci</Badge><span>Rahasia hanya tersimpan di Worker</span></div>
        </div>
      </div>
    </section>
  );
}

function Ticker({ stats }: { stats?: Stats }) {
  const slogan = [...Array(3)].map((_, i) => <span key={i}>RANCANG. BANGUN. LUNCURKAN.</span>);
  const info = [stats?.projects?.trim() && `Proyek selesai: ${stats.projects.trim()}`, stats?.timeline?.trim() && `Waktu hingga situs live: ${stats.timeline.trim()} minggu`, 'Balasan pertama: 1×24 jam kerja'].filter(Boolean) as string[];
  const items = [...Array(2)].flatMap((_, k) => info.map((x, i) => <span key={`${k}-${i}`}><Mark />{x.toUpperCase()}</span>));
  return (
    <div className="runon" aria-hidden="true" data-nav="blue">
      <div className="big"><div>{slogan}</div></div>
      <div className="tick"><div>{items}</div></div>
    </div>
  );
}

function Process() {
  return (
    <section className="dark" id="process" data-nav="dark">
      <div className="wrap">
        <p className="pill pill-dark">Proses</p>
        <h2><b>Dari konsultasi pertama sampai peluncuran.</b><br /><span>Dan perawatan setelahnya.</span></h2>
        <p className="lead">Satu alur kerja lengkap: dari lembar kosong menjadi aplikasi yang berjalan, dengan standar terbuka yang mudah dirawat.</p>
        <ol className="steps">{STEPS.map(([b, p]) => <li key={b}><b>{b}</b><p>{p}</p></li>)}</ol>
        <div className="row"><a className="btn btn-blue" href="#contact">Mulai konsultasi</a><a className="mlink" href="#work">LIHAT KARYA <i>→</i></a></div>
      </div>
    </section>
  );
}

function Technology() {
  const tick = useTickCount();
  const [copied, setCopied] = useState(false);
  const copy = () => { navigator.clipboard?.writeText('npm create rutusdev@latest'); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <section className="dark sub" id="technology" data-nav="dark">
      <div className="wrap">
        <p className="pill pill-dark">Teknologi</p>
        <h2><b>Stack modern, standar terbuka.</b><br /><span>Cepat, aman, dan mudah dirawat.</span></h2>
        <div className="technology-cycle" aria-live="off">
          <span className="technology-cycle-kicker">IMPLEMENTASI AKTIF</span>
          <div className="technology-grid">
            {TECH_GROUPS.map((g, i) => (
              <div className="technology-col" key={g.label}>
                <b className="technology-col-label">{g.label}</b>
                <TickSlot items={g.items} adv={slotAdv(tick, i)} />
              </div>
            ))}
          </div>
        </div>
        <div className="row term-row">
          <div className="term"><code><u>$</u> npm create rutusdev@latest</code><button onClick={copy} aria-label="Salin perintah">{copied ? 'Tersalin' : 'Salin'}</button></div>
        </div>
      </div>
    </section>
  );
}

function Clients({ items, loading }: { items: Client[]; loading?: boolean }) {
  const list = items.filter(c => c.logo_key && COVER.test(c.logo_key));
  // Selama data CMS belum tiba, tahan ruang dengan skeleton supaya bagian di bawahnya tidak melompat saat daftar klien muncul.
  if (loading) return (
    <section className="light clients" id="clients" data-nav="light" aria-busy="true">
      <div className="wrap skclients" aria-hidden="true"><Sk w="90px" h={22} mt={0} /><Sk w="55%" h={34} mt={18} /><div className="skclients-row"><i className="sk" /><i className="sk" /><i className="sk" /><i className="sk" /></div></div>
    </section>
  );
  if (!list.length) return null;
  return (
    <section className="light clients" id="clients" data-nav="light">
      <div className="wrap">
        <p className="pill">Klien</p>
        <h2><b>Dipercaya oleh</b> <span>tim dan bisnis yang kami dampingi.</span></h2>
        <ul className="cl-grid">{list.map(c => {
          const url = httpUrl(c.website_url), img = <img loading="lazy" decoding="async" {...imgProps(c.logo_key!, '160px', 320)} alt={c.name} />;
          return <li key={c.name}>{url ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={c.name}>{img}</a> : img}</li>;
        })}</ul>
      </div>
    </section>
  );
}

function ArticleCard({ a, i }: { a: Article; i: number }) {
  const ok = a.slug && SLUG.test(a.slug), href = a.href ? a.href : ok ? `/articles/${a.slug}` : '/articles';
  return (
    <article className="acard">
      <a className={'acover g' + (i % 3)} href={href}>
        {a.cover_src ? <img className="pan" loading="lazy" decoding="async" src={`${a.cover_src}-836.webp`} srcSet={`${a.cover_src}-836.webp 836w, ${a.cover_src}.webp 1672w`} sizes="(max-width: 760px) 100vw, 400px" width={836} height={470} alt={a.title} />
          : a.cover_key && COVER.test(a.cover_key) && <img loading="lazy" decoding="async" {...imgProps(a.cover_key, '(max-width: 760px) 100vw, 400px', 640)} alt={a.title} />}
        {a.created_at && <span className="date">{tanggal(a.created_at)}</span>}
      </a>
      <div className="atitle"><h3><a href={href}>{a.title}</a></h3><a className="pillbtn light" href={href}>Baca</a></div>
      <p className="by"><span className="av">R</span><span><b>Tim RUtusdev</b></span></p>
    </article>
  );
}

function Articles({ items, loading }: { items: Article[]; loading?: boolean }) {
  const tr = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const list = [PANDUAN_CARD, CARA_CARD, ...items];
  const go = (d: number) => tr.current?.scrollBy({ left: d * (tr.current.clientWidth * 0.8), behavior: 'smooth' });
  useDragScroll(tr, [loading, items.length]);  // sama seperti Karya: gerak vertikal tetap menggulir halaman, mendatar diseret
  const onScroll = () => { const e = tr.current; if (e) setPos(e.scrollLeft / Math.max(1, e.scrollWidth - e.clientWidth)); };
  return (
    <section className="light" id="articles" data-nav="light">
      <div className="wrap">
        <p className="pill">Dari artikel</p>
        <h2><b>Lihat apa yang sedang terjadi</b></h2>
        <p className="lead dim">Catatan tentang website, aplikasi web, dan solusi digital.</p>
        <p className="links"><a href="/articles">LIHAT SEMUA ARTIKEL <i>→</i></a></p>
        <div className="ctrl">
          <div className="prog" aria-hidden="true"><i style={{ width: `${Math.max(18, pos * 100)}%` }} /></div>
          <button aria-label="Sebelumnya" onClick={() => go(-1)}>←</button><button aria-label="Berikutnya" onClick={() => go(1)}>→</button>
        </div>
      </div>
      <div className="atrack wrap" ref={tr} onScroll={onScroll} aria-busy={loading || undefined}>{loading
        ? [0, 1, 2].map(i => <div className="skacard" key={i} aria-hidden="true"><i className="sk" /><Sk w="80%" h={20} mt={16} /><Sk w="35%" h={14} /></div>)
        : list.map((a, i) => <ArticleCard key={a.slug || i} a={a} i={i} />)}</div>
    </section>
  );
}

// Satu efek untuk semua: naik dari bawah + memudar. Daftar ini mencakup kartu, judul/teks pembuka tiap bagian, daftar, tombol, dan footer.
const REVEAL = [
  '.rvw', '.cell', '.dcard', '.qcard', '.stat', '.art', '.sealcard', '.steps li', '.acard', '.seg', '.pkg', '.term-row', '.chips span', '.bgrid>*', '.stack-h', '.seals-h',
  '.wrap:not(.rvw)>.pill', '.wrap:not(.rvw)>h2', '.wrap:not(.rvw)>.lead', '.wrap:not(.rvw)>.row', '.wrap:not(.rvw)>.links',
  '.cl-grid li', '.technology-cycle', '.runon', '.lh-pick', '.lh-h', '.lh-grid>li', '.lh-trust>li', '.lh-note', '.kat-note', '.lh-dl', '.contact>*', '.foot .wrap>*',
].join(',');
// Elemen muncul bergantian (stagger) saat masuk layar; kelas dilepas setelah selesai agar hover tetap normal.
function useReveal(dep: unknown) {
  useEffect(() => {
    if (reducedMotion() || !('IntersectionObserver' in window)) return;
    // PENTING: efek ini jalan ulang saat konten CMS selesai dimuat. Elemen yang sudah diberi kelas `rv` tetapi belum tampil
    // HARUS diamati lagi (observer lama sudah diputus); bila dilewati, elemen itu tertahan transparan selamanya (landing "blank").
    // `data-rvd` menandai elemen yang sudah selesai ditampilkan agar tidak disembunyikan ulang.
    // MutationObserver memindai ulang saat bagian yang dimuat belakangan (formulir kontak, konten CMS) muncul, supaya semuanya memakai efek yang sama.
    const timers: number[] = [], all = new Set<HTMLElement>();
    const show = (t: HTMLElement) => {
      t.classList.add('in'); t.dataset.rvd = '1'; all.delete(t);
      timers.push(window.setTimeout(() => t.classList.remove('rv', 'in'), 1100 + Number(t.style.getPropertyValue('--i') || 0) * 90));
    };
    const io = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); show(e.target as HTMLElement); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    const scan = () => {
      for (const e of Array.from(document.querySelectorAll<HTMLElement>(REVEAL))) {
        if (e.dataset.rvd === '1') continue;
        if (!all.has(e)) {
          const sib = Array.from(e.parentElement?.children ?? []).filter(x => x.matches(REVEAL));
          e.style.setProperty('--i', String(Math.min(5, Math.max(0, sib.indexOf(e)))));
          all.add(e);
        }
        e.classList.add('rv'); io.observe(e);
      }
    };
    scan();
    let pend = 0, lastScan = 0;
    const mo = new MutationObserver(() => {
      if (pend) return;
      pend = window.setTimeout(() => { pend = 0; lastScan = Date.now(); scan(); }, Math.max(0, 250 - (Date.now() - lastScan)));
    });
    const root = document.getElementById('root') || document.body;
    mo.observe(root, { childList: true, subtree: true });
    // Jaring pengaman: hanya untuk elemen yang SUDAH berada di layar tetapi terlewat observer (mis. layout bergeser).
    // Elemen di bawah layar sengaja dibiarkan menunggu, sehingga animasi muncul tetap terlihat saat pengguna menggulir.
    const safety = window.setInterval(() => {
      all.forEach(e => { const r = e.getBoundingClientRect(); if (r.top < innerHeight * 0.94 && r.bottom > 0 && r.width > 0) { io.unobserve(e); show(e); } });
    }, 1500);
    return () => { io.disconnect(); mo.disconnect(); clearTimeout(pend); clearInterval(safety); timers.forEach(clearTimeout); };
  }, [dep]);
}

function Progress() {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // scrollHeight memaksa hitung layout bila dibaca tiap frame: cukup dihitung ulang saat ukuran halaman berubah.
    let max = 0, last = -1;
    const calc = () => { max = document.documentElement.scrollHeight - innerHeight; };
    calc();
    const ro = new ResizeObserver(calc); ro.observe(document.body); addEventListener('resize', calc);
    const off = onScrollFrame(y => {
      const p = max > 0 ? clamp(y / max) : 0;
      if (p === last) return undefined;
      last = p;
      return () => r.current?.style.setProperty('--p', String(p));
    });
    return () => { ro.disconnect(); removeEventListener('resize', calc); off(); };
  }, []);
  return <div className="sprog" ref={r} aria-hidden="true" />;
}

// Chatbot dimuat terpisah (code-split) setelah halaman tampil, supaya tidak menambah beban muat awal.
const Chat = lazy(() => import('./Chat'));

function ChatLoader({ wa, email, services }: { wa: string; email: string; services: string[] }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 2500); return () => clearTimeout(t); }, []);
  return on ? <Suspense fallback={null}><Chat wa={wa} email={email} services={services} /></Suspense> : null;
}

export default function App() {
  const { c, loading } = useContentState(), s = c?.settings, h = s?.hero ?? {}, ct = s?.contact ?? {};
  useReveal(loading ? 'loading' : c);  // jalan lagi saat skeleton diganti konten asli
  // Tautan dari halaman lain (mis. /#contact): peramban menggulir sebelum React membuat bagian itu, jadi halaman tetap di Hero.
  // Gulir ke target begitu ada, ulangi singkat selagi tata letak bergeser (skeleton → konten), dan berhenti bila pengguna mulai menggulir sendiri.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    let n = 0;
    const jump = () => { const el = document.getElementById(id); if (el && Math.abs(el.getBoundingClientRect().top - 84) > 6) el.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior }); };
    const stop = () => window.clearInterval(t);
    const t = window.setInterval(() => { jump(); if (++n >= 10) stop(); }, 250);
    jump();
    window.addEventListener('wheel', stop, { once: true, passive: true }); window.addEventListener('touchstart', stop, { once: true, passive: true }); window.addEventListener('keydown', stop, { once: true });
    return () => { stop(); window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop); };
  }, [loading]);
  const wa = /^\d{6,16}$/.test(ct.whatsapp || '') ? ct.whatsapp! : CONTACT.whatsapp;  // pengaturan situs menimpa; bila kosong memakai nomor resmi
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ct.email || '') ? ct.email! : CONTACT.email;
  const testi = (c?.testimonials ?? []).slice(0, 2);
  const svcKey = (c?.services ?? []).map(x => x.title).join('|'), svc = useMemo(() => (svcKey ? svcKey.split('|') : []), [svcKey]);
  return (
    <>
      <Progress />
      <Nav c={c} />
      <main id="top">
        <Hero h={h} />
        <Services items={c?.services ?? []} loading={loading} />
        <Work items={c?.projects ?? []} loading={loading} />
        <Catalog />
        <Trust t={testi} stats={s?.stats} />
        <Ticker stats={s?.stats} />
        <Clients items={c?.clients ?? []} loading={loading} />
        <Process />
        <Technology />
        <Articles items={c?.articles ?? []} loading={loading} />
        <Defer wa={wa} email={email} />
      </main>
      <footer className="foot dark" data-nav="dark">
        <div className="wrap">
          <a className="logo" href="#top"><Mark />RUtusdev</a>
          <ul className="foot-contact" aria-label="Kontak">{contactLinks(wa, email).map(c => (
            <li key={c.key}><a href={c.href} {...(c.key === 'email' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}><svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: CONTACT_ICON[c.key] }} /><span><small>{c.label}</small>{c.text}</span></a></li>))}</ul>
          {/* Satu tautan ke hub /jasa: halaman itu menautkan semua wilayah & layanan (SEO), landing tetap bersih */}
          <nav className="foot-links" aria-label="Layanan"><a href="/layanan">Layanan &amp; harga</a><a href="/cara-kerja">Cara kerja &amp; sistem layanan</a><a href="/jasa">Layanan per wilayah</a><a href={KATALOG_PDF.url} target="_blank" rel="noopener">{KATALOG_PDF.label} (PDF)</a></nav>
          <div className="foot-bottom">
            <p>Rancang. Bangun. Luncurkan. · © {new Date().getFullYear()} RUtusdev</p>
          <div className="credit" aria-label="Developed by @hndx07">
            <span className="credit-pill">
              <span className="credit-dim">Developed by</span>
              <svg className="credit-ico" viewBox="0 0 24 24" aria-hidden="true">
                <polyline points="8 6 2 12 8 18" /><polyline points="16 6 22 12 16 18" /><line x1="14" y1="4" x2="10" y2="20" />
              </svg>
              <span className="credit-handle">@hndx07</span>
            </span>
          </div>
          </div>
        </div>
      </footer>
      <ChatLoader wa={wa} email={email} services={svc} />
    </>
  );
}
