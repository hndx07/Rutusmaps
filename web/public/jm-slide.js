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
    sync();
  } catch (e) {}
})();
