/**
 * server.js
 * Entry point utama Aplikasi Kas Desa.
 * - Serve file statis dari /public
 * - Mount semua route API (/api/...)
 * - Seed data awal (admin + contoh warga) bila database kosong
 */

const express = require('express');
const path = require('path');
const fs = require('fs');

const db = require('./lib/database');
const authRoutes = require('./routes/authRoutes');
const kasRoutes = require('./routes/kasRoutes');
const userRoutes = require('./routes/userRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

/* ------------------------------------------------------------------ *
 *  Middleware dasar
 * ------------------------------------------------------------------ */

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

/* ------------------------------------------------------------------ *
 *  Seed data awal
 * ------------------------------------------------------------------ */

async function seedIfEmpty() {
  const data = await db.readDb();
  if (data.users.length > 0) return;

  await db.insert('users', {
    id: db.genId('usr'),
    nama: 'Admin Desa',
    username: 'admin',
    password: db.hashPassword('admin123'),
    role: 'admin',
    noRumah: '00',
    telepon: '081200000000',
    tanggalLahir: '1985-01-01',
    pekerjaan: 'Perangkat Desa',
    alamat: 'Balai Desa Sukamaju',
    createdAt: db.now()
  });

  await db.insert('users', {
    id: db.genId('usr'),
    nama: 'Budi Santoso',
    username: 'budi',
    password: db.hashPassword('budi123'),
    role: 'warga',
    noRumah: '01',
    telepon: '081234567890',
    tanggalLahir: '1990-05-12',
    pekerjaan: 'Petani',
    alamat: 'Dusun Krajan, RT 01',
    createdAt: db.now()
  });

  await db.insert('users', {
    id: db.genId('usr'),
    nama: 'Siti Aminah',
    username: 'siti',
    password: db.hashPassword('siti123'),
    role: 'warga',
    noRumah: '02',
    telepon: '081298765432',
    tanggalLahir: '1988-11-03',
    pekerjaan: 'Pedagang',
    alamat: 'Dusun Krajan, RT 01',
    createdAt: db.now()
  });

  await db.insert('users', {
    id: db.genId('usr'),
    nama: 'Joko Wibowo',
    username: 'joko',
    password: db.hashPassword('joko123'),
    role: 'warga',
    noRumah: '03',
    telepon: '081211122233',
    tanggalLahir: '1995-02-20',
    pekerjaan: 'Buruh',
    alamat: 'Dusun Krajan, RT 02',
    createdAt: db.now()
  });

  const names = ['Ahmad Hidayat', 'Sri Rahayu', 'Dedi Kurniawan', 'Rina Marlina'];
  for (let i = 0; i < names.length; i++) {
    const nama = names[i];
    await db.insert('users', {
      id: db.genId('usr'),
      nama,
      username: nama.split(' ')[0].toLowerCase() + (i + 1),
      password: db.hashPassword('warga123'),
      role: 'warga',
      noRumah: String(i + 4).padStart(2, '0'),
      telepon: `0812000${1000 + i}`,
      tanggalLahir: '',
      pekerjaan: '',
      alamat: '',
      createdAt: db.now()
    });
  }

  console.log('[seed] Akun admin & warga contoh berhasil dibuat.');
}

/* ------------------------------------------------------------------ *
 *  Routes API
 * ------------------------------------------------------------------ */

app.use('/api/auth', authRoutes);
app.use('/api/kas', kasRoutes);
app.use('/api/users', userRoutes);
app.use('/api/settings', settingsRoutes);

/* ------------------------------------------------------------------ *
 *  Route halaman (serve file HTML langsung)
 * ------------------------------------------------------------------ */

app.get(['/', '/index.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/register', (req, res) => res.sendFile(path.join(__dirname, 'public', 'register.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));
app.get('/kas', (req, res) => res.sendFile(path.join(__dirname, 'public', 'kas.html')));
app.get('/profile', (req, res) => res.sendFile(path.join(__dirname, 'public', 'profile.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

/* ------------------------------------------------------------------ *
 *  File statis
 * ------------------------------------------------------------------ */

app.use('/assets', express.static(path.join(__dirname, 'public', 'assets')));
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));
app.use('/css', express.static(path.join(__dirname, 'public', 'css')));
app.use('/js', express.static(path.join(__dirname, 'public', 'js')));

/* ------------------------------------------------------------------ *
 *  Error handler & 404 API
 * ------------------------------------------------------------------ */

app.use('/api', (req, res) => {
  res.status(404).json({ ok: false, error: 'Endpoint tidak ditemukan.' });
});

app.use((err, req, res, next) => {
  if (err && err.message) {
    return res.status(err.status || 400).json({ ok: false, error: err.message });
  }
  res.status(500).json({ ok: false, error: 'Terjadi kesalahan server.' });
});

/* ------------------------------------------------------------------ *
 *  Jalankan server (hanya ketika dieksekusi langsung, bukan di-require)
 *  Di Vercel, api/index.js me-require app ini sebagai serverless handler.
 * ------------------------------------------------------------------ */

if (require.main === module) {
  seedIfEmpty()
    .then(() => {
      app.listen(PORT, () => {
        console.log('==============================================');
        console.log('  APLIKASI KAS DESA');
        console.log(`  Server berjalan di:  http://localhost:${PORT}`);
        console.log('  Akun admin:  admin / admin123');
        console.log('  Akun contoh: budi / budi123');
        console.log('==============================================');
      });
    })
    .catch((err) => {
      console.error('Gagal seed data:', err);
      process.exit(1);
    });
}

app.seedIfEmpty = seedIfEmpty;

module.exports = app;
