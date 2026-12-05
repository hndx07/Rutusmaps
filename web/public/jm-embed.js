/* Pemutar video tersemat Jendela Maps: YouTube, TikTok, Instagram.
   Klik-untuk-memuat: sebelum tombol putar ditekan, TIDAK ada permintaan ke pihak ketiga (tanpa cookie, tanpa IP pengunjung terkirim).
   Keamanan: skrip ini tidak membaca URL dari HTML. Ia hanya mengambil data-vid + data-ref, memvalidasi ulang dengan regex ketat,
   lalu membangun URL iframe dari templat tetap. iframe di-sandbox tanpa izin menavigasi halaman induk. */
(function () {
  var RE = { youtube: /^[A-Za-z0-9_-]{11}$/, tiktok: /^\d{8,25}$/, instagram: /^(?:p|reel|tv)\/[A-Za-z0-9_-]{5,30}$/ };
  var SRC = {
    youtube: function (r) { return 'https://www.youtube-nocookie.com/embed/' + r + '?rel=0&modestbranding=1&playsinline=1&autoplay=1'; },
    tiktok: function (r) { return 'https://www.tiktok.com/embed/v2/' + r; },
    instagram: function (r) { return 'https://www.instagram.com/' + r + '/embed/'; }
  };
  var NAME = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };
  function load(fig) {
    var p = fig.getAttribute('data-vid') || '', r = fig.getAttribute('data-ref') || '';
    if (!Object.prototype.hasOwnProperty.call(RE, p) || !RE[p].test(r)) return;
    var box = fig.querySelector('.vbox'); if (!box || box.querySelector('iframe')) return;
    var f = document.createElement('iframe');
    f.src = SRC[p](r);
    f.title = 'Video ' + NAME[p];
    f.loading = 'lazy';
    f.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube menolak pemutaran bila tanpa referrer
    f.allow = p === 'youtube' ? 'autoplay; fullscreen; picture-in-picture; encrypted-media' : 'fullscreen';
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation');
    box.textContent = '';
    box.appendChild(f);
    fig.classList.add('vid-on');
  }
  document.addEventListener('click', function (e) {
    var t = e.target, b = t && t.closest ? t.closest('.vid .vbtn') : null;
    if (!b) return;
    e.preventDefault();
    var fig = b.closest('.vid'); if (fig) load(fig);
  });
})();
