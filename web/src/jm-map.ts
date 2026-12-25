// Peta interaktif Jendela Maps (MapLibre GL JS). Pelengkap: halaman publik tetap punya tautan HTML biasa.
// Style peta berasal dari data-style (env MAP_STYLE_URL). Tanpa style → latar polos + penanda (tidak bergantung endpoint tile publik).
// Lazy load: berkas ini kecil; pustaka MapLibre (±800 KB) dan /jm-map.css baru diunduh saat kotak peta mendekati layar
// (IntersectionObserver, margin 400px). Di beranda peta ada di bawah lipatan, jadi tidak membebani muatan awal.
// Impor CSS tetap statis di sini supaya Vite tetap mengeluarkan /jm-map.css (nama tetap, lihat vite.config.ts).
import 'maplibre-gl/dist/maplibre-gl.css';
import type maplibreglNs from 'maplibre-gl';
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl';
import type { Feature, FeatureCollection, Point } from 'geojson';

const host = document.getElementById('jm-map');
const ensureCss = () => {
  if (document.querySelector('link[href^="/jm-map.css"]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/jm-map.css'; document.head.appendChild(l);
};
async function boot(el: HTMLElement) {
  ensureCss();
  let maplibregl: typeof maplibreglNs;
  try { maplibregl = (await import('maplibre-gl')).default; } catch { el.classList.add('fail'); el.removeAttribute('aria-busy'); return; }
  const styleUrl = el.dataset.style || '', compact = el.classList.contains('compact');
  const blank: StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#e8f3ec' } }] };
  const map = new maplibregl.Map({ container: el, style: styleUrl || blank, center: [118, -2.5], zoom: compact ? 3.2 : 3.6, attributionControl: { compact: true }, cooperativeGestures: compact });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  const q = new URLSearchParams();
  if (el.dataset.kategori) q.set('kategori', el.dataset.kategori);
  if (el.dataset.wilayah) q.set('wilayah', el.dataset.wilayah);
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  const ready = () => { el.classList.add('on'); el.removeAttribute('aria-busy'); };
  map.once('load', ready);
  map.once('error', ready); // style/tile gagal: lepas kerangka agar peta (latar polos + penanda) tetap terlihat
  // Mode titik pendakian: data dari halaman tempat (data-titik), tanpa klaster agar tiap pos terlihat. Titik tidak disambung garis: jalur sebenarnya tidak lurus.
  if (el.dataset.titik) {
    type P = { t: string; l: string; n: string; r: string; e: string; c: string; x: number; y: number };
    let pts: P[]; try { pts = JSON.parse(el.dataset.titik); } catch { return; }
    const b = new maplibregl.LngLatBounds(); pts.forEach(p => b.extend([p.x, p.y]));
    map.fitBounds(b, { padding: 50, maxZoom: 14, duration: 0 });
    map.on('load', () => {
      map.addSource('trail', { type: 'geojson', data: { type: 'FeatureCollection', features: pts.map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.x, p.y] }, properties: p })) } });
      map.addLayer({ id: 'trail', type: 'circle', source: 'trail', paint: { 'circle-radius': 8, 'circle-stroke-width': 2.5, 'circle-stroke-color': '#fff',
        'circle-color': ['match', ['get', 't'], 'basecamp', '#104E92', 'pos', '#0078D7', 'sumber-air', '#0E8A97', 'area-kemah', '#2E7D32', 'puncak', '#B45309', 'bahaya', '#C62828', '#4C6C8C'] } });
      map.on('click', 'trail', e => {
        const f = e.features?.[0]; if (!f) return; const p = f.properties as P;
        new maplibregl.Popup({ offset: 12 }).setLngLat((f.geometry as Point).coordinates as [number, number])
          .setHTML(`<strong>${esc(p.n)}</strong><br>${[p.l, p.r, p.e && `${p.e} mdpl`].filter(Boolean).map(esc).join(' · ')}${p.c ? `<br>${esc(p.c)}` : ''}`).addTo(map);
      });
      map.on('mouseenter', 'trail', () => (map.getCanvas().style.cursor = 'pointer')); map.on('mouseleave', 'trail', () => (map.getCanvas().style.cursor = ''));
    });
    return;
  }
  map.on('load', async () => {
    let data: FeatureCollection;
    try { const r = await fetch('/api/jm/map' + (q.toString() ? '?' + q : '')); if (!r.ok) throw new Error(String(r.status)); data = await r.json(); } catch { return; }
    map.addSource('places', { type: 'geojson', data, cluster: true, clusterMaxZoom: 11, clusterRadius: 50 });
    map.addLayer({ id: 'clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'], paint: { 'circle-color': '#0078D7', 'circle-opacity': 0.88, 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 50, 28], 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' } });
    map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'places', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'point', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': '#104E92', 'circle-radius': 7, 'circle-stroke-width': 2.5, 'circle-stroke-color': '#fff' } });
    const feats = data.features as Feature<Point>[];
    if (feats.length) {
      const b = new maplibregl.LngLatBounds(); feats.forEach(f => b.extend(f.geometry.coordinates as [number, number]));
      const focus = feats.find(f => f.properties?.slug === el.dataset.focus);
      if (focus) { map.jumpTo({ center: focus.geometry.coordinates as [number, number], zoom: 12 }); popup(focus); } else map.fitBounds(b, { padding: 50, maxZoom: 10, duration: 0 });
    }
    map.on('click', 'clusters', async e => {
      const f = map.queryRenderedFeatures(e.point, { layers: ['clusters'] })[0]; if (!f) return;
      const z = await (map.getSource('places') as GeoJSONSource).getClusterExpansionZoom(f.properties!.cluster_id);
      map.easeTo({ center: (f.geometry as Point).coordinates as [number, number], zoom: z });
    });
    map.on('click', 'point', e => { const f = e.features?.[0]; if (f) popup(f as unknown as Feature<Point>); });
    for (const l of ['clusters', 'point']) { map.on('mouseenter', l, () => (map.getCanvas().style.cursor = 'pointer')); map.on('mouseleave', l, () => (map.getCanvas().style.cursor = '')); }
  });
  function popup(f: Feature<Point>) {
    const p = f.properties || {};
    new maplibregl.Popup({ offset: 12 }).setLngLat(f.geometry.coordinates as [number, number])
      .setHTML(`<strong>${esc(p.title)}</strong><br>${p.cat ? esc(p.cat) + (p.region ? ' · ' : '') : ''}${esc(p.region)}<br><a href="${p.kind === 'article' ? '/artikel/' : '/tempat/'}${encodeURIComponent(p.slug)}">${p.kind === 'article' ? 'Buka artikel' : 'Buka halaman tempat'} →</a>`).addTo(map);
  }
}
if (host) {
  if (!('IntersectionObserver' in window)) boot(host);
  else {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); boot(host); } }, { rootMargin: '400px 0px' });
    io.observe(host);
  }
}
