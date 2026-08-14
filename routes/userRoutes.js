/**
 * routes/userRoutes.js
 * Endpoint user & informasi umum: profil, edit profil,
 * serta data dashboard (tentang desa, pengaturan pembayaran).
 */

const express = require('express');
const db = require('../lib/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

/* ------------------------------------------------------------------ *
 *  GET /api/users/me  -> profil user yang login
 * ------------------------------------------------------------------ */
router.get('/me', requireAuth, (req, res) => {
  res.json({ ok: true, user: db.publicUser(req.user) });
});

/* ------------------------------------------------------------------ *
 *  PUT /api/users/me  -> edit profil
 * ------------------------------------------------------------------ */
router.put('/me', requireAuth, async (req, res, next) => {
  try {
    const { nama, telepon, tanggalLahir, pekerjaan, alamat, passwordLama, passwordBaru } = req.body || {};

    const patch = {};
    if (nama !== undefined) {
      if (!String(nama).trim()) return res.status(400).json({ ok: false, error: 'Nama tidak boleh kosong.' });
      patch.nama = String(nama).trim();
    }
    if (telepon !== undefined) patch.telepon = String(telepon).trim();
    if (tanggalLahir !== undefined) patch.tanggalLahir = String(tanggalLahir).trim();
    if (pekerjaan !== undefined) patch.pekerjaan = String(pekerjaan).trim();
    if (alamat !== undefined) patch.alamat = String(alamat).trim();

    if (passwordBaru) {
      if (!passwordLama) {
        return res.status(400).json({ ok: false, error: 'Password lama wajib diisi untuk mengganti password.' });
      }
      if (!db.verifyPassword(String(passwordLama), req.user.password)) {
        return res.status(400).json({ ok: false, error: 'Password lama salah.' });
      }
      if (String(passwordBaru).length < 6) {
        return res.status(400).json({ ok: false, error: 'Password baru minimal 6 karakter.' });
      }
      patch.password = db.hashPassword(String(passwordBaru));
    }

    const updated = await db.updateById('users', req.user.id, patch);
    if (!updated) return res.status(404).json({ ok: false, error: 'User tidak ditemukan.' });

    res.json({ ok: true, message: 'Profil berhasil diperbarui.', user: db.publicUser(updated) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  GET /api/users  -> daftar warga (khusus admin)
 * ------------------------------------------------------------------ */
router.get('/', requireAdmin, async (req, res, next) => {
  try {
    const users = (await db.all('users'))
      .filter((u) => u.role !== 'admin')
      .sort((a, b) => (a.noRumah > b.noRumah ? 1 : -1))
      .map(db.publicUser);
    res.json({ ok: true, users });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  GET /api/dashboard  -> data dashboard (tentang desa + pembayaran)
 * ------------------------------------------------------------------ */
router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const s = (await db.readDb()).settings;
    res.json({
      ok: true,
      desa: {
        nama: s.namaDesa,
        alamat: s.alamatDesa,
        tentang: s.tentangDesa,
        iuranMingguan: s.iuranMingguan,
        qrisImage: s.qrisImage,
        rekening: s.rekening
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
