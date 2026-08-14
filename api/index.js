/**
 * api/index.js
 * Entry point serverless untuk Vercel.
 * Semua request (halaman + API + file statis) diarahkan ke sini
 * lewat vercel.json, lalu ditangani aplikasi Express di server.js.
 *
 * Seed akun awal dijalankan di sini karena di serverless blok
 * require.main === module pada server.js tidak pernah dieksekusi.
 */

const app = require('../server');

let seeding = app.seedIfEmpty();

app.use(async (req, res, next) => {
  if (seeding) {
    try {
      await seeding;
    } catch (err) {
      console.error('[seed] Gagal seed data:', err.message);
    }
    seeding = null;
  }
  next();
});

module.exports = app;
