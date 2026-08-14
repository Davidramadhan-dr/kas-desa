/**
 * js/dashboard.js
 * Logika halaman dashboard: statistik, tentang desa, kas per warga,
 * serta riwayat setoran mingguan.
 */

function statusPill(s) {
  const map = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak' };
  return `<span class="pill ${esc(s)}">${esc(map[s] || s)}</span>`;
}

async function loadDashboard() {
  const [me, stats, dash] = await Promise.all([Api.me(), Api.kasStats(), Api.dashboard()]);
  const user = { ...me.user, namaDesa: dash.desa.nama };
  kd.save(kd.token(), user);

  renderTopbar('Dashboard', 'Ringkasan kas desa & setoran Anda');

  const s = stats.stats;
  const statData = [
    { ic: 'amber', icon: 'M3 17l5-5 4 4 8-9M14 7h6v6', lbl: 'Total Kas Terkumpul', val: formatRp(s.totalKas), small: 'sejak awal' },
    { ic: '', icon: 'M3 10h18M5 10V6h14v4M5 10v10h14V10', lbl: 'Kas Bulan ' + s.bulanLabel, val: formatRp(s.totalKasBulanIni), small: s.jumlahTransaksiBulanIni + ' transaksi' },
    { ic: '', icon: 'M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z', lbl: 'Kas Saya Bulan Ini', val: formatRp(s.kasSayaBulanIni), small: 'iuran Rp ' + formatRp(dash.desa.iuranMingguan) + '/minggu' }
  ];
  $('#stat-cards').innerHTML = statData.map((d, i) => `
    <div class="stat fade-in" style="animation-delay:${i * 70}ms">
      <div class="ic ${d.ic}">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d.icon}"/></svg>
      </div>
      <div class="lbl">${d.lbl}</div>
      <div class="val">${d.val}</div>
      <div class="muted" style="font-size:.76rem;font-weight:600;margin-top:2px">${d.small}</div>
    </div>`).join('');

  $('#nama-desa').textContent = dash.desa.nama;
  $('#alamat-desa').textContent = dash.desa.alamat;
  $('#tentang-desa').textContent = dash.desa.tentang;
  $('#tag-iuran').textContent = 'Iuran ' + formatRp(dash.desa.iuranMingguan) + ' /minggu';
  $('#bulan-label').textContent = s.bulanLabel;

  const box = $('#kas-saya-box');
  if (s.statusMingguIni === null) {
    box.innerHTML = `
      <div class="center" style="padding:18px 8px">
        <div style="font-size:1.9rem;margin-bottom:8px">🗓️</div>
        <p style="font-weight:700;font-size:.95rem">Belum ada setoran minggu ini</p>
        <p class="muted" style="font-size:.82rem">Ayo setor kas minggu ini sebelum tenggat.</p>
      </div>`;
  } else {
    box.innerHTML = `
      <div class="spread" style="padding:10px 0;border-bottom:1px solid var(--line)">
        <span class="muted" style="font-size:.82rem;font-weight:600">Minggu ini</span>
        ${statusPill(s.statusMingguIni)}
      </div>
      <div class="spread" style="padding:10px 0;border-bottom:1px solid var(--line)">
        <span class="muted" style="font-size:.82rem;font-weight:600">Jumlah</span>
        <span style="font-weight:800">${formatRp(s.kasSayaMingguIni.jumlah)}</span>
      </div>
      <div class="spread" style="padding:10px 0">
        <span class="muted" style="font-size:.82rem;font-weight:600">Metode</span>
        <span class="tag">${esc(s.kasSayaMingguIni.metode)}</span>
      </div>`;
  }

  const rows = stats.perBulanUser.map(u => `
    <tr>
      <td>
        <div class="row" style="gap:10px">
          <div class="avatar-sm">${esc(initials(u.user.nama))}</div>
          <div>
            <div style="font-weight:700;font-size:.88rem">${esc(u.user.nama)}</div>
            <div class="muted" style="font-size:.74rem">RT ${esc(u.user.noRumah)}</div>
          </div>
        </div>
      </td>
      <td class="muted" style="font-size:.84rem">${u.jumlahTransaksi}x</td>
      <td style="font-weight:800;color:var(--brand)">${formatRp(u.total)}</td>
    </tr>`).join('');
  $('#tbl-perwarga').innerHTML = rows || `<tr><td colspan="3" class="empty">Belum ada setoran bulan ini.</td></tr>`;

  const riwayat = stats.riwayatMingguan;
  $('#riwayat-box').innerHTML = riwayat.map(u => {
    const weeks = u.minggu.map(w => `
      <div class="spread" style="padding:8px 0;border-bottom:1px dashed var(--line)">
        <span class="muted" style="font-size:.78rem">${formatMinggu(w.minggu)}</span>
        <span style="font-weight:800;font-size:.86rem">${formatRp(w.jumlah)}</span>
      </div>`).join('');
    return `
      <div style="margin-bottom:14px">
        <div class="row" style="gap:10px;margin-bottom:4px">
          <div class="avatar-sm">${esc(initials(u.user.nama))}</div>
          <div>
            <div style="font-weight:700;font-size:.88rem">${esc(u.user.nama)}</div>
            <div class="muted" style="font-size:.72rem">RT ${esc(u.user.noRumah)}</div>
          </div>
        </div>
        ${weeks || `<p class="muted" style="font-size:.8rem;padding:6px 0">Belum ada setoran.</p>`}
      </div>`;
  }).join('');
}

document.addEventListener('DOMContentLoaded', async () => {
  requireLogin();
  await initAppShell();
  try {
    await loadDashboard();
  } catch (err) {
    showToast(err.message, 'err');
  } finally {
    kdPageReady();
  }
});
