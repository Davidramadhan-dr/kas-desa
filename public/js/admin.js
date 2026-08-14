/**
 * js/admin.js
 * Logika halaman admin: persetujuan kas, daftar transaksi, pengaturan.
 */

let selectedQrisFile = null;

function statusPill(s) {
  const map = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak' };
  return `<span class="pill ${esc(s)}">${esc(map[s] || s)}</span>`;
}

async function loadPending() {
  const res = await Api.kasAdmin('pending');
  const rows = res.kas.map(k => `
    <tr>
      <td>
        <div class="row" style="gap:10px">
          <div class="avatar-sm">${esc(initials(k.namaUser))}</div>
          <div>
            <div style="font-weight:700;font-size:.88rem">${esc(k.namaUser)}</div>
            <div class="muted" style="font-size:.74rem">RT ${esc(k.noRumahUser)}</div>
          </div>
        </div>
      </td>
      <td style="font-weight:700;font-size:.84rem">${formatMinggu(k.minggu)}</td>
      <td><span class="tag">${esc(k.metode)}</span></td>
      <td style="font-weight:800">${formatRp(k.jumlah)}</td>
      <td>${k.urlBukti ? `<a class="btn btn-ghost" style="padding:6px 12px;font-size:.76rem" href="${k.urlBukti}" target="_blank">Lihat Bukti</a>` : '-'}</td>
      <td>
        <div class="row" style="gap:8px">
          <button class="btn btn-primary" style="padding:7px 14px;font-size:.8rem" data-appr="${k.id}">Setujui</button>
          <button class="btn btn-danger" style="padding:7px 14px;font-size:.8rem" data-rej="${k.id}">Tolak</button>
        </div>
      </td>
    </tr>`).join('');
  $('#tbl-pending').innerHTML = rows || `<tr><td colspan="6" class="empty">Tidak ada permintaan menunggu. 🎉</td></tr>`;
  $('#cnt-pending').textContent = res.kas.length;

  $all('[data-appr]').forEach(b => b.addEventListener('click', async () => {
    try {
      await Api.approveKas(b.dataset.appr);
      showToast('Kas disetujui.');
      await loadPending();
    } catch (err) { showToast(err.message, 'err'); }
  }));
  $all('[data-rej]').forEach(b => b.addEventListener('click', async () => {
    try {
      await Api.rejectKas(b.dataset.rej);
      showToast('Kas ditolak.');
      await loadPending();
    } catch (err) { showToast(err.message, 'err'); }
  }));
}

async function loadAll() {
  const res = await Api.kasAdmin();
  const rows = res.kas.map(k => `
    <tr>
      <td>
        <div class="row" style="gap:10px">
          <div class="avatar-sm">${esc(initials(k.namaUser))}</div>
          <div>
            <div style="font-weight:700;font-size:.88rem">${esc(k.namaUser)}</div>
            <div class="muted" style="font-size:.74rem">RT ${esc(k.noRumahUser)}</div>
          </div>
        </div>
      </td>
      <td style="font-weight:700;font-size:.84rem">${formatMinggu(k.minggu)}</td>
      <td><span class="tag">${esc(k.metode)}</span></td>
      <td style="font-weight:800">${formatRp(k.jumlah)}</td>
      <td>${statusPill(k.status)}</td>
      <td class="muted" style="font-size:.8rem">${formatDate(k.tanggal)}</td>
    </tr>`).join('');
  $('#tbl-all').innerHTML = rows || `<tr><td colspan="6" class="empty">Belum ada transaksi.</td></tr>`;
}

async function loadSettings() {
  const res = await Api.getSettings();
  const s = res.settings;
  $('#s-nama').value = s.namaDesa || '';
  $('#s-alamat').value = s.alamatDesa || '';
  $('#s-tentang').value = s.tentangDesa || '';
  $('#s-iuran').value = s.iuranMingguan || '';
  $('#s-dana').value = (s.rekening && s.rekening.DANA) || '';
  $('#s-gopay').value = (s.rekening && s.rekening.GOPAY) || '';
  $('#s-bri').value = (s.rekening && s.rekening.BRI) || '';
  $('#qris-preview').src = s.qrisImage || '/assets/qris.jpg';
}

function switchTab(name) {
  ['pending', 'all', 'settings'].forEach(t => {
    $('#view-' + t).classList.toggle('hidden', t !== name);
    $('#tab-' + t).classList.toggle('btn-primary', t === name);
    $('#tab-' + t).classList.toggle('btn-ghost', t !== name);
  });
}

async function initAdmin() {
  renderTopbar('Panel Admin', 'Persetujuan kas & pengaturan desa');

  $('#tab-pending').addEventListener('click', () => { switchTab('pending'); loadPending().catch(e => showToast(e.message, 'err')); });
  $('#tab-all').addEventListener('click', () => { switchTab('all'); loadAll().catch(e => showToast(e.message, 'err')); });
  $('#tab-settings').addEventListener('click', () => { switchTab('settings'); loadSettings().catch(e => showToast(e.message, 'err')); });

  $('#btn-simpan-info').addEventListener('click', async () => {
    try {
      await Api.updateSettings({
        namaDesa: $('#s-nama').value,
        alamatDesa: $('#s-alamat').value,
        tentangDesa: $('#s-tentang').value,
        iuranMingguan: Number($('#s-iuran').value)
      });
      showToast('Info desa disimpan.');
    } catch (err) { showToast(err.message, 'err'); }
  });

  $('#btn-simpan-rek').addEventListener('click', async () => {
    try {
      await Api.updateSettings({
        rekening: { DANA: $('#s-dana').value, GOPAY: $('#s-gopay').value, BRI: $('#s-bri').value }
      });
      showToast('Nomor pembayaran disimpan.');
    } catch (err) { showToast(err.message, 'err'); }
  });

  const drop = $('#drop-qris');
  const input = $('#file-qris');
  drop.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    if (input.files.length) {
      selectedQrisFile = input.files[0];
      $('#qris-preview').src = URL.createObjectURL(selectedQrisFile);
    }
  });

  $('#btn-qris').addEventListener('click', async () => {
    if (!selectedQrisFile) { showToast('Pilih gambar QRIS dulu.', 'err'); return; }
    const fd = new FormData();
    fd.append('gambar', selectedQrisFile);
    try {
      const res = await Api.uploadQris(fd);
      showToast(res.message || 'QRIS diperbarui.');
      $('#qris-preview').src = res.qrisImage;
    } catch (err) { showToast(err.message, 'err'); }
  });

  await Promise.all([loadPending(), loadAll()]);

  const params = new URLSearchParams(location.search);
  if (params.get('tab') === 'settings') {
    switchTab('settings');
    loadSettings().catch(e => showToast(e.message, 'err'));
  }

  kdPageReady();
}

document.addEventListener('DOMContentLoaded', async () => {
  requireAdmin();
  await initAppShell();
  try {
    await initAdmin();
  } catch (err) {
    showToast(err.message, 'err');
  }
});
