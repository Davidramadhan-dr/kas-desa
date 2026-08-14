/**
 * middleware/auth.js
 * Middleware proteksi route: cek token Bearer / header x-token,
 * tarik user dari sesi, dan optional cek role admin.
 */

const db = require('../lib/database');

function getToken(req) {
  const auth = req.headers['authorization'] || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return req.headers['x-token'] || null;
}

async function requireAuth(req, res, next) {
  try {
    const token = getToken(req);
    const user = await db.getUserByToken(token);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Sesi tidak valid. Silakan login kembali.' });
    }
    req.user = user;
    req.token = token;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Akses khusus admin.' });
    }
    next();
  });
}

function publicProfile(user) {
  return db.publicUser(user);
}

module.exports = { requireAuth, requireAdmin, getToken, publicProfile };
