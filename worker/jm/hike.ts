// Bagian "Informasi pendakian" di halaman tempat. Dipakai juga oleh pratinjau admin (web/src/admin/preview.ts), jadi hanya bergantung pada util & shared.
import { POINT_TYPES, hasHike, parsePoints, parseRoutes } from '../../shared/hiking';
import { esc } from './util';

const table = (label: string, head: string[], rows: string[][]) => `<div class="tbl" role="region" aria-label="${esc(label)}" tabindex="0"><table><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${esc(x || '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const mdpl = (v: string) => (/^\d+$/.test(v) ? Number(v).toLocaleString('id-ID') : v);

// Titik berkoordinat untuk peta (properti ringkas; dibaca web/src/jm-map.ts lewat data-titik).
export const hikeMapPoints = (p: Record<string, any>) => parsePoints(p.hike_points).rows.filter(x => x.lat !== null && x.lng !== null)
  .map(x => ({ t: x.type, l: POINT_TYPES[x.type], n: x.name, r: x.route, e: x.elevation ? mdpl(x.elevation) : '', c: x.note, x: x.lng, y: x.lat }));

export function hikeSection(p: Record<string, any>, map = '', updated = ''): string {
  if (!hasHike(p)) return '';
  const routes = parseRoutes(p.hike_routes).rows, points = parsePoints(p.hike_points).rows;
  const facts = ([['Ketinggian puncak', p.hike_elevation ? `${Number(p.hike_elevation).toLocaleString('id-ID')} mdpl` : ''], ['Status gunung & jalur', p.hike_status], ['Izin, biaya & kuota', p.hike_permit], ['Musim pendakian', p.hike_season],
    ['Perlengkapan', p.hike_gear], ['Bahaya & mitigasi', p.hike_hazards], ['Kontak darurat', p.hike_emergency]] as [string, unknown][]).filter(x => x[1]);
  const kinds = [...new Set(points.filter(x => x.lat !== null).map(x => x.type))];
  return `<section class="sec" id="pendakian"><h2>Informasi pendakian</h2>
${facts.length ? `<div class="box hk"><dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>` : ''}
${routes.length ? `<h3>Jalur pendakian</h3>${table('Jalur pendakian', ['Jalur', 'Basecamp', 'Jarak (km)', 'Waktu naik', 'Kesulitan', 'Catatan'], routes.map(r => [r.name, r.basecamp, r.distance, r.duration, r.level, r.note]))}` : ''}
${points.length ? `<h3>Peta titik pendakian</h3>${map ? `${map}<p class="hk-lg">${kinds.map(k => `<span><i class="hk-${k}" aria-hidden="true"></i>${esc(POINT_TYPES[k])}</span>`).join('')}</p>` : ''}
${table('Titik pendakian', ['Jalur', 'Jenis', 'Titik', 'Ketinggian (mdpl)', 'Koordinat', 'Catatan'], points.map(x => [x.route, POINT_TYPES[x.type], x.name, mdpl(x.elevation), x.lat !== null && x.lng !== null ? `${x.lat}, ${x.lng}` : '', x.note]))}` : ''}
<p class="dim">${updated ? `Diperbarui ${esc(updated)}. ` : ''}Titik menunjukkan perkiraan lokasi dan tidak menggantikan peta jalur atau GPS. Pastikan status gunung, cuaca, dan izin ke pengelola resmi sebelum mendaki.</p></section>`;
}
