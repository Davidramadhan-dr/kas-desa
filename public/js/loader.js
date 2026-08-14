/**
 * js/loader.js
 * Animasi loading antar halaman (dark theme biru/hitam).
 * - Muncul segera saat halaman mulai dibuka.
 * - Sembunyi saat konten siap (event 'kd:ready' / window 'load').
 * - Muncul kembali sebelum pindah lewat tautan internal.
 */

(function () {
  var MIN_MS = 400;  // durasi minimal tampil agar animasi terasa halus
  var MAX_MS = 3500; // batas aman agar loader tidak menggantung
  var FADE = 350;    // durasi fade out

  var shownAt = 0;
  var done = false;
  var removed = false;

  function build() {
    if (document.getElementById('kd-loader')) return;
    var el = document.createElement('div');
    el.id = 'kd-loader';
    el.className = 'kd-loader';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="kd-loader-box">' +
        '<div class="kd-ring"><div class="kd-loader-logo">KD</div></div>' +
        '<div class="kd-loader-text">Kas Desa</div>' +
        '<div class="kd-loader-sub">Memuat halaman&hellip;</div>' +
      '</div>';
    document.documentElement.appendChild(el);
  }

  function show() {
    build();
    shownAt = Date.now();
    done = false;
    var el = document.getElementById('kd-loader');
    if (el) {
      el.classList.remove('kd-hide');
      el.setAttribute('aria-hidden', 'false');
    }
  }

  function hide() {
    var el = document.getElementById('kd-loader');
    if (!el || removed) return;
    var wait = Math.max(0, MIN_MS - (Date.now() - shownAt));
    setTimeout(function () {
      if (removed) return;
      el.classList.add('kd-hide');
      el.setAttribute('aria-hidden', 'true');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
        removed = true;
      }, FADE);
    }, wait);
  }

  function ready() {
    if (done) return;
    done = true;
    hide();
  }

  /* Tampil segera begitu halaman mulai dibuka */
  show();

  /* Sembunyikan saat konten siap atau halaman selesai dimuat */
  document.addEventListener('kd:ready', ready);
  window.addEventListener('load', ready);
  setTimeout(ready, MAX_MS);

  /* Saat mengeklik tautan internal -> tampilkan loader sebelum pindah */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (a.target === '_blank') return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || /^javascript:/i.test(href)) return;
    var url;
    try { url = new URL(a.href, location.href); }
    catch (err) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.hash) return;
    show();
  });

  window.kdShowLoader = show;
  window.kdHideLoader = hide;
  window.kdPageReady = ready;
})();
