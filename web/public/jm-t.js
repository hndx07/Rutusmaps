/* Pengirim statistik pengunjung Jendela Maps (first-party, tanpa cookie, tanpa fingerprint).
   ID acak pengunjung di localStorage (kedaluwarsa 30 hari); ID sesi di sessionStorage (jeda 30 menit = sesi baru). Menghormati DNT/GPC. */
(function () {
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
})();
