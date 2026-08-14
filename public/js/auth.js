/**
 * js/auth.js
 * Logika halaman login & register.
 */

document.addEventListener('DOMContentLoaded', () => {
  redirectIfLoggedIn();

  const formLogin = $('#form-login');
  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#btn-submit');
      const username = $('#username').value.trim();
      const password = $('#password').value;

      let valid = true;
      const showErr = (id, bad) => {
        $('#err-' + id).classList.toggle('show', bad);
        if (bad) valid = false;
      };
      showErr('username', !username);
      showErr('password', !password);
      if (!valid) return;

      btn.disabled = true;
      btn.textContent = 'Memproses...';
      try {
        const res = await Api.login({ username, password });
        kd.save(res.token, res.user);
        goTo('/dashboard');
      } catch (err) {
        showToast(err.message, 'err');
        btn.disabled = false;
        btn.textContent = 'Masuk';
      }
    });
  }

  const formReg = $('#form-register');
  if (formReg) {
    formReg.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#btn-submit');
      const data = {
        nama: $('#nama').value.trim(),
        noRumah: $('#noRumah').value.trim(),
        username: $('#username').value.trim(),
        password: $('#password').value,
        telepon: $('#telepon').value.trim()
      };

      let valid = true;
      const showErr = (id, bad) => {
        const el = $('#err-' + id);
        if (el) el.classList.toggle('show', bad);
        if (bad) valid = false;
      };
      showErr('nama', !data.nama);
      showErr('noRumah', !data.noRumah);
      showErr('username', data.username.length < 4);
      showErr('password', data.password.length < 6);
      if (!valid) return;

      btn.disabled = true;
      btn.textContent = 'Mendaftar...';
      try {
        const res = await Api.register(data);
        kd.save(res.token, res.user);
        showToast('Registrasi berhasil. Selamat bergabung!');
        setTimeout(() => { goTo('/dashboard'); }, 700);
      } catch (err) {
        showToast(err.message, 'err');
        btn.disabled = false;
        btn.textContent = 'Daftar';
      }
    });
  }
});
