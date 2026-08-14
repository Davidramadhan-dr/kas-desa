/**
 * lib/database.js
 * Helper database. Bisa berjalan di dua mode:
 *  - Vercel (serverless): menyimpan seluruh data sebagai satu objek JSON
 *    di Vercel KV / Upstash Redis lewat REST (env KV_REST_API_URL, KV_REST_API_TOKEN).
 *  - Lokal (dev): baca/tulis file data/db.json seperti sebelumnya.
 * Seluruh operasi bersifat async agar aman dipakai di serverless.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');
const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const KV_KEY = process.env.KV_KEY || 'kasdesa_db';

/* TTL singkat agar panggilan beruntun dalam satu request tidak bolak-balik ke KV */
const READ_TTL_MS = 250;

let cache = null;
let cacheAt = 0;

/* ------------------------------------------------------------------ *
 *  Utilitas (sinkron)
 * ------------------------------------------------------------------ */

function genId(prefix) {
  return prefix + '_' + crypto.randomBytes(6).toString('hex');
}

function now() {
  return new Date().toISOString();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha256').toString('hex');
  const a = Buffer.from(test, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createToken() {
  return crypto.randomBytes(32).toString('hex');
}

/* ------------------------------------------------------------------ *
 *  Vercel KV (Upstash REST)
 * ------------------------------------------------------------------ */

async function kvGet() {
  const res = await fetch(`${KV_URL}/get/${KV_KEY}`, {
    headers: { Authorization: `Bearer ${KV_TOKEN}` }
  });
  if (!res.ok) throw new Error(`KV read HTTP ${res.status}`);
  const data = await res.json();
  return data.result || null;
}

async function kvSet(value) {
  const res = await fetch(`${KV_URL}/set/${KV_KEY}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ value })
  });
  if (!res.ok) throw new Error(`KV write HTTP ${res.status}`);
  return res.json();
}

const isCloud = () => Boolean(KV_URL && KV_TOKEN);

/* Antrean tulis agar tidak ada simpanan yang tumpang tindih */
let saveQueue = Promise.resolve();

/* ------------------------------------------------------------------ *
 *  Default & baca/tulis db
 * ------------------------------------------------------------------ */

function defaultDb() {
  return {
    settings: {
      namaDesa: 'Desa Sukamaju',
      alamatDesa: 'Jl. Raya Desa No. 1, Kec. Sukamaju, Kab. Sukabumi',
      tentangDesa:
        'Desa Sukamaju adalah desa dengan semangat gotong royong. ' +
        'Kegiatan kas mingguan dikelola transparan untuk kesejahteraan bersama ' +
        'dan pembangunan infrastruktur desa.',
      iuranMingguan: 50000,
      qrisImage: '/assets/qris.jpg',
      rekening: {
        DANA: '081234567890 - a.n. Bendahara Desa',
        GOPAY: '081234567890 - a.n. Bendahara Desa',
        BRI: '1234567890123 - a.n. Bendahara Desa'
      }
    },
    users: [],
    kas: [],
    sessions: {}
  };
}

async function readDb() {
  if (isCloud()) {
    if (cache && Date.now() - cacheAt < READ_TTL_MS) return cache;
    let raw = null;
    try {
      raw = await kvGet();
    } catch (err) {
      console.error('[db] Gagal baca KV:', err.message);
    }
    if (raw) {
      try {
        cache = JSON.parse(raw);
        cacheAt = Date.now();
        return cache;
      } catch (err) {
        console.error('[db] Data KV rusak, pakai default:', err.message);
      }
    }
    cache = defaultDb();
    cacheAt = Date.now();
    await saveDb();
    return cache;
  }

  if (cache) return cache;
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    cache = JSON.parse(raw);
    cacheAt = Date.now();
  } catch (err) {
    cache = defaultDb();
    await saveDb();
  }
  return cache;
}

function saveDb() {
  saveQueue = saveQueue.then(async () => {
    if (isCloud()) {
      try {
        await kvSet(JSON.stringify(cache));
      } catch (err) {
        console.error('[db] Gagal simpan ke KV:', err.message);
      }
      return;
    }
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(cache, null, 2), 'utf8');
  });
  return saveQueue;
}

function resetCache() {
  cache = null;
  cacheAt = 0;
  return readDb();
}

/* ------------------------------------------------------------------ *
 *  Helper query (async)
 * ------------------------------------------------------------------ */

async function all(key) {
  const db = await readDb();
  return db[key] || [];
}

async function findById(key, id) {
  const rows = await all(key);
  return rows.find((row) => row.id === id) || null;
}

async function findBy(key, predicate) {
  const rows = await all(key);
  return rows.find(predicate) || null;
}

async function insert(key, row) {
  const db = await readDb();
  db[key].push(row);
  await saveDb();
  return row;
}

async function updateById(key, id, patch) {
  const db = await readDb();
  const idx = db[key].findIndex((row) => row.id === id);
  if (idx === -1) return null;
  db[key][idx] = { ...db[key][idx], ...patch };
  await saveDb();
  return db[key][idx];
}

async function removeById(key, id) {
  const db = await readDb();
  const idx = db[key].findIndex((row) => row.id === id);
  if (idx === -1) return false;
  db[key].splice(idx, 1);
  await saveDb();
  return true;
}

/* ------------------------------------------------------------------ *
 *  Session / auth helper (async)
 * ------------------------------------------------------------------ */

async function createSession(userId) {
  const db = await readDb();
  const token = createToken();
  db.sessions[token] = { userId, createdAt: now() };
  await saveDb();
  return token;
}

async function destroySession(token) {
  const db = await readDb();
  if (db.sessions[token]) {
    delete db.sessions[token];
    await saveDb();
    return true;
  }
  return false;
}

async function getUserByToken(token) {
  if (!token) return null;
  const db = await readDb();
  const session = db.sessions[token];
  if (!session) return null;
  return findById('users', session.userId);
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    nama: user.nama,
    username: user.username,
    role: user.role,
    noRumah: user.noRumah,
    telepon: user.telepon,
    tanggalLahir: user.tanggalLahir,
    pekerjaan: user.pekerjaan,
    alamat: user.alamat,
    createdAt: user.createdAt
  };
}

function sanitizeMessage(msg) {
  return msg;
}

module.exports = {
  DB_PATH,
  UPLOAD_DIR,
  readDb,
  saveDb,
  resetCache,
  all,
  findById,
  findBy,
  insert,
  updateById,
  removeById,
  genId,
  now,
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  getUserByToken,
  publicUser,
  sanitizeMessage
};
