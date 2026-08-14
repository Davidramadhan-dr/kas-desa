/**
 * routes/kasRoutes.js
 * Endpoint kas: stor kas mingguan (upload bukti), riwayat, statistik,
 * serta persetujuan / penolakan oleh admin.
 * Upload bukti: Vercel Blob (jika env BLOB_READ_WRITE_TOKEN ada), fallback ke folder lokal.
 */

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const db = require('../lib/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const METODE = ['QRIS', 'DANA', 'GOPAY', 'BRI'];
const IMG_RE = /\.(jpe?g|png)$/i;
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || '';
const useBlob = () => Boolean(BLOB_TOKEN);

let putBlob = null;
if (useBlob()) {
  try {
    ({ put } = require('@vercel/blob'));
  } catch (err) {
    console.error('[kas] @vercel/blob tidak ditemukan:', err.message);
  }
}

/* ------------------------------------------------------------------ *
 *  Multer: upload bukti transfer (memory storage agar aman di serverless)
 * ------------------------------------------------------------------ */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (IMG_RE.test(file.originalname)) return cb(null, true);
    cb(new Error('Bukti harus berupa gambar (jpg/png).'));
  }
});

/* ------------------------------------------------------------------ *
 *  Helper
 * ------------------------------------------------------------------ */

function fmtLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function mondayOf(date) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return fmtLocal(d);
}

function monthOf(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function isSameMonth(isoDate, monthKey) {
  return monthOf(isoDate) === monthKey;
}

function buktiUrl(bukti) {
  if (!bukti) return null;
  if (/^https?:\/\//.test(bukti) || bukti.startsWith('/')) return bukti;
  return `/uploads/${bukti}`;
}

async function saveBukti(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (useBlob() && putBlob) {
    const blob = await putBlob(`bukti/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`, file.buffer, {
      access: 'public',
      token: BLOB_TOKEN,
      addRandomSuffix: false
    });
    return blob.url;
  }
  const filename = `bukti_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  fs.mkdirSync(db.UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(db.UPLOAD_DIR, filename), file.buffer);
  return filename;
}

async function serializeKas(row) {
  const user = await db.findById('users', row.userId);
  return {
    ...row,
    namaUser: user ? user.nama : 'User tidak ditemukan',
    noRumahUser: user ? user.noRumah : '-',
    urlBukti: buktiUrl(row.bukti)
  };
}

/* ------------------------------------------------------------------ *
 *  POST /api/kas  -> buat stor kas mingguan
 *  body: metode, jumlah, catatan? + file bukti
 * ------------------------------------------------------------------ */
router.post('/', requireAuth, upload.single('bukti'), async (req, res, next) => {
  try {
    const { metode, jumlah, catatan } = req.body || {};
    const user = req.user;

    if (!metode || !METODE.includes(metode)) {
      return res.status(400).json({ ok: false, error: 'Metode pembayaran tidak valid.' });
    }
    const nominal = Number(jumlah);
    const iuran = Number((await db.readDb()).settings.iuranMingguan || 0);
    if (!nominal || nominal < 1) {
      return res.status(400).json({ ok: false, error: 'Jumlah kas wajib diisi dan lebih dari 0.' });
    }
    if (iuran && nominal !== iuran) {
      return res.status(400).json({ ok: false, error: `Nominal harus sesuai iuran mingguan Rp ${iuran.toLocaleString('id-ID')}.` });
    }
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Bukti transfer wajib diupload (jpg/png).' });
    }

    const minggu = mondayOf(new Date());
    const existing = await db.findBy('kas', (k) => k.userId === user.id && k.minggu === minggu && (k.status === 'pending' || k.status === 'approved'));
    if (existing) {
      return res.status(409).json({ ok: false, error: existing.status === 'pending'
        ? 'Anda sudah stor kas minggu ini dan masih menunggu persetujuan admin.'
        : 'Anda sudah stor kas minggu ini.' });
    }

    const bukti = await saveBukti(req.file);

    const row = await db.insert('kas', {
      id: db.genId('kas'),
      userId: user.id,
      minggu,
      metode,
      jumlah: nominal,
      bukti,
      catatan: catatan ? String(catatan).slice(0, 300) : '',
      status: 'pending',
      tanggal: db.now()
    });

    const kas = await serializeKas(row);
    kas.namaUser = user.nama;
    kas.noRumahUser = user.noRumah;
    res.status(201).json({ ok: true, message: 'Stor kas terkirim dan menunggu persetujuan admin.', kas });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  GET /api/kas/mine  -> riwayat stor kas milik user
 * ------------------------------------------------------------------ */
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const rows = (await db.all('kas'))
      .filter((k) => k.userId === req.user.id)
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
    res.json({ ok: true, kas: await Promise.all(rows.map(serializeKas)) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  GET /api/kas/admin  -> semua transaksi (khusus admin)
 * ------------------------------------------------------------------ */
router.get('/admin', requireAdmin, async (req, res, next) => {
  try {
    const { status } = req.query;
    let rows = (await db.all('kas')).sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1));
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      rows = rows.filter((k) => k.status === status);
    }
    res.json({ ok: true, kas: await Promise.all(rows.map(serializeKas)) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  POST /api/kas/:id/approve  -> admin menyetujui
 * ------------------------------------------------------------------ */
router.post('/:id/approve', requireAdmin, async (req, res, next) => {
  try {
    const row = await db.updateById('kas', req.params.id, { status: 'approved', reviewedAt: db.now() });
    if (!row) return res.status(404).json({ ok: false, error: 'Data kas tidak ditemukan.' });
    res.json({ ok: true, message: 'Kas disetujui.', kas: await serializeKas(row) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  POST /api/kas/:id/reject  -> admin menolak
 * ------------------------------------------------------------------ */
router.post('/:id/reject', requireAdmin, async (req, res, next) => {
  try {
    const row = await db.updateById('kas', req.params.id, { status: 'rejected', reviewedAt: db.now() });
    if (!row) return res.status(404).json({ ok: false, error: 'Data kas tidak ditemukan.' });
    res.json({ ok: true, message: 'Kas ditolak.', kas: await serializeKas(row) });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------------ *
 *  GET /api/kas/stats  -> statistik dashboard
 * ------------------------------------------------------------------ */
router.get('/stats', requireAuth, async (req, res, next) => {
  try {
    const nowDate = new Date();
    const bulanKey = monthOf(nowDate);
    const mingguKey = mondayOf(nowDate);

    const semua = await db.all('kas');
    const approved = semua.filter((k) => k.status === 'approved');
    const bulanIni = approved.filter((k) => isSameMonth(k.tanggal, bulanKey));

    const userRows = approved.filter((k) => k.userId === req.user.id);
    const kasSayaBulanIni = userRows
      .filter((k) => isSameMonth(k.tanggal, bulanKey))
      .reduce((s, k) => s + k.jumlah, 0);

    const mingguIni = await db.findBy('kas', (k) => k.userId === req.user.id && k.minggu === mingguKey);

    const perBulanUser = (await db.all('users'))
      .map((u) => ({
        user: db.publicUser(u),
        total: approved.filter((k) => k.userId === u.id && isSameMonth(k.tanggal, bulanKey))
          .reduce((s, k) => s + k.jumlah, 0),
        jumlahTransaksi: approved.filter((k) => k.userId === u.id && isSameMonth(k.tanggal, bulanKey)).length
      }))
      .sort((a, b) => b.total - a.total);

    const riwayatMingguan = (await db.all('users')).map((u) => {
      const rows = approved
        .filter((k) => k.userId === u.id && isSameMonth(k.tanggal, bulanKey))
        .sort((a, b) => (a.minggu < b.minggu ? -1 : 1));
      return {
        user: db.publicUser(u),
        minggu: rows.map((r) => ({ minggu: r.minggu, jumlah: r.jumlah }))
      };
    });

    res.json({
      ok: true,
      stats: {
        totalKas: approved.reduce((s, k) => s + k.jumlah, 0),
        totalKasBulanIni: bulanIni.reduce((s, k) => s + k.jumlah, 0),
        jumlahWarga: (await db.all('users')).length,
        jumlahTransaksiBulanIni: bulanIni.length,
        kasSayaBulanIni,
        statusMingguIni: mingguIni ? mingguIni.status : null,
        kasSayaMingguIni: mingguIni ? { jumlah: mingguIni.jumlah, metode: mingguIni.metode, status: mingguIni.status } : null,
        pendingCount: semua.filter((k) => k.status === 'pending').length,
        bulanKey,
        bulanLabel: nowDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
      },
      perBulanUser,
      riwayatMingguan
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
