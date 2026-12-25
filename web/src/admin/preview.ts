// Pratinjau tulisan sebelum disimpan/diterbitkan. Murni sisi-klien: memakai renderMd yang sama dengan situs publik
// dan stylesheet publik (/jm.css), lalu membuka hasilnya di tab baru (blob). Tidak menyimpan apa pun.
// Tidak memakai skrip/iframe/<base> karena CSP panel admin (public/_headers) memblokirnya; semua URL dibuat absolut.
import { renderMd, esc, wordCount, videoLink, type MdHeading } from '../../../worker/jm/util';
import { hikeSection } from '../../../worker/jm/hike';
import { HIKE_CATEGORY, HIKE_KEYS, hasHike, parsePoints, parseRoutes } from '../../../shared/hiking';
import { mediaPath } from '../../../shared/media';
import { ARTICLE_LABEL } from '../../../shared/jm';
import type { Row } from './types';

export const PREVIEWABLE = new Set(['articles', 'places', 'place_history']);
type V = Record<string, any>;

const STATUS_ID: Record<string, string> = { draft: 'Draf', review: 'Review', published: 'Terbit', archived: 'Arsip' };
const CHANGE_ID: Record<string, string> = { fasilitas: 'Fasilitas', akses: 'Akses', 'kondisi-fisik': 'Kondisi fisik', fungsi: 'Fungsi', konservasi: 'Konservasi', lingkungan: 'Lingkungan', lainnya: 'Lainnya' };

const toc = (hs: MdHeading[]) => {
  const items = hs.filter(h => h.level < 4); if (items.length < 3) return '';
  return `<nav class="toc" aria-label="Daftar isi"><details open><summary>Daftar isi</summary><ol>${items.map(h => `<li${h.level === 3 ? ' style="margin-left:1.2em"' : ''}><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ol></details></nav>`;
};

export function buildPreview(tab: string, v: V, refs: Record<string, Row[]>, saved: Row = {}): string {
  const origin = location.origin, str = (k: string) => String(v[k] ?? '').trim();
  const src = (key: string, alt: string) => `${origin}${mediaPath(key, alt)}?w=960`;
  const image = (key: string, alt: string, cap: string) => `<figure class="pf"><img src="${src(key, alt)}" alt="${esc(alt)}">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`;
  const bodyKey = tab === 'articles' ? 'body' : 'description';
  const doc = renderMd(str(bodyKey), { image, video: videoLink });
  const words = doc.words || wordCount(str(bodyKey)), mins = Math.max(1, Math.round(words / 200));
  const cover = str('cover_key') ? `<figure class="cover"><img src="${src(str('cover_key'), str('cover_alt') || str('title'))}" alt="${esc(str('cover_alt'))}"></figure>` : '';
  const title = str('title') || '(Judul belum diisi)';

  // Peringatan yang membantu admin sebelum menerbitkan.
  const warn: string[] = [];
  const todo = (str(bodyKey).match(/\[PERLU VERIFIKASI/gi) || []).length + [str('excerpt'), str('summary'), ...HIKE_KEYS.map(str)].join('\n').split('[PERLU VERIFIKASI').length - 1;
  if (todo) warn.push(`${todo} penanda [PERLU VERIFIKASI] masih ada di teks`);
  if (!str('title')) warn.push('judul kosong');
  if (tab !== 'place_history' && !str('slug')) warn.push('slug kosong');
  if (tab !== 'place_history' && str('cover_key') && !str('cover_alt')) warn.push('teks alternatif sampul kosong');
  if (tab !== 'place_history' && !str('seo_description')) warn.push('deskripsi SEO kosong');
  if (tab === 'articles' && words < 300) warn.push(`isi baru ${words} kata (di bawah 300 kata artikel tidak menampilkan iklan)`);
  if (tab === 'articles' && str('excerpt').length > 300) warn.push('kutipan singkat melebihi 300 karakter');
  if (tab === 'articles' && !str('excerpt')) warn.push('kutipan singkat kosong');
  if (/!\[[^\]]*\]\((?!uploads\/|\/media\/|demo\/)/.test(str(bodyKey))) warn.push('ada gambar dengan alamat yang tidak dikenali (hanya kunci uploads/… yang tampil)');

  if (tab === 'places' && hasHike(v)) {
    warn.push(...parseRoutes(v.hike_routes).errors, ...parsePoints(v.hike_points).errors);
    const cat = (refs.categories || []).find(x => x.slug === HIKE_CATEGORY);
    if (cat && !(v.category_ids || []).includes(cat.id)) warn.push(`kategori "${cat.name}" belum dicentang, jadi tempat ini tidak muncul di halaman /pendakian`);
  }

  const status = STATUS_ID[str('status')] || (tab === 'places' || tab === 'articles' || tab === 'place_history' ? 'Draf' : '');
  const sched = str('published_at') && Date.parse(str('published_at')) > Date.now() ? ` · terjadwal ${str('published_at').replace('T', ' ')}` : '';
  const banner = `<div style="position:sticky;top:0;z-index:99;background:#FFF4CC;color:#4A3B00;border-bottom:2px solid #E0B400;padding:10px 16px;font:600 13px/1.5 system-ui,sans-serif"><b>PRATINJAU — belum tayang.</b> Status saat ini: ${esc(status)}${esc(sched)} · ${words.toLocaleString('id-ID')} kata · ±${mins} menit baca${saved.id ? '' : ' · data baru, belum disimpan'}.${warn.length ? `<ul style="margin:6px 0 0;padding-left:1.2em;font-weight:500">${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ' Tidak ada peringatan.'}<div style="font-weight:400;margin-top:4px">Tampilan mengikuti stylesheet publik; iklan, daftar tempat, dan artikel terkait tidak disertakan. Tutup tab ini lalu klik Pratinjau lagi setelah mengubah isi.</div></div>`;

  let main = '';
  if (tab === 'articles') {
    const names = (Array.isArray(v.place_ids) ? v.place_ids : []).map((id: string) => (refs.places || []).find(p => p.id === id)?.title).filter(Boolean);
    const meta = [esc(str('author_name') || 'Tim Editorial'), `±${mins} menit baca`].join(' · ');
    main = `<article class="wrap art"><header><div class="chips"><span class="chip">${esc(ARTICLE_LABEL[str('article_type')] || str('article_type'))}</span></div><h1>${esc(title)}</h1><p class="dim meta">${meta}</p></header>
${str('excerpt') ? `<p class="lead2">${esc(str('excerpt'))}</p>` : ''}${cover}${toc(doc.headings)}<div class="prose">${doc.html || '<p class="dim">(Isi belum diisi)</p>'}</div>
${names.length ? `<section class="sec"><h2>Tempat dalam artikel ini</h2><p>${names.map(esc).join(' · ')}</p></section>` : ''}</article>`;
  } else if (tab === 'places') {
    const info = [['Jam buka', 'visit_hours'], ['Tiket', 'visit_ticket'], ['Akses', 'visit_access'], ['Fasilitas', 'visit_facilities'], ['Kontak', 'visit_contact']].filter(([, k]) => str(k)).map(([l, k]) => `<li><b>${l}:</b> ${esc(str(k))}</li>`).join('');
    main = `<article class="wrap art"><header><h1>${esc(title)}</h1>${str('address') ? `<p class="dim meta">${esc(str('address'))}</p>` : ''}</header>
${str('summary') ? `<p class="lead2">${esc(str('summary'))}</p>` : ''}${cover}${toc(doc.headings)}<div class="prose">${doc.html || '<p class="dim">(Deskripsi belum diisi)</p>'}${info ? `<h2>Informasi kunjungan</h2><ul>${info}</ul>` : ''}</div>${hikeSection(v)}</article>`;
  } else {
    const place = (refs.places || []).find(p => p.id === v.place_id)?.title;
    main = `<article class="wrap art"><header><div class="chips"><span class="chip">${esc(CHANGE_ID[str('change_type')] || str('change_type'))}</span></div><h1>${esc(title)}</h1><p class="dim meta">${[place && esc(place), str('documented_at') || str('year')].filter(Boolean).join(' · ')}</p></header>
<div class="prose">${doc.html || '<p class="dim">(Deskripsi belum diisi)</p>'}${str('correction_note') ? `<blockquote><p><b>Catatan koreksi:</b> ${esc(str('correction_note'))}</p></blockquote>` : ''}</div></article>`;
  }

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Pratinjau — ${esc(title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap"><link rel="stylesheet" href="${origin}/jm.css?v=22"><link rel="stylesheet" href="${origin}/jm-embed.css?v=1"></head><body>${banner}<main style="padding:24px 0 64px">${main}</main></body></html>`;
}

// Tautan sementara + klik terprogram: tidak bergantung pada nilai kembalian window.open (yang menjadi null bila ada COOP/noopener).
export function openPreview(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
}
