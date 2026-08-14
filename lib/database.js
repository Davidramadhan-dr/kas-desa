/**
 * lib/database.js
 * Helper database dengan dua mode:
 *  - MongoDB (cloud / Vercel): bila env MONGODB_URI diisi, seluruh data
 *    disimpan di MongoDB Atlas (koleksi: users, kas, sessions, settings).
 *  - Lokal (dev): bila MONGODB_URI kosong, baca/tulis file data/db.json.
 * Seluruh operasi bersifat async agar aman dipakai di serverless.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');

const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');
const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');

const MONGODB_URI = process.env.MONGODB_URI || '';
const DB_NAME = process.env.MONGODB_DB || 'kasdesa';

/* TTL singkat agar panggilan beruntun dalam satu request tidak bolak-balik ke Mongo */
const READ_TTL_MS = 250;

let cache = null;
let cacheAt = 0;
let mongoClient = null;
let mongoDb = null;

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
 *  MongoDB
 * ------------------------------------------------------------------ */

const isCloud = () => Boolean(MONGODB_URI);

async function connect() {
  if (mongoDb) return mongoDb;
  if (!MONGODB_URI) throw new Error('MONGODB_URI belum diatur.');
  mongoClient = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  await mongoClient.connect();
  mongoDb = mongoClient.db(DB_NAME);
  return mongoDb;
}

function clean(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

function invalidate() {
  cache = null;
  cacheAt = 0;
}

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
    const d = await connect();
    const [settingsDoc, users, kas, sessions] = await Promise.all([
      d.collection('settings').findOne({ _id: 'global' }),
      d.collection('users').find({}).toArray(),
      d.collection('kas').find({}).toArray(),
      d.collection('sessions').find({}).toArray()
    ]);
    const sessionsObj = {};
    for (const s of sessions) {
      sessionsObj[s.token] = { userId: s.userId, createdAt: s.createdAt };
    }
    cache = {
      settings: settingsDoc ? clean(settingsDoc) : defaultDb().settings,
      users: users.map(clean),
      kas: kas.map(clean),
      sessions: sessionsObj
    };
    cacheAt = Date.now();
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

/* Antrean tulis agar tidak ada simpanan yang tumpang tindih */
let saveQueue = Promise.resolve();

function saveDb() {
  saveQueue = saveQueue.then(async () => {
    if (isCloud()) {
      const d = await connect();
      await d.collection('settings').updateOne(
        { _id: 'global' },
        { $set: cache.settings },
        { upsert: true }
      );
      return;
    }
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(cache, null, 2), 'utf8');
  });
  return saveQueue;
}

function resetCache() {
  invalidate();
  return readDb();
}

/* ------------------------------------------------------------------ *
 *  Helper query (async)
 * ------------------------------------------------------------------ */

async function all(key) {
  if (isCloud()) {
    const rows = await (await connect()).collection(key).find({}).toArray();
    return rows.map(clean);
  }
  const db = await readDb();
  return db[key] || [];
}

async function findById(key, id) {
  if (isCloud()) {
    const doc = await (await connect()).collection(key).findOne({ id });
    return clean(doc);
  }
  const rows = await all(key);
  return rows.find((row) => row.id === id) || null;
}

async function findBy(key, predicate) {
  const rows = await all(key);
  return rows.find(predicate) || null;
}

async function insert(key, row) {
  if (isCloud()) {
    await (await connect()).collection(key).insertOne(row);
    return row;
  }
  const db = await readDb();
  db[key].push(row);
  await saveDb();
  return row;
}

async function updateById(key, id, patch) {
  if (isCloud()) {
    const res = await (await connect()).collection(key).findOneAndUpdate(
      { id },
      { $set: patch },
      { returnDocument: 'after' }
    );
    return clean(res.value);
  }
  const db = await readDb();
  const idx = db[key].findIndex((row) => row.id === id);
  if (idx === -1) return null;
  db[key][idx] = { ...db[key][idx], ...patch };
  await saveDb();
  return db[key][idx];
}

async function removeById(key, id) {
  if (isCloud()) {
    const res = await (await connect()).collection(key).deleteOne({ id });
    return res.deletedCount > 0;
  }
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
  const token = createToken();
  if (isCloud()) {
    await (await connect()).collection('sessions').insertOne({ token, userId, createdAt: now() });
    return token;
  }
  const db = await readDb();
  db.sessions[token] = { userId, createdAt: now() };
  await saveDb();
  return token;
}

async function destroySession(token) {
  if (isCloud()) {
    const res = await (await connect()).collection('sessions').deleteOne({ token });
    return res.deletedCount > 0;
  }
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
  if (isCloud()) {
    const s = await (await connect()).collection('sessions').findOne({ token });
    if (!s) return null;
    return findById('users', s.userId);
  }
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
