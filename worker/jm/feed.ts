// Umpan artikel: RSS 2.0 (/feed.xml) dan Atom (/atom.xml). Berisi 30 artikel terbit terbaru lengkap dengan isi.
import { ARTICLE_LABEL, BRAND } from '../../shared/jm';
import { esc, renderMd, videoLink } from './util';
import { mediaPath } from '../../shared/media';

type Row = { slug: string; title: string; excerpt: string | null; body: string | null; article_type: string; published_at: string | null; updated_at: string | null; author_name: string | null; cover_key: string | null; cover_alt: string | null };
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const iso = (s: string | null | undefined) => { const t = Date.parse(s || ''); return Number.isNaN(t) ? new Date(0).toISOString() : new Date(t).toISOString(); };
const rfc = (s: string | null | undefined) => new Date(iso(s)).toUTCString();

// Isi artikel sebagai HTML dengan alamat absolut (pembaca feed tidak tahu domain asal).
function content(o: string, r: Row): string {
  const doc = renderMd(r.body, { image: (key, alt, cap) => `<figure><img src="${mediaPath(key, alt)}?w=960" alt="${esc(alt)}">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`, video: videoLink });
  const cover = r.cover_key && /^uploads\//.test(r.cover_key) ? `<p><img src="${mediaPath(r.cover_key, r.cover_alt)}?w=960" alt="${esc(r.cover_alt || '')}"></p>` : '';
  return (cover + doc.html).replace(/(href|src)="\/(?!\/)/g, `$1="${o}/`);
}
const head = (o: string, desc: string) => ({ title: BRAND.name + ' — Artikel', desc, link: o + '/artikel' });
const headers = (type: string) => ({ 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'public, max-age=900' });

export function rss(o: string, rows: Row[], desc: string): Response {
  const h = head(o, desc);
  const items = rows.map(r => `<item><title>${esc(r.title)}</title><link>${o}/artikel/${r.slug}</link><guid isPermaLink="true">${o}/artikel/${r.slug}</guid><pubDate>${rfc(r.published_at || r.updated_at)}</pubDate><dc:creator>${esc(r.author_name || BRAND.name)}</dc:creator><category>${esc(ARTICLE_LABEL[r.article_type] || r.article_type)}</category><description>${esc(r.excerpt || '')}</description><content:encoded>${cdata(content(o, r))}</content:encoded></item>`).join('\n');
  return new Response(`${XML}<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>${esc(h.title)}</title><link>${h.link}</link><description>${esc(h.desc)}</description><language>id</language><atom:link href="${o}/feed.xml" rel="self" type="application/rss+xml"/>${rows[0] ? `<lastBuildDate>${rfc(rows[0].updated_at || rows[0].published_at)}</lastBuildDate>` : ''}\n${items}\n</channel></rss>`, { headers: headers('application/rss+xml') });
}
export function atom(o: string, rows: Row[], desc: string): Response {
  const h = head(o, desc), upd = rows.reduce((m, r) => (Date.parse(r.updated_at || '') > m ? Date.parse(r.updated_at || '') : m), 0);
  const entries = rows.map(r => `<entry><title>${esc(r.title)}</title><link rel="alternate" type="text/html" href="${o}/artikel/${r.slug}"/><id>${o}/artikel/${r.slug}</id><published>${iso(r.published_at || r.updated_at)}</published><updated>${iso(r.updated_at || r.published_at)}</updated><author><name>${esc(r.author_name || BRAND.name)}</name></author><category term="${esc(r.article_type)}" label="${esc(ARTICLE_LABEL[r.article_type] || r.article_type)}"/><summary>${esc(r.excerpt || '')}</summary><content type="html">${esc(content(o, r))}</content></entry>`).join('\n');
  return new Response(`${XML}<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="id"><title>${esc(h.title)}</title><subtitle>${esc(h.desc)}</subtitle><link rel="alternate" type="text/html" href="${h.link}"/><link rel="self" type="application/atom+xml" href="${o}/atom.xml"/><id>${o}/</id><updated>${upd ? new Date(upd).toISOString() : new Date().toISOString()}</updated>\n${entries}\n</feed>`, { headers: headers('application/atom+xml') });
}
