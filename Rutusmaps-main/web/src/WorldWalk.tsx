import { useEffect, useRef } from 'react';
import { WORLD, PLACES, type Place } from './worldData';

// Globe hero: bumi berputar pelan di pojok kanan-bawah (terpotong tepi hero). Pejalan kaki menyusuri tepi bumi,
// dan tempat-tempat indah muncul dari cakrawala saat bola berputar. Gaya warna mengikuti palet ikon Edge.
// Berhenti di luar layar; satu bingkai statis bila "kurangi gerakan" aktif.

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const NAVY = '#104E92', DEEP = '#057FD7', BLUE = '#0078D7', SKY = '#40BFFF', TEAL = '#2BC3D2', GREEN = '#55D555', MIST = '#F2F8FD', FOAM = '#CDE7F7';
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- geometri bola ----------
const unit = (lon: number, lat: number): [number, number, number] => {
  const lo = lon * DEG, la = lat * DEG;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
};
// Cincin poligon dipadatkan di sepanjang lingkaran besar (maks. 3°) supaya sisi lengkung mengikuti permukaan bola.
function densify(flat: number[]): Float32Array {
  const pts: [number, number, number][] = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(unit(flat[i], flat[i + 1]));
  const out: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1), th = Math.acos(dot), n = Math.max(1, Math.ceil(th / (3 * DEG)));
    const sn = Math.sin(th) || 1;
    for (let k = 0; k < n; k++) {
      const t = k / n, wa = Math.sin((1 - t) * th) / sn, wb = Math.sin(t * th) / sn;
      out.push(a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb);
    }
  }
  return new Float32Array(out);
}
let RINGS: Float32Array[] | null = null;
let GRID: Float32Array[] | null = null;
const rings = () => RINGS || (RINGS = WORLD.map(densify));
const grid = () => {
  if (GRID) return GRID;
  const g: Float32Array[] = [];
  for (let lon = -180; lon < 180; lon += 30) { const a: number[] = []; for (let lat = -90; lat <= 90; lat += 5) a.push(...unit(lon, lat)); g.push(new Float32Array(a)); }
  for (let lat = -60; lat <= 60; lat += 30) { const a: number[] = []; for (let lon = -180; lon <= 180; lon += 5) a.push(...unit(lon, lat)); g.push(new Float32Array(a)); }
  return (GRID = g);
};

// ---------- gambar tempat (asal = dasar bangunan, atas = -y, tinggi ± 44 satuan) ----------
type Ctx = CanvasRenderingContext2D;
const poly = (c: Ctx, pts: number[], fill: string) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fillStyle = fill; c.fill(); };
const rect = (c: Ctx, x: number, y: number, w: number, h: number, fill: string) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
const dome = (c: Ctx, x: number, y: number, r: number, fill: string) => { c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.closePath(); c.fillStyle = fill; c.fill(); };
const ART: Record<Place['art'], (c: Ctx) => void> = {
  borobudur(c) {
    rect(c, -17, -5, 34, 5, MIST); rect(c, -14, -10, 28, 5, FOAM); rect(c, -11, -15, 22, 5, MIST);
    rect(c, -17, -1.2, 34, 1.2, 'rgba(16,78,146,.25)'); rect(c, -14, -6.2, 28, 1.2, 'rgba(16,78,146,.25)'); rect(c, -11, -11.2, 22, 1.2, 'rgba(16,78,146,.25)');
    rect(c, -3, -15, 6, 15, 'rgba(16,78,146,.32)');
    for (const x of [-8.5, -5.2, 5.2, 8.5]) dome(c, x, -15, 1.9, FOAM);
    dome(c, 0, -15, 6.4, MIST); rect(c, -.8, -26, 1.6, 6, FOAM); dome(c, 0, -26, 1.4, MIST);
    rect(c, -6.4, -15.6, 12.8, .9, 'rgba(16,78,146,.3)');
  },
  angkor(c) {
    rect(c, -19, -4, 38, 4, FOAM); rect(c, -19, -1, 38, 1, 'rgba(16,78,146,.22)');
    const tower = (x: number, hh: number, ww: number) => {
      c.beginPath(); c.moveTo(x - ww, -4); c.bezierCurveTo(x - ww, -4 - hh * .5, x - ww * .45, -4 - hh * .8, x, -4 - hh);
      c.bezierCurveTo(x + ww * .45, -4 - hh * .8, x + ww, -4 - hh * .5, x + ww, -4); c.closePath(); c.fillStyle = MIST; c.fill();
      c.strokeStyle = 'rgba(16,78,146,.28)'; c.lineWidth = .8; c.beginPath(); for (const f of [.3, .52, .72]) { c.moveTo(x - ww * (1 - f * .6), -4 - hh * f); c.lineTo(x + ww * (1 - f * .6), -4 - hh * f); } c.stroke();
    };
    tower(-15, 15, 3.6); tower(15, 15, 3.6); tower(-8.5, 22, 4.6); tower(8.5, 22, 4.6); tower(0, 32, 5.8);
  },
  eiffel(c) {
    c.beginPath(); c.moveTo(-12, 0); c.bezierCurveTo(-9, -10, -5, -18, -2, -34); c.lineTo(0, -45); c.lineTo(2, -34); c.bezierCurveTo(5, -18, 9, -10, 12, 0);
    c.lineTo(7.4, 0); c.bezierCurveTo(7, -6, 5, -10, 0, -11); c.bezierCurveTo(-5, -10, -7, -6, -7.4, 0); c.closePath(); c.fillStyle = NAVY; c.fill();
    rect(c, -5.2, -19, 10.4, 1.8, MIST); rect(c, -3, -31, 6, 1.4, MIST);
  },
  fuji(c) {
    poly(c, [-24, 0, -4.5, -33, 0, -36, 4.5, -33, 24, 0], '#4A8FD9');
    poly(c, [-6, -29, -4.5, -33, 0, -36, 4.5, -33, 6, -29, 3.2, -26.5, 0, -29.5, -3.2, -26.5], '#fff');
  },
  taj(c) {
    rect(c, -19, -4, 38, 4, FOAM); rect(c, -9, -15, 18, 11, MIST);
    c.beginPath(); c.moveTo(-2.4, -4); c.lineTo(-2.4, -10); c.arc(0, -10, 2.4, Math.PI, 0); c.lineTo(2.4, -4); c.closePath(); c.fillStyle = 'rgba(16,78,146,.35)'; c.fill();
    c.beginPath(); c.moveTo(-6.8, -15); c.bezierCurveTo(-7.4, -27, 7.4, -27, 6.8, -15); c.closePath(); c.fillStyle = MIST; c.fill();
    rect(c, -.5, -26, 1, 5, FOAM);
    for (const x of [-8.2, 8.2]) dome(c, x, -15, 1.9, FOAM);
    for (const x of [-18.5, 15.5]) { rect(c, x, -24, 3, 20, MIST); dome(c, x + 1.5, -24, 1.9, FOAM); rect(c, x, -14, 3, .9, 'rgba(16,78,146,.3)'); }
  },
  giza(c) {
    poly(c, [-20, 0, -4, -28, 12, 0], MIST); poly(c, [-4, -28, 12, 0, 3, 0], FOAM);
    poly(c, [4, 0, 15, -16, 26, 0], FOAM); poly(c, [15, -16, 26, 0, 19, 0], '#A9D3EE');
  },
  christ(c) {
    c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(0, -16, 15, 0); c.closePath(); c.fillStyle = '#3277BC'; c.fill();
    rect(c, -1.7, -37, 3.4, 22, '#fff'); rect(c, -12, -33.5, 24, 2.8, '#fff'); c.beginPath(); c.arc(0, -39.4, 2.6, 0, TAU); c.fillStyle = '#fff'; c.fill();
  },
  opera(c) {
    rect(c, -19, -3, 38, 3, FOAM);
    const shell = (x: number, k: number) => { c.beginPath(); c.moveTo(x, -3); c.bezierCurveTo(x, -16 * k, x + 4 * k, -24 * k, x + 13 * k, -27 * k); c.bezierCurveTo(x + 14 * k, -17 * k, x + 14 * k, -9 * k, x + 13 * k, -3); c.closePath(); c.fillStyle = MIST; c.fill(); };
    shell(-17, 1); shell(-6.5, .86); shell(3.5, .72);
    c.strokeStyle = 'rgba(16,78,146,.28)'; c.lineWidth = .9; c.beginPath(); c.moveTo(-12, -3); c.lineTo(-6, -22); c.moveTo(-1.5, -3); c.lineTo(3, -19); c.stroke();
  },
  liberty(c) {
    rect(c, -6, -11, 12, 11, FOAM); rect(c, -7, -11.8, 14, 1.8, MIST);
    poly(c, [-4.8, -11, -3.2, -27, 3.2, -27, 4.8, -11], TEAL);
    c.beginPath(); c.arc(0, -30, 2.8, 0, TAU); c.fillStyle = TEAL; c.fill();
    c.strokeStyle = TEAL; c.lineCap = 'round'; c.lineWidth = 1.1;
    c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 1.2, -32); c.lineTo(i * 2.6, -35.5); } c.stroke();
    c.lineWidth = 2.4; c.beginPath(); c.moveTo(2.6, -26); c.lineTo(6.4, -36.5); c.stroke();
    c.beginPath(); c.arc(6.8, -39, 2.2, 0, TAU); c.fillStyle = '#fff'; c.fill();
    rect(c, -6.6, -25, 3.2, 4.6, '#1FA3B3');
  },
};

// ---------- pejalan kaki (asal = telapak kaki, tinggi ± 30 satuan, menghadap +x) ----------
type Kind = 'traveler' | 'lady' | 'photo' | 'kid';
const SKIN = ['#F0C4A0', '#D9A17A', '#B9825C', '#F5D3B5'];
function limb(c: Ctx, x0: number, y0: number, len: number, ang: number, w: number, col: string) {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.sin(ang) * len, y0 + Math.cos(ang) * len); c.stroke();
}
function walker(c: Ctx, kind: Kind, ph: number, skin: string) {
  const sw = Math.sin(ph), bob = -Math.abs(Math.cos(ph)) * 0.9;
  c.save(); c.translate(0, bob);
  const hipY = -13.5, shY = -23.5;
  if (kind === 'kid') {                                                   // balon di belakang tangan anak
    c.save(); c.scale(.74, .74);
    c.strokeStyle = 'rgba(16,78,146,.55)'; c.lineWidth = .8; c.beginPath(); c.moveTo(7, -20); c.quadraticCurveTo(10, -34, 8 + sw * 1.5, -46); c.stroke();
    c.beginPath(); c.ellipse(8 + sw * 1.5, -52, 5.2, 6.4, 0, 0, TAU); c.fillStyle = GREEN; c.fill();
    c.restore(); c.scale(.74, .74);
  }
  const pants = kind === 'lady' ? skin : kind === 'photo' ? NAVY : '#3277BC';
  if (kind !== 'lady') { limb(c, -.4, hipY, 13.5, -sw * .62, 3.6, pants); limb(c, .4, hipY, 13.5, sw * .62, 3.6, pants); }
  else { limb(c, -.4, -9, 9, -sw * .5, 2.6, skin); limb(c, .4, -9, 9, sw * .5, 2.6, skin); }
  if (kind === 'traveler') { c.fillStyle = GREEN; c.beginPath(); c.roundRect(-8, shY + 1, 6.6, 11, 2.2); c.fill(); c.fillStyle = 'rgba(16,78,146,.25)'; c.fillRect(-8, shY + 6, 6.6, 1); }
  const shirt = kind === 'traveler' ? NAVY : kind === 'lady' ? TEAL : kind === 'photo' ? '#fff' : SKY;
  if (kind === 'lady') {                                                  // gaun
    limb(c, .4, shY, 9.5, sw * .5 + .05, 2.6, skin);
    poly(c, [-3, shY + 1, 3.4, shY + 1, 6.6, -8.5, -6.2, -8.5], TEAL);
    limb(c, 0, shY + 1, 9, -sw * .5, 2.6, skin);
  } else {
    limb(c, 0, shY + 1.5, 9, -sw * .8, 2.8, kind === 'photo' ? '#fff' : shirt);
    c.strokeStyle = shirt; c.lineWidth = 5.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, hipY + 1); c.lineTo(.7, shY); c.stroke();
    limb(c, .3, shY + 1.5, 9, sw * .8, 2.8, kind === 'photo' ? '#fff' : shirt);
  }
  if (kind === 'photo') { c.fillStyle = '#0B2F5C'; c.beginPath(); c.roundRect(2.6, shY + 7 - sw * .6, 5.4, 3.6, 1); c.fill(); c.beginPath(); c.arc(7.1, shY + 8.8 - sw * .6, 1, 0, TAU); c.fillStyle = SKY; c.fill(); }
  c.beginPath(); c.arc(1.2, -28.2, 3.5, 0, TAU); c.fillStyle = skin; c.fill();
  if (kind === 'traveler') { c.beginPath(); c.ellipse(1, -30.2, 5.4, 1.4, 0, 0, TAU); c.fillStyle = SKY; c.fill(); c.beginPath(); c.arc(1, -30.4, 3.2, Math.PI, 0); c.fill(); }
  else if (kind === 'lady') { c.beginPath(); c.ellipse(.8, -30.4, 7, 1.7, 0, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(.8, -30.6, 3.6, Math.PI, 0); c.fill(); rect(c, -4, -30.3, 8, 1.1, GREEN); }
  else if (kind === 'photo') { c.beginPath(); c.arc(1, -29.6, 3.7, Math.PI * 1.05, Math.PI * 1.95); c.fillStyle = NAVY; c.fill(); rect(c, 1, -30.3, 5, 1.2, NAVY); }
  else { c.beginPath(); c.arc(1.2, -29.4, 3.5, Math.PI * 1.05, Math.PI * 1.95); c.fillStyle = '#0B2F5C'; c.fill(); }
  c.restore();
}

// ---------- komponen ----------
type Cloud = { a: number; f: number; sz: number; v: number };
const CLOUDS: Cloud[] = [
  { a: -2.55, f: 1.2, sz: 1, v: .010 }, { a: -2.0, f: 1.31, sz: .8, v: .012 }, { a: -1.5, f: 1.17, sz: 1.15, v: .009 },
  { a: -1.0, f: 1.3, sz: .85, v: .011 }, { a: -.55, f: 1.2, sz: 1.05, v: .010 },
];
const WALKERS: { kind: Kind; skin: string; gap: number; cad: number }[] = [
  { kind: 'traveler', skin: SKIN[1], gap: 0, cad: 6 }, { kind: 'lady', skin: SKIN[0], gap: 1, cad: 6.4 },
  { kind: 'kid', skin: SKIN[3], gap: 1.8, cad: 8 }, { kind: 'photo', skin: SKIN[2], gap: 2.9, cad: 5.7 },
];

export default function WorldWalk({ clouds = true, labels = true }: { clouds?: boolean; labels?: boolean } = {}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d');
    if (!g) return;
    const c: Ctx = g, host = cv.parentElement as HTMLElement;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const R_ = rings(), GR = grid();
    const PL = PLACES.map(p => ({ p, v: unit(p.lon, p.lat), label: 0 }));
    let w = 0, h = 0, cx = 0, cy = 0, R = 300, S = 1, a0 = -2.8, a1 = -1.2, raf = 0, vis = true, last = 0, t = 0;
    let yaw = -1.95, lastW = 0, lastH = 0;
    const PITCH = -0.45, ROLL = -0.3, cP = Math.cos(PITCH), sP = Math.sin(PITCH), cR = Math.cos(ROLL), sR = Math.sin(ROLL);
    const T = [0, 0, 0];
    let cY = 1, sY = 0;
    const tf = (x: number, y: number, z: number) => {                    // putar bujur, miringkan ke penonton, lalu poros condong (roll)
      const x1 = x * cY + z * sY, z1 = -x * sY + z * cY;
      const y2 = y * cP - z1 * sP, z2 = y * sP + z1 * cP;
      T[0] = x1 * cR - y2 * sR; T[1] = x1 * sR + y2 * cR; T[2] = z2;
    };

    const size = () => {
      lastW = cv.offsetWidth; lastH = cv.offsetHeight; w = lastW; h = lastH;
      const dpr = Math.min(devicePixelRatio || 1, w < 761 ? 1.75 : 2);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (w >= 761) { R = clamp(Math.min(w * 0.34, h * 0.74), 290, 640); cx = w - R * 0.36; cy = h + R * 0.02; }
      else {
        const cap = parseFloat(getComputedStyle(host).paddingBottom) || 230;
        R = w * 0.64; cx = w * 0.6; cy = h - cap + R;
      }
      S = clamp(R / 440, 0.95, 1.5);
      // busur tepi bola yang terlihat di dalam kanvas: tempat para pejalan kaki berjalan
      let lo = 1e9, hi = -1e9;
      for (let a = -Math.PI; a <= 0; a += 0.005) {
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        if (x > 8 && x < w - 8 && y > 70 && y < h - 8) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
      }
      if (lo > hi) { lo = -2.6; hi = -1.4; }
      a0 = Math.max(lo, -2.5); a1 = Math.min(hi, -1.25); if (a1 - a0 < .3) { a0 = lo; a1 = hi; }
    };

    // jalur tertutup satu cincin daratan, dipotong di cakrawala (titik tersembunyi dijepit ke tepi bola)
    const ringPath = (ring: Float32Array) => {
      const n = ring.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
      let i0 = -1;
      for (let i = 0; i < n; i++) { tf(ring[i * 3], ring[i * 3 + 1], ring[i * 3 + 2]); X[i] = T[0]; Y[i] = T[1]; Z[i] = T[2]; if (T[2] >= 0 && i0 < 0) i0 = i; }
      if (i0 < 0) return;
      const P = (x: number, y: number) => c.lineTo(cx + x * R, cy - y * R);
      c.moveTo(cx + X[i0] * R, cy - Y[i0] * R);
      let exitA = 0;
      for (let k = 1; k <= n; k++) {
        const cur = (i0 + k) % n, prev = (i0 + k - 1) % n, vc = Z[cur] >= 0, vp = Z[prev] >= 0;
        if (vc && vp) { P(X[cur], Y[cur]); continue; }
        if (!vc && !vp) continue;
        const tt = Z[prev] / (Z[prev] - Z[cur]);
        let x = X[prev] + tt * (X[cur] - X[prev]), y = Y[prev] + tt * (Y[cur] - Y[prev]); const m = Math.hypot(x, y) || 1; x /= m; y /= m;
        const ang = Math.atan2(-y, x);
        if (vp && !vc) { P(x, y); exitA = ang; }
        else {
          const d = ((ang - exitA + Math.PI * 3) % TAU) - Math.PI;
          for (let u = 0.1; u < 1; u += 0.1) { const aa = exitA + d * u; c.lineTo(cx + Math.cos(aa) * R, cy + Math.sin(aa) * R); }
          P(x, y); P(X[cur], Y[cur]);
        }
      }
      c.closePath();
    };

    const cloud = (x: number, y: number, s: number, al: number) => {
      c.save(); c.globalAlpha = al; c.shadowColor = 'rgba(16,78,146,.22)'; c.shadowBlur = 10 * s; c.shadowOffsetY = 3 * s; c.fillStyle = '#fff';
      c.beginPath(); c.arc(x - 9 * s, y, 6 * s, 0, TAU); c.arc(x, y - 4 * s, 8.5 * s, 0, TAU); c.arc(x + 10 * s, y - .5 * s, 6.5 * s, 0, TAU); c.rect(x - 9 * s, y - 1 * s, 19 * s, 6 * s); c.fill(); c.restore();
    };

    const paint = () => {
      c.clearRect(0, 0, w, h);
      if (cy - R > h + 40) return;
      // lapisan cahaya di sekeliling bola
      const gl = c.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.2);
      gl.addColorStop(0, 'rgba(64,191,255,.42)'); gl.addColorStop(1, 'rgba(64,191,255,0)');
      c.fillStyle = gl; c.beginPath(); c.arc(cx, cy, R * 1.2, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.clip();
      // laut
      const oc = c.createRadialGradient(cx - R * .38, cy - R * .52, R * .05, cx - R * .1, cy - R * .2, R * 1.25);
      oc.addColorStop(0, SKY); oc.addColorStop(.38, DEEP); oc.addColorStop(1, NAVY);
      c.fillStyle = oc; c.fillRect(cx - R, cy - R, R * 2, R * 2);
      // garis bujur/lintang (hanya sisi depan)
      c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; c.beginPath();
      for (const l of GR) {
        let pen = false;
        for (let i = 0; i < l.length; i += 3) {
          tf(l[i], l[i + 1], l[i + 2]);
          if (T[2] < 0) { pen = false; continue; }
          const x = cx + T[0] * R, y = cy - T[1] * R;
          if (pen) c.lineTo(x, y); else { c.moveTo(x, y); pen = true; }
        }
      }
      c.stroke();
      // daratan: gradasi toska → hijau seperti ikon Edge
      c.beginPath(); for (const r of R_) ringPath(r);
      const ld = c.createLinearGradient(cx - R * .9, cy - R * .8, cx + R * .7, cy + R * .6);
      ld.addColorStop(0, '#22B4D0'); ld.addColorStop(.5, '#34CB9A'); ld.addColorStop(1, GREEN);
      c.fillStyle = ld; c.fill();
      c.strokeStyle = 'rgba(255,255,255,.38)'; c.lineWidth = 1.1; c.lineJoin = 'round'; c.stroke();
      // bayangan lembut agar terasa bulat
      const sh = c.createRadialGradient(cx - R * .45, cy - R * .55, R * .2, cx, cy, R * 1.08);
      sh.addColorStop(0, 'rgba(255,255,255,.05)'); sh.addColorStop(.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(6,36,84,.55)');
      c.fillStyle = sh; c.fillRect(cx - R, cy - R, R * 2, R * 2);
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.4; c.beginPath(); c.arc(cx, cy, R - .7, 0, TAU); c.stroke();

      // awan mengitari bola
      for (const k of clouds ? CLOUDS : []) {
        const a = k.a + t * k.v, rr = R * k.f, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (x < -40 || x > w + 40 || y < 60 || y > h) continue;
        cloud(x, y, S * 1.25 * k.sz, .97);
      }

      // tempat indah: urut dari yang terjauh, berdiri tegak mengikuti arah normal permukaan
      type Q = { x: number; y: number; ux: number; uy: number; z: number; al: number; k: number; i: number; ang: number };
      const qs: Q[] = [];
      PL.forEach((o, i) => {
        tf(o.v[0], o.v[1], o.v[2]);
        const r = Math.hypot(T[0], T[1]);
        if (T[2] <= 0.02) return;
        // dekat tepi: tegak lurus permukaan; di tengah piringan: condong ke atas layar supaya tetap terbaca
        const bl = smooth(.08, .55, r), nx = r > 1e-4 ? T[0] / r : 0, ny = r > 1e-4 ? -T[1] / r : -1;
        let ux = nx * bl, uy = ny * bl - (1 - bl); const m = Math.hypot(ux, uy) || 1; ux /= m; uy /= m;
        const al = smooth(0, .16, T[2]) * (.88 + .12 * smooth(.3, .7, r));
        qs.push({ x: cx + T[0] * R, y: cy - T[1] * R, ux, uy, z: T[2], al, k: .62 + .38 * smooth(.3, .95, r), i, ang: Math.atan2(uy, ux) });
      });
      qs.sort((p, q) => q.z - p.z);
      // satu label saja yang aktif: tempat terdekat dengan arah "atas-kiri" busur
      let best = -1, bd = 9;
      if (labels) for (const q of qs) { const d = Math.abs(Math.atan2(Math.sin(q.ang + 2.0), Math.cos(q.ang + 2.0))); if (d < bd && q.al > .6 && q.x > 20 && q.x < w - 40 && q.y > 140 && q.y < h - 30) { bd = d; best = q.i; } }
      PL.forEach((o, i) => { o.label += ((i === best ? 1 : 0) - o.label) * .08; });
      for (const q of qs) {
        if (q.x < -60 || q.x > w + 60 || q.y < 20 || q.y > h + 80) continue;
        c.save(); c.translate(q.x, q.y); c.rotate(Math.atan2(q.ux, -q.uy)); c.scale(S * 1.25, S * 1.25 * q.k);
        c.globalAlpha = q.al; c.shadowColor = 'rgba(6,36,84,.28)'; c.shadowBlur = 6; c.shadowOffsetY = 1.5;
        ART[PL[q.i].p.art](c); c.restore();
      }
      // pejalan kaki di tepi bola
      const span = a1 - a0, gap = (50 * S) / R, grp = ((t * 30 * S) / R + span * .42) % (span + 4 * gap + .2);
      WALKERS.forEach((wk, i) => {
        const th = a0 - 0.12 + grp - wk.gap * gap;
        if (th < a0 - .01 || th > a1 + .01) return;
        const al = smooth(0, .12, (th - a0) / span) * (1 - smooth(.88, 1, (th - a0) / span));
        const x = cx + Math.cos(th) * (R - 1.5), y = cy + Math.sin(th) * (R - 1.5);
        c.save(); c.translate(x, y); c.rotate(th + Math.PI / 2); c.scale(S * 1.2, S * 1.2); c.globalAlpha = al;
        c.shadowColor = 'rgba(6,36,84,.3)'; c.shadowBlur = 4; c.shadowOffsetY = 1;
        walker(c, wk.kind, t * wk.cad + i * 1.7, wk.skin); c.restore();
      });
      // label tempat
      if (labels) for (const q of qs) {
        const o = PL[q.i];
        if (o.label < .03 || q.x < 10 || q.x > w - 10) continue;
        const hgt = 46 * S * 1.25 * q.k + 14, lx = q.x + q.ux * hgt, ly = q.y + q.uy * hgt;
        c.save(); c.globalAlpha = o.label * q.al; c.font = `600 ${Math.round(12 * clamp(S, .95, 1.15))}px Inter,system-ui,sans-serif`;
        const tw = c.measureText(o.p.name).width + 18, bx = clamp(lx - tw / 2, 8, w - tw - 8), by = ly - 11;
        c.fillStyle = 'rgba(255,255,255,.96)'; c.shadowColor = 'rgba(16,78,146,.22)'; c.shadowBlur = 10; c.shadowOffsetY = 2;
        c.beginPath(); c.roundRect(bx, by, tw, 22, 11); c.fill(); c.shadowColor = 'transparent';
        c.fillStyle = NAVY; c.textBaseline = 'middle'; c.fillText(o.p.name, bx + 9, by + 11.5); c.restore();
      }
    };

    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (!vis || document.hidden) { last = 0; return; }
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; t += dt;
      yaw -= dt * 0.085; cY = Math.cos(yaw); sY = Math.sin(yaw);        // permukaan bergerak ke kiri, sehingga para pejalan kaki berjalan "maju" ke kanan
      paint();
    };
    const rs = () => { if (cv.offsetWidth !== lastW || Math.abs(cv.offsetHeight - lastH) > 60) { size(); if (reduce) paint(); } };
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; }, { threshold: 0 });
    io.observe(host);
    cY = Math.cos(yaw); sY = Math.sin(yaw);
    size();
    if (reduce) { t = 6; paint(); } else raf = requestAnimationFrame(step);
    addEventListener('resize', rs);
    return () => { cancelAnimationFrame(raf); io.disconnect(); removeEventListener('resize', rs); };
  }, []);
  return <canvas className="ww" ref={ref} aria-hidden="true" />;
}
