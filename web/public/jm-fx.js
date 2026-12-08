/* Efek beranda Jendela Maps: blok muncul bergantian dari bawah saat digulir (seperti landing RUtusdev lama).
   Hanya transform + opacity. Tanpa JavaScript atau dengan "kurangi gerakan", semua konten langsung tampil. Hero tidak ikut. */
(function () {
  try {
    if (!document.body.classList.contains('home')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    var SEL = 'main .tile,main .sec-h,main .sec>h2,main .sec .chips.big,main .card,main .hi,main .sp-l>*,main .ar-c';
    var els = Array.prototype.slice.call(document.querySelectorAll(SEL));
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var t = e.target; io.unobserve(t); t.classList.add('in');
        setTimeout(function () { t.classList.remove('rv', 'in'); }, 1100 + Number(t.style.getPropertyValue('--i') || 0) * 90);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (t) {
      var sib = Array.prototype.filter.call(t.parentElement.children, function (x) { return x.matches(SEL); });
      t.style.setProperty('--i', String(Math.min(5, Math.max(0, sib.indexOf(t)))));
      t.classList.add('rv'); io.observe(t);
    });
    // Garis kemajuan scroll di tepi atas (biru → hijau Edge)
    var bar = document.createElement('div'); bar.className = 'sprog'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
    var raf = 0, upd = function () { raf = 0; var m = document.documentElement.scrollHeight - innerHeight; bar.style.setProperty('--p', m > 0 ? Math.min(1, scrollY / m).toFixed(4) : '0'); };
    var req = function () { if (!raf) raf = requestAnimationFrame(upd); };
    addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); req();
  } catch (e) {}
})();
