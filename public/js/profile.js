/**
 * js/profile.js
 * Logika halaman profil: tampil kartu warga, edit profil, ganti password.
 */

async function loadProfile() {
  const me = await Api.me();
  const u = me.user;

  renderTopbar('Profil Saya', 'Data warga & pengaturan akun');

  $('#avatar-lg').textContent = initials(u.nama);
  $('#p-nama').textContent = u.nama;
  $('#p-username').textContent = u.username;
  $('#p-role').textContent = u.role === 'admin' ? 'Administrator' : 'Warga';
  $('#p-norumah').textContent = u.noRumah || '-';
  $('#p-telepon').textContent = u.telepon || '-';
  $('#p-tgl').textContent = u.tanggalLahir ? formatDate(u.tanggalLahir) : '-';
  $('#p-pekerjaan').textContent = u.pekerjaan || '-';
  $('#p-alamat').textContent = u.alamat || '-';
  $('#p-joined').textContent = formatDate(u.createdAt);

  $('#nama').value = u.nama;
  $('#telepon').value = u.telepon || '';
  $('#tanggalLahir').value = u.tanggalLahir || '';
  $('#pekerjaan').value = u.pekerjaan || '';
  $('#noRumah').value = u.noRumah || '';
  $('#alamat').value = u.alamat || '';
}

document.addEventListener('DOMContentLoaded', async () => {
  requireLogin();
  await initAppShell();
  try {
    await loadProfile();
  } catch (err) {
    showToast(err.message, 'err');
  }

  $('#form-edit').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#btn-simpan');
    const nama = $('#nama').value.trim();
    const errN = $('#err-nama');
    if (!nama) { errN.classList.add('show'); return; }
    errN.classList.remove('show');

    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    try {
      const res = await Api.updateProfile({
        nama,
        telepon: $('#telepon').value.trim(),
        tanggalLahir: $('#tanggalLahir').value,
        pekerjaan: $('#pekerjaan').value.trim(),
        alamat: $('#alamat').value.trim()
      });
      kd.save(kd.token(), res.user);
      showToast('Profil berhasil diperbarui.');
      await loadProfile();
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Perubahan';
    }
  });

  kdPageReady();

  $('#btn-ganti').addEventListener('click', async () => {
    const lama = $('#pass-lama').value;
    const baru = $('#pass-baru').value;
    const konf = $('#pass-konf').value;
    const errP = $('#err-pass');

    if (!lama || baru.length < 6 || baru !== konf) {
      errP.classList.add('show');
      return;
    }
    errP.classList.remove('show');

    try {
      await Api.updateProfile({ passwordLama: lama, passwordBaru: baru });
      showToast('Password berhasil diganti.');
      $('#pass-lama').value = '';
      $('#pass-baru').value = '';
      $('#pass-konf').value = '';
    } catch (err) {
      showToast(err.message, 'err');
    }
  });
});
