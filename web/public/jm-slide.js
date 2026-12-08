/* Slide "Tempat pilihan" beranda Jendela Maps. Geser/swipe memakai scroll-snap bawaan peramban;
   skrip ini menyinkronkan titik penunjuk, tombol sebelumnya/berikutnya, dan penanda thumbnail (thumbnail adalah tautan langsung). Tanpa JS slide tetap bisa digeser. */
(function () {
  try {
    var root = document.querySelector('[data-fp]'); if (!root) return;
    var tr = root.querySelector('.fp-tr'), slides = tr ? Array.prototype.slice.call(tr.children) : [];
    if (slides.length < 2) return;
    var dots = Array.prototype.slice.call(root.querySelectorAll('.fp-dots button'));
    var thumbs = Array.prototype.slice.call(root.querySelectorAll('[data-fp-thumb]'));
    var prev = root.querySelector('.fp-prev'), next = root.querySelector('.fp-next');
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cur = 0, raf = 0;
    var go = function (i) { i = ((i % slides.length) + slides.length) % slides.length; /* berputar: akhir → awal, awal → akhir */ tr.scrollTo({ left: slides[i].offsetLeft - tr.offsetLeft, behavior: reduce ? 'auto' : 'smooth' }); };
    var sync = function () {
      raf = 0; var w = tr.clientWidth || 1, i = Math.max(0, Math.min(slides.length - 1, Math.round(tr.scrollLeft / w)));
      cur = i;
      dots.forEach(function (d, k) { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      thumbs.forEach(function (d, k) { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      if (prev) prev.disabled = false; if (next) next.disabled = false;
      slides.forEach(function (s, k) { var a = s.querySelectorAll('a'); for (var j = 0; j < a.length; j++) { if (k === i) { if (!a[j].classList.contains('fp-m')) a[j].removeAttribute('tabindex'); } else a[j].setAttribute('tabindex', '-1'); } });
    };
    tr.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
    addEventListener('resize', function () { go(cur); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { go(k); }); });
    /* thumbnail = tautan biasa ke halaman tempat; tidak dicegat */
    if (prev) { prev.hidden = false; prev.addEventListener('click', function () { go(cur - 1); }); }
    if (next) { next.hidden = false; next.addEventListener('click', function () { go(cur + 1); }); }
    tr.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); } });
    /* Berputar lewat geseran layar: slide terakhir + geser kiri → slide pertama; slide pertama + geser kanan → slide terakhir. */
    var tx = 0, ty = 0, sStart = false, sEnd = false, lastScroll = 0, wl = 0;
    var ends = function () { var m = tr.scrollWidth - tr.clientWidth, x = tr.scrollLeft; return { s: x <= 2, e: m > 2 && x >= m - 2 }; };
    tr.addEventListener('scroll', function () { lastScroll = Date.now(); }, { passive: true });
    tr.addEventListener('touchstart', function (ev) { var p = ev.touches[0]; tx = p.clientX; ty = p.clientY; var d = ends(); sStart = d.s; sEnd = d.e; }, { passive: true });
    tr.addEventListener('touchend', function (ev) {
      var p = ev.changedTouches[0], dx = p.clientX - tx, dy = p.clientY - ty;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0 && sEnd) go(cur + 1); else if (dx > 0 && sStart) go(cur - 1);
    }, { passive: true });
    tr.addEventListener('wheel', function (ev) {
      if (Math.abs(ev.deltaX) <= Math.abs(ev.deltaY) || Math.abs(ev.deltaX) < 30) return;
      var now = Date.now(); if (now - wl < 900 || now - lastScroll < 150) return;
      var d = ends();
      if (ev.deltaX > 0 && d.e) { wl = now; go(cur + 1); } else if (ev.deltaX < 0 && d.s) { wl = now; go(cur - 1); }
    }, { passive: true });
    sync();
  } catch (e) {}
})();
