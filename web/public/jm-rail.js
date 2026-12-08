/* Slider geser beranda Jendela Maps: Spotlight (tempat paling sering dikunjungi) dan Artikel terbaru.
   Geser/swipe memakai scroll-snap bawaan peramban; skrip ini hanya menyalakan tombol panah, penghitung, bilah kemajuan, dan filter.
   Tanpa JS semua kartu tetap tampil dan bisa digeser. */
(function () {
  try {
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var roots = document.querySelectorAll('[data-rail]');
    for (var r = 0; r < roots.length; r++) init(roots[r]);
  } catch (e) {}

  /* Sudut atas Spotlight: oval → kotak saat digulir ke atas layar (mekanisme --s yang sama dengan sudut bawah hero; /jm-globe.js). */
  try {
    var sp = document.querySelector('.sp-full'), cor = sp && sp.querySelector('.corners');
    if (cor && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var raf2 = 0;
      var upd = function () {
        raf2 = 0;
        var t = sp.getBoundingClientRect().top, s = Math.max(0, Math.min(1, t / (innerHeight * 0.4)));
        cor.style.setProperty('--s', s.toFixed(3));
      };
      var rq = function () { if (!raf2) raf2 = requestAnimationFrame(upd); };
      addEventListener('scroll', rq, { passive: true }); addEventListener('resize', rq); upd();
    }
  } catch (e) {}
  function init(root) {
    var tr = root.querySelector('.rx-tr'); if (!tr) return;
    var all = Array.prototype.slice.call(tr.children);
    var prev = root.querySelector('.rx-prev'), next = root.querySelector('.rx-next');
    var bar = root.querySelector('.rx-p i'), num = root.querySelector('.rx-n');
    var fbox = root.querySelector('.rx-f'), chips = fbox ? Array.prototype.slice.call(fbox.querySelectorAll('button')) : [];
    var raf = 0;
    var vis = function () { return all.filter(function (x) { return !x.hidden; }); };
    var step = function () {
      var c = vis()[0]; if (!c) return 300;
      var cs = getComputedStyle(tr), g = parseFloat(cs.columnGap || cs.gap) || 0;
      return c.offsetWidth + g;
    };
    var by = function (d) {
      var max = tr.scrollWidth - tr.clientWidth, x = tr.scrollLeft, beh = reduce ? 'auto' : 'smooth';
      if (max <= 2) return;
      /* berputar: di kartu terakhir "berikutnya" kembali ke awal, di kartu pertama "sebelumnya" lompat ke akhir */
      if (d > 0 && x >= max - 2) tr.scrollTo({ left: 0, behavior: beh });
      else if (d < 0 && x <= 2) tr.scrollTo({ left: max, behavior: beh });
      else tr.scrollBy({ left: d * step(), behavior: beh });
    };
    var sync = function () {
      raf = 0;
      var list = vis(), max = tr.scrollWidth - tr.clientWidth, x = tr.scrollLeft;
      var atStart = x <= 2, atEnd = max <= 2 || x >= max - 2;
      var still = max <= 2; /* tombol selalu aktif (berputar) kecuali tidak ada yang bisa digeser */
      if (prev) { prev.hidden = false; prev.disabled = still; }
      if (next) { next.hidden = false; next.disabled = still; }
      if (bar) bar.style.setProperty('--p', (tr.scrollWidth > 0 ? Math.min(1, (x + tr.clientWidth) / tr.scrollWidth) : 1).toFixed(4));
      if (num && list.length) {
        var i = atEnd && max > 2 ? list.length : Math.min(list.length, Math.round(x / step()) + 1);
        num.firstElementChild.textContent = String(i);
        num.lastElementChild.textContent = ' / ' + list.length;
      }
    };
    var req = function () { if (!raf) raf = requestAnimationFrame(sync); };
    tr.addEventListener('scroll', req, { passive: true });
    addEventListener('resize', req);
    if (prev) prev.addEventListener('click', function () { by(-1); });
    if (next) next.addEventListener('click', function () { by(1); });
    tr.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); by(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); by(-1); }
    });
    if (fbox) {
      fbox.hidden = false;
      chips.forEach(function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-f') || '';
          chips.forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
          all.forEach(function (li) { li.hidden = !!k && (' ' + (li.getAttribute('data-k') || '') + ' ').indexOf(' ' + k + ' ') < 0; });
          tr.scrollTo({ left: 0, behavior: 'auto' }); sync();
        });
      });
    }
    sync();
  }
})();
