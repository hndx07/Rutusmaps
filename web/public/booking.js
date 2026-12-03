// Pengirim formulir /booking. Berkas statis agar lolos CSP (script-src 'self'). Memakai endpoint & Turnstile yang sama dengan beranda.
(function () {
  var f = document.getElementById('booking-form'); if (!f) return;
  var st = document.getElementById('bk-status'), btn = f.querySelector('button[type=submit]'), box = document.getElementById('bk-ts'), key = f.getAttribute('data-sitekey'), wid, token = '';
  var say = function (m) { st.textContent = m; };
  try { var p = new URLSearchParams(location.search).get('pilih'), s = f.elements.service; if (p && s && Array.prototype.some.call(s.options, function (o) { return o.value === p; })) s.value = p; } catch (e) {}
  if (!key) { btn.disabled = true; say('Verifikasi keamanan belum aktif. Silakan hubungi kami lewat email.'); return; }
  var tries = 0, t = setInterval(function () {
    if (window.turnstile && !wid) { wid = window.turnstile.render(box, { sitekey: key, theme: 'light', action: 'lead', callback: function (v) { token = v; }, 'expired-callback': function () { token = ''; }, 'error-callback': function () { token = ''; } }); clearInterval(t); }
    else if (++tries > 75) { clearInterval(t); btn.disabled = true; say('Verifikasi keamanan tidak dapat dimuat. Nonaktifkan pemblokir iklan atau hubungi kami lewat email.'); }
  }, 200);
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = {}; new FormData(f).forEach(function (v, k) { d[k] = String(v); });
    if (!(d.name || '').trim() || !/^\S+@\S+\.\S+$/.test(d.email || '')) return say('Isi nama dan email yang valid.');
    var tok = (window.turnstile && window.turnstile.getResponse(wid)) || token; if (!tok) return say('Selesaikan verifikasi keamanan terlebih dulu.');
    d['cf-turnstile-response'] = tok; btn.disabled = true; say('Mengirim…');
    fetch(f.getAttribute('data-endpoint'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
      .then(function (r) {
        if (r.status === 429) return say('Terlalu banyak percobaan. Tunggu sebentar.');
        if (r.status === 503) return say('Verifikasi keamanan sedang tidak tersedia. Coba lagi nanti atau hubungi lewat email.');
        if (r.status === 400) return say('Verifikasi keamanan gagal atau kedaluwarsa. Centang ulang lalu kirim kembali.');
        if (!r.ok) return say('Gagal mengirim. Coba lagi, atau hubungi lewat email.');
        f.reset(); say('Terkirim. Kami akan menghubungi Anda segera.');
      })
      .catch(function () { say('Gagal mengirim. Coba lagi, atau hubungi lewat email.'); })
      .then(function () { btn.disabled = false; token = ''; if (window.turnstile && wid) window.turnstile.reset(wid); });
  });
})();
