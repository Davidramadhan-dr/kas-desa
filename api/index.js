/**
 * api/index.js
 * Entry point serverless untuk Vercel.
 * Semua request (halaman + API + file statis) diarahkan ke sini
 * lewat vercel.json, lalu ditangani aplikasi Express di server.js.
 */

const app = require('../server');

module.exports = app;
