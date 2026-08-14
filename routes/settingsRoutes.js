/**
 * routes/settingsRoutes.js
 * Pengaturan aplikasi (khusus admin): info desa, iuran mingguan,
 * gambar QRIS, dan nomor rekening tiap metode pembayaran.
 * Upload QRIS: Vercel Blob (jika env BLOB_READ_WRITE_TOKEN ada), fallback ke folder lokal.
 */

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const db = require('../lib/database');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

const METODE = ['DANA', 'GOPAY', 'BRI'];
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || '';
const useBlob = () => Boolean(BLOB_TOKEN);

let putBlob = null;
if (useBlob()) {
  try {
    ({ put } = require('@vercel/blob'));
  } catch (err) {
    console.error('[settings] @vercel/blob tidak ditemukan:', err.message);
  }
}

const qrisUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/\.(jpe?g|png)$/i.test(file.originalname)) return cb(null, true);
    cb(new Error('Gambar QRIS harus jpg/png.'));
  }
});

async function saveQris(file) {
  if (useBlob() && putBlob) {
    const blob = await putBlob('assets/qris.jpg', file.buffer, {
      access: 'public',
      token: BLOB_TOKEN,
      addRandomSuffix: false
    });
    return blob.url;
  }
  const ASSET_DIR = path.join(__dirname, '..', 'public', 'assets');
  fs.mkdirSync(ASSET_DIR, { recursive: true });
  fs.writeFileSync(path.join(ASSET_DIR, 'qris.jpg'), file.buffer);
  return '/assets/qris.jpg';
}

/* ------------------------------------------------------------------ *
 *  GET /api/settings  -> baca pengaturan (khusus admin)
 * ------------------------------------------------------------------ */
router.get('/', requireAdmin, async (req, res, next) => {
  try {
    res.json({ ok: true, settings: (await db.readDb()).settings });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  PUT /api/settings  -> perbarui pengaturan (khusus admin)
 * ------------------------------------------------------------------ */
router.put('/', requireAdmin, async (req, res, next) => {
  try {
    const { namaDesa, alamatDesa, tentangDesa, iuranMingguan, qrisImage, rekening } = req.body || {};
    const s = (await db.readDb()).settings;

    if (namaDesa !== undefined) s.namaDesa = String(namaDesa).trim() || s.namaDesa;
    if (alamatDesa !== undefined) s.alamatDesa = String(alamatDesa).trim();
    if (tentangDesa !== undefined) s.tentangDesa = String(tentangDesa).trim();

    if (iuranMingguan !== undefined) {
      const nominal = Number(iuranMingguan);
      if (!nominal || nominal < 0) return res.status(400).json({ ok: false, error: 'Iuran mingguan tidak valid.' });
      s.iuranMingguan = nominal;
    }

    if (qrisImage !== undefined) s.qrisImage = String(qrisImage).trim() || s.qrisImage;

    if (rekening && typeof rekening === 'object') {
      for (const m of METODE) {
        if (rekening[m] !== undefined) s.rekening[m] = String(rekening[m]).trim();
      }
    }

    await db.saveDb();
    res.json({ ok: true, message: 'Pengaturan berhasil disimpan.', settings: s });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  POST /api/settings/qris  -> upload gambar QRIS baru
 * ------------------------------------------------------------------ */
router.post('/qris', requireAdmin, qrisUpload.single('gambar'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: 'File gambar wajib diupload.' });
    const s = (await db.readDb()).settings;
    s.qrisImage = await saveQris(req.file);
    await db.saveDb();
    res.json({ ok: true, message: 'Gambar QRIS berhasil diperbarui.', qrisImage: s.qrisImage });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
