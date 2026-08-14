/**
 * js/kas.js
 * Logika halaman stor kas: wizard pilih metode -> bayar -> upload bukti,
 * serta riwayat stor kas user.
 */

let dash = null;
let selectedMetode = null;

function setStep(n) {
  for (let i = 1; i <= 3; i++) {
    const st = $('#step-' + i);
    const pane = $('#pane-' + i);
    st.classList.toggle('active', i === n);
    st.classList.toggle('done', i < n);
    pane.classList.toggle('hidden', i !== n);
  }
}

function renderTujuan() {
  const box = $('#tujuan-bayar');
  const iuran = formatRp(dash.desa.iuranMingguan);

  if (selectedMetode === 'QRIS') {
    box.innerHTML = `
      <div class="qris-box">
        <img src="${esc(dash.desa.qrisImage)}" alt="Kode QRIS">
      </div>
      <p class="muted" style="font-size:.82rem;text-align:center">
        Scan kode QRIS di atas menggunakan aplikasi pembayaran Anda,
        lalu upload bukti transfernya.
      </p>`;
  } else {
    const nomor = dash.desa.rekening[selectedMetode] || '-';
    box.innerHTML = `
      <div class="rek-box">
        <div>
          <div class="muted" style="font-size:.76rem;font-weight:700">Tujuan ${esc(selectedMetode)}</div>
          <div class="n">${esc(nomor)}</div>
        </div>
        <button class="copy-btn" type="button" data-copy="${esc(nomor)}">Salin</button>
      </div>
      <p class="muted" style="font-size:.82rem;text-align:center">
        Transfer ke nomor di atas, lalu upload bukti transfernya.
      </p>`;
    $('[data-copy]').addEventListener('click', (e) => {
      const txt = e.currentTarget.dataset.copy;
      if (navigator.clipboard) navigator.clipboard.writeText(txt);
      showToast('Nomor disalin.');
    });
  }
}

function setupDrop() {
  const drop = $('#drop');
  const input = $('#file-bukti');
  const preview = $('#preview');

  drop.addEventListener('click', () => input.click());
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('drag');
    if (e.dataTransfer.files.length) setFile(e.dataTransfer.files[0]);
  });
  input.addEventListener('change', () => { if (input.files.length) setFile(input.files[0]); });

  function setFile(file) {
    if (!/\.(jpe?g|png)$/i.test(file.name)) {
      showToast('File harus gambar jpg/png.', 'err');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      preview.src = reader.result;
      preview.classList.remove('hidden');
      $('#err-bukti').classList.remove('show');
    };
    reader.readAsDataURL(file);
  }
}

async function loadRiwayat() {
  const res = await Api.kasMine();
  const rows = res.kas.map(k => `
    <tr>
      <td style="font-weight:700;font-size:.86rem">${formatMinggu(k.minggu)}</td>
      <td><span class="tag">${esc(k.metode)}</span></td>
      <td style="font-weight:800">${formatRp(k.jumlah)}</td>
      <td>${k.status === 'approved' ? '<span class="pill approved">Disetujui</span>'
        : k.status === 'rejected' ? '<span class="pill rejected">Ditolak</span>'
        : '<span class="pill pending">Menunggu</span>'}</td>
      <td>${k.urlBukti ? `<a href="${k.urlBukti}" target="_blank" style="font-size:.82rem">Lihat</a>` : '-'}</td>
    </tr>`).join('');
  $('#tbl-riwayat').innerHTML = rows || `<tr><td colspan="5" class="empty">Belum ada riwayat stor kas.</td></tr>`;
}

async function initKas() {
  renderTopbar('Stor Kas', 'Setor iuran mingguan & verifikasi admin');
  dash = await Api.dashboard();
  $('#hint-iuran').textContent = 'Iuran mingguan ' + formatRp(dash.desa.iuranMingguan) + ' — nominal otomatis sesuai iuran.';
  $('#jumlah').value = dash.desa.iuranMingguan || '';
  setupDrop();

  $all('.pay-card').forEach(card => {
    card.addEventListener('click', () => {
      $all('.pay-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedMetode = card.dataset.metode;
      $('#err-jumlah').classList.remove('show');
      $('#err-bukti').classList.remove('show');
      renderTujuan();
      setStep(2);
    });
  });

  $('#btn-back').addEventListener('click', () => {
    $all('.pay-card').forEach(c => c.classList.remove('selected'));
    selectedMetode = null;
    setStep(1);
  });

  $('#btn-lagi').addEventListener('click', () => {
    $all('.pay-card').forEach(c => c.classList.remove('selected'));
    selectedMetode = null;
    $('#file-bukti').value = '';
    $('#preview').classList.add('hidden');
    $('#catatan').value = '';
    $('#jumlah').value = dash.desa.iuranMingguan || '';
    setStep(1);
  });

  $('#form-stor').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#btn-stor');
    const jumlah = Number($('#jumlah').value);
    const file = $('#file-bukti').files[0];

    let valid = true;
    const errJ = $('#err-jumlah');
    const errB = $('#err-bukti');
    if (!jumlah || jumlah !== Number(dash.desa.iuranMingguan)) {
      errJ.classList.add('show');
      valid = false;
    } else errJ.classList.remove('show');
    if (!file) {
      errB.classList.add('show');
      valid = false;
    } else errB.classList.remove('show');
    if (!valid) return;

    btn.disabled = true;
    btn.textContent = 'Mengirim...';
    try {
      const fd = new FormData();
      fd.append('metode', selectedMetode);
      fd.append('jumlah', jumlah);
      fd.append('catatan', $('#catatan').value);
      fd.append('bukti', file);
      await Api.storKas(fd);
      setStep(3);
      loadRiwayat().catch(() => {});
      showToast('Stor kas terkirim, menunggu persetujuan admin.');
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Stor Kas Sekarang';
    }
  });

  await loadRiwayat();
}

document.addEventListener('DOMContentLoaded', async () => {
  requireLogin();
  await initAppShell();
  try {
    await initKas();
  } catch (err) {
    showToast(err.message, 'err');
  } finally {
    kdPageReady();
  }
});
