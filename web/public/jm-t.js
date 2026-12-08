/* Pengirim statistik pengunjung Jendela Maps (first-party, tanpa cookie, tanpa fingerprint).
   ID acak pengunjung di localStorage (kedaluwarsa 30 hari); ID sesi di sessionStorage (jeda 30 menit = sesi baru). Menghormati DNT/GPC. */
(function () {
  /* Skeleton gambar: tandai img.im yang sudah termuat (atau gagal) dengan .ld agar denyut di /jm.css berhenti.
     Gambar yang sudah selesai sebelum skrip ini jalan ditandai dulu, baru html.jm-js dinyalakan (tanpa kedip). */
  try {
    var done = function (im) { if (im && im.classList && im.classList.contains('im')) im.classList.add('ld'); };
    var imgs = document.querySelectorAll('img.im');
    for (var i = 0; i < imgs.length; i++) if (imgs[i].complete) done(imgs[i]);
    document.addEventListener('load', function (e) { done(e.target); }, true);
    document.addEventListener('error', function (e) { done(e.target); }, true);
    document.documentElement.classList.add('jm-js');
  } catch (e) {}

  try {
    if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    var rnd = function () { var a = new Uint8Array(12); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return (b % 36).toString(36); }).join('') + Date.now().toString(36); };
    var now = Date.now(), v, s, ls = window.localStorage, ss = window.sessionStorage;
    try { var o = JSON.parse(ls.getItem('jm_v') || 'null'); if (o && o.id && o.exp > now) v = o.id; } catch (e) {}
    if (!v) { v = rnd(); try { ls.setItem('jm_v', JSON.stringify({ id: v, exp: now + 30 * 864e5 })); } catch (e) {} }
    try { var q = JSON.parse(ss.getItem('jm_s') || 'null'); if (q && q.id && now - q.t < 30 * 6e4) s = q.id; } catch (e) {}
    if (!s) s = rnd();
    try { ss.setItem('jm_s', JSON.stringify({ id: s, t: now })); } catch (e) {}
    var send = function (o) { o.v = v; o.s = s; var b = JSON.stringify(o); if (!(navigator.sendBeacon && navigator.sendBeacon('/api/jm/collect', new Blob([b], { type: 'text/plain' })))) fetch('/api/jm/collect', { method: 'POST', body: b, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(function () {}); };
    send({ t: 'pv', p: location.pathname, r: document.referrer || '' });
    var shown = document.visibilityState === 'visible' ? now : 0, acc = 0, sent = false;
    var flush = function () { if (shown) { acc += Date.now() - shown; shown = 0; } if (acc > 500 && !sent) { sent = true; send({ t: 'leave', ms: acc }); } };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); else if (!sent) shown = Date.now(); });
    window.addEventListener('pagehide', flush);
  } catch (e) {}

  /* Replikasi alur Hero SPA terbaru untuk hero SSR Jendela Maps. */
  try {
    var hero = document.querySelector('.jm-hero');
    if (!hero || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var body = hero.querySelector('.hero-in'), globe = hero.querySelector('.jm-globe'), corners = hero.querySelector('.jm-corners');
    if (!body || !globe || !corners) return;
    var height = hero.offsetHeight, raf = 0, last = -1;
    var resize = new ResizeObserver(function () { height = hero.offsetHeight; });
    resize.observe(hero);
    var draw = function () {
      raf = 0;
      var y = window.scrollY || 0, p = Math.max(0, Math.min(1, y / (height * .55)));
      if (p === last) return;
      last = p;
      body.style.transform = 'translate3d(0,' + (-p * 80).toFixed(1) + 'px) scale(' + (1 - p * .06).toFixed(3) + ')';
      body.style.opacity = String(Math.max(0, Math.min(1, 1 - p * 1.25)));
      globe.style.transform = 'translate3d(0,' + (p * 70).toFixed(1) + 'px,0)';
      corners.style.setProperty('--cut', (28 * Math.max(0, Math.min(1, 1 - y / (height * .4)))).toFixed(1) + 'px');
    };
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(draw); }, { passive: true });
    draw();
  } catch (e) {}
})();
