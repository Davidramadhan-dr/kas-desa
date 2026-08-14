/**
 * routes/authRoutes.js
 * Endpoint autentikasi: register, login, logout, dan cek sesi aktif.
 */

const express = require('express');
const db = require('../lib/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ------------------------------------------------------------------ *
 *  POST /api/auth/register  -> daftar akun warga baru
 * ------------------------------------------------------------------ */
router.post('/register', async (req, res, next) => {
  try {
    const { nama, username, password, noRumah, telepon } = req.body || {};

    if (!nama || !username || !password || !noRumah) {
      return res.status(400).json({ ok: false, error: 'Nama, username, password, dan nomor rumah wajib diisi.' });
    }
    if (String(username).length < 4) {
      return res.status(400).json({ ok: false, error: 'Username minimal 4 karakter.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ ok: false, error: 'Password minimal 6 karakter.' });
    }
    if (telepon && !EMAIL_RE.test(telepon) && !/^0[0-9]{8,13}$/.test(String(telepon))) {
      return res.status(400).json({ ok: false, error: 'Format nomor telepon tidak valid.' });
    }
    if (await db.findBy('users', (u) => u.username.toLowerCase() === String(username).toLowerCase())) {
      return res.status(409).json({ ok: false, error: 'Username sudah terdaftar.' });
    }
    if (await db.findBy('users', (u) => u.noRumah === String(noRumah))) {
      return res.status(409).json({ ok: false, error: 'Nomor rumah sudah terdaftar.' });
    }

    const user = await db.insert('users', {
      id: db.genId('usr'),
      nama: String(nama).trim(),
      username: String(username).trim(),
      password: db.hashPassword(String(password)),
      role: 'warga',
      noRumah: String(noRumah).trim(),
      telepon: telepon ? String(telepon).trim() : '',
      tanggalLahir: '',
      pekerjaan: '',
      alamat: '',
      createdAt: db.now()
    });

    const token = await db.createSession(user.id);
    res.status(201).json({ ok: true, message: 'Registrasi berhasil.', token, user: db.publicUser(user) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  POST /api/auth/login  -> masuk akun
 * ------------------------------------------------------------------ */
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};

    if (!username || !password) {
      return res.status(400).json({ ok: false, error: 'Username dan password wajib diisi.' });
    }

    const user = await db.findBy('users', (u) => u.username.toLowerCase() === String(username).toLowerCase());
    if (!user || !db.verifyPassword(String(password), user.password)) {
      return res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    }

    const token = await db.createSession(user.id);
    res.json({ ok: true, message: 'Login berhasil.', token, user: db.publicUser(user) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  POST /api/auth/logout  -> keluar dari sesi
 * ------------------------------------------------------------------ */
router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await db.destroySession(req.token);
    res.json({ ok: true, message: 'Berhasil keluar.' });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  GET /api/auth/me  -> informasi user yang sedang login
 * ------------------------------------------------------------------ */
router.get('/me', requireAuth, (req, res) => {
  res.json({ ok: true, user: db.publicUser(req.user) });
});

module.exports = router;
