/**
 * js/common.js
 * Utilitas bersama: sesi, navigasi, format uang, toast, ikon, helper DOM.
 */

const kd = {
  token: () => localStorage.getItem('kd_token'),
  user: () => {
    try { return JSON.parse(localStorage.getItem('kd_user') || 'null'); }
    catch { return null; }
  },
  save(token, user) {
    localStorage.setItem('kd_token', token);
    localStorage.setItem('kd_user', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('kd_token');
    localStorage.removeItem('kd_user');
  }
};

function kdPageReady() {
  document.dispatchEvent(new CustomEvent('kd:ready'));
}

function goTo(url) {
  if (window.kdShowLoader) kdShowLoader();
  window.location.href = url;
}

function requireLogin() {
  if (!kd.token()) goTo('/login');
}

function redirectIfLoggedIn() {
  if (kd.token()) goTo('/dashboard');
}

function requireAdmin() {
  const u = kd.user();
  if (!u || u.role !== 'admin') goTo('/dashboard');
}

function logout() {
  if (window.kdShowLoader) kdShowLoader();
  Api.logout().catch(() => {});
  kd.clear();
  window.location.href = '/';
}

function formatRp(n, compact) {
  const num = Number(n || 0);
  if (compact && num >= 1e9) return 'Rp ' + (num / 1e9).toFixed(1) + ' M';
  if (compact && num >= 1e6) return 'Rp ' + (num / 1e6).toFixed(1) + ' Jt';
  return 'Rp ' + num.toLocaleString('id-ID');
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatMinggu(m) {
  if (!m) return '-';
  const d = new Date(m + 'T00:00:00');
  return 'Minggu, ' + d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function initials(name) {
  return String(name || '?').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

function $(sel, root) { return (root || document).querySelector(sel); }
function $all(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

/* --------------------- Toast --------------------- */

let toastZone = null;

function showToast(message, type) {
  if (!toastZone) {
    toastZone = document.createElement('div');
    toastZone.className = 'toast-zone';
    document.body.appendChild(toastZone);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'err' ? 'err' : 'ok');
  el.textContent = message;
  toastZone.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s, transform .3s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(20px)';
    setTimeout(() => el.remove(), 300);
  }, 3400);
}

/* --------------------- Sidebar & topbar --------------------- */

function sidebarHtml(user) {
  const active = (p) => (location.pathname === p ? 'active' : '');
  const adminNav = user && user.role === 'admin' ? `
    <a class="nav-item ${active('/admin')}" href="/admin">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/></svg>
      Persetujuan Kas
    </a>` : '';
  return `
    <aside class="sidebar" id="sidebar">
      <div class="brand">
        <div class="logo">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M5 10V6h14v4M5 10v10h14V10"/><path d="M9 14h6"/></svg>
        </div>
        <div class="t">Kas Desa<small>${esc(user.namaDesa || 'Desa')}</small></div>
      </div>

      <a class="nav-item ${active('/dashboard')}" href="/dashboard">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>
        Dashboard
      </a>
      <a class="nav-item ${active('/kas')}" href="/kas">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.5c0-1 1.3-1.6 3-1.6s3 .6 3 1.6-1.3 1.5-3 2-3 .8-3 2 1.3 1.6 3 1.6 3-.6 3-1.6"/></svg>
        Stor Kas
      </a>
      <a class="nav-item ${active('/profile')}" href="/profile">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>
        Profil
      </a>
      ${adminNav}

      <div class="foot">
        <div class="side-user">
          <div class="avatar">${esc(initials(user.nama))}</div>
          <div>
            <div class="n">${esc(user.nama)}</div>
            <div class="r">${user.role === 'admin' ? 'Administrator' : 'Warga · RT ' + esc(user.noRumah)}</div>
          </div>
        </div>
        <div class="nav-item" onclick="logout()">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>
          Keluar
        </div>
      </div>
    </aside>
    <div class="burger" onclick="openSidebar()">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
    </div>`;
}

function openSidebar() {
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  sb.classList.add('open');
  if (!document.getElementById('sidebar-scrim')) {
    const scrim = document.createElement('div');
    scrim.id = 'sidebar-scrim';
    scrim.className = 'sidebar-scrim';
    scrim.addEventListener('click', closeSidebar);
    document.body.appendChild(scrim);
  }
}

function closeSidebar() {
  const sb = document.getElementById('sidebar');
  if (sb) sb.classList.remove('open');
  const scrim = document.getElementById('sidebar-scrim');
  if (scrim) scrim.remove();
}

async function initAppShell() {
  const me = await Api.me();
  kd.save(kd.token(), me.user);
  const dash = await Api.dashboard();
  const user = { ...me.user, namaDesa: dash.desa.nama };
  const holder = $('#sidebar-slot') || $('#app-shell');
  if (holder) {
    holder.innerHTML = sidebarHtml(user);
    $all('#sidebar .nav-item').forEach(el => el.addEventListener('click', closeSidebar));
  }
  return user;
}

function renderTopbar(title, crumb) {
  const bar = $('#topbar');
  if (!bar) return;
  const user = kd.user() || {};
  const isAdmin = user.role === 'admin';
  bar.innerHTML = `
    <div>
      <h2>${title}</h2>
      <div class="crumb">${crumb}</div>
    </div>
    <div class="profile-menu" id="profile-menu">
      <button class="profile-trigger" id="profile-trigger" type="button" aria-haspopup="true" aria-expanded="false">
        <span class="profile-logo">${esc(initials(user.nama))}</span>
      </button>
      <div class="profile-dropdown" id="profile-dropdown">
        <div class="head">
          <div class="head-avatar">${esc(initials(user.nama))}</div>
          <div>
            <div class="n">${esc(user.nama)}</div>
            <div class="r">@${esc(user.username)} · ${isAdmin ? 'Administrator' : 'Warga'}</div>
          </div>
        </div>
        <a href="${isAdmin ? '/admin?tab=settings' : '/profile'}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
          Pengaturan
        </a>
        <a href="/profile">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>
          Info Profil
        </a>
        <button type="button" onclick="logout()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>
          Keluar
        </button>
      </div>
    </div>`;

  const menu = $('#profile-menu');
  const trigger = $('#profile-trigger');
  const toggle = (open) => {
    menu.classList.toggle('open', open);
    trigger.setAttribute('aria-expanded', String(open));
  };
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle(!menu.classList.contains('open'));
  });
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) toggle(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggle(false);
  });
}

/* --------------------- Modal helper --------------------- */

function openModal(html) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal">${html}</div>`;
  back.addEventListener('click', (e) => { if (e.target === back) back.remove(); });
  document.body.appendChild(back);
  return back;
}
