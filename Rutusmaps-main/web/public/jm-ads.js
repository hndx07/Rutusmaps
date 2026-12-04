/* Persetujuan iklan + pemuat Google AdSense untuk Jendela Maps.
   - Hanya disertakan halaman bila ID AdSense diisi di Admin → Pengaturan → Iklan (atribut data-client).
   - Skrip AdSense TIDAK dimuat sebelum pengunjung menekan "Setuju". "Tolak", atau sinyal Do Not Track / Global Privacy Control
     (selama belum ada pilihan eksplisit), berarti tidak ada skrip iklan dan slot iklan disembunyikan.
   - Pilihan disimpan di localStorage (jm_consent) selama 180 hari; tombol .js-consent (footer & Kebijakan Privasi) membukanya lagi. */
(function () {
  var me = document.currentScript, client = me && me.getAttribute('data-client');
  if (!client || !/^ca-pub-\d{10,20}$/.test(client)) return;
  var KEY = 'jm_consent', TTL = 180 * 864e5, root = document.documentElement, banner = null, loaded = false;
  var stored = function () { try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && (o.v === 'granted' || o.v === 'denied') && o.t + TTL > Date.now()) return o.v; } catch (e) {} return ''; };
  var save = function (v) { try { localStorage.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {} };
  var clear = function () { try { localStorage.removeItem(KEY); } catch (e) {} };
  var optedOut = function () { return navigator.doNotTrack === '1' || !!navigator.globalPrivacyControl; };
  var slots = function () { return Array.prototype.slice.call(document.querySelectorAll('.ad')); };

  function watch(ad) { /* slot tanpa iklan (unfilled) disembunyikan agar tidak ada kotak kosong berlabel "Iklan" */
    var ins = ad.querySelector('ins'); if (!ins || !window.MutationObserver) return;
    new MutationObserver(function () { if (ins.getAttribute('data-ad-status') === 'unfilled') ad.classList.add('empty'); }).observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
  }
  function load() {
    if (loaded || !slots().length) return; loaded = true;
    var s = document.createElement('script');
    s.async = true; s.crossOrigin = 'anonymous'; s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    s.onerror = function () { slots().forEach(function (a) { a.classList.add('empty'); }); }; /* diblokir pemblokir iklan */
    document.head.appendChild(s);
    slots().forEach(function (ad) {
      watch(ad);
      var ins = ad.querySelector('ins.adsbygoogle');
      if (ins && !ins.getAttribute('data-jm')) { ins.setAttribute('data-jm', '1'); try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {} }
    });
  }
  function apply(v) {
    if (v === 'granted') { root.classList.add('ads-on'); load(); }
    else { root.classList.remove('ads-on'); }
  }
  function hide() { if (banner && banner.parentNode) banner.parentNode.removeChild(banner); banner = null; }
  function choose(v) { save(v); hide(); apply(v); }
  function show() {
    if (banner) return;
    banner = document.createElement('div'); banner.className = 'ck'; banner.setAttribute('role', 'dialog'); banner.setAttribute('aria-label', 'Persetujuan iklan');
    var p = document.createElement('p'); p.appendChild(document.createTextNode('Kami menampilkan iklan Google AdSense di sebagian artikel. Iklan memakai cookie pihak ketiga dan baru dimuat bila Anda setuju. '));
    var a = document.createElement('a'); a.href = '/kebijakan-privasi'; a.textContent = 'Kebijakan Privasi'; p.appendChild(a);
    var box = document.createElement('div');
    [['granted', 'Setuju', ''], ['denied', 'Tolak', 'alt']].forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = x[1]; if (x[2]) b.className = x[2];
      b.addEventListener('click', function () { choose(x[0]); }); box.appendChild(b);
    });
    banner.appendChild(p); banner.appendChild(box); document.body.appendChild(banner);
  }
  document.addEventListener('click', function (e) {
    var t = e.target; if (t && t.closest && t.closest('.js-consent')) { clear(); apply('denied'); show(); }
  });
  var v = stored();
  if (v) apply(v); else if (optedOut()) apply('denied'); else { apply('denied'); show(); }
})();
