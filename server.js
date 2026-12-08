'use strict';

const http = require('node:http');
const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const { mkdirSync, readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const hashPassword = promisify(scrypt);
const dataDir = process.env.TYPE_INVADERS_DATA_DIR || join(__dirname, 'data');
mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'type-invaders.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE NOT NULL,
    salt TEXT NOT NULL, password TEXT NOT NULL,
    display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS missions (
    user_id INTEGER NOT NULL REFERENCES users(id), run_id TEXT NOT NULL,
    date INTEGER NOT NULL, score INTEGER NOT NULL, wave INTEGER NOT NULL, combo INTEGER NOT NULL,
    PRIMARY KEY (user_id, run_id)
  );
  CREATE TABLE IF NOT EXISTS likes (
    sender INTEGER NOT NULL REFERENCES users(id), recipient INTEGER NOT NULL REFERENCES users(id),
    PRIMARY KEY (sender, recipient), CHECK (sender <> recipient)
  );
  CREATE INDEX IF NOT EXISTS likes_recipient ON likes(recipient);
  CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
    body TEXT NOT NULL, date INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    body TEXT NOT NULL, date INTEGER NOT NULL
  );
`);

const assets = {
  'index.html': 'text/html', 'login.html': 'text/html', 'register.html': 'text/html',
  'style.css': 'text/css', 'api.js': 'text/javascript', 'auth.js': 'text/javascript',
  'cloud-config.js': 'text/javascript', 'cloud.js': 'text/javascript',
  'game.js': 'text/javascript', 'comment.js': 'text/javascript', 'music.js': 'text/javascript'
};
for (const file of readdirSync(join(__dirname, 'SFXs'))) {
  if (file.endsWith('.mp3')) assets['SFXs/' + file] = 'audio/mpeg';
}
const files = new Map(Object.entries(assets).map(([name, type]) => [
  '/' + name, [type, readFileSync(join(__dirname, name))]
]));

function error(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    error(415, 'Send JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 8192) chunks.push(chunk);
  }
  if (size > 8192) error(413, 'Request is too large.');
  let body;
  try { body = JSON.parse(Buffer.concat(chunks)); }
  catch { error(400, 'Invalid JSON.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) error(400, 'Invalid request.');
  return body;
}

const digest = token => createHash('sha256').update(token).digest('hex');
const sessionAge = 30 * 24 * 60 * 60;

function sessionCookie(req, res, token = '') {
  const secure = req.socket.encrypted || process.env.TYPE_INVADERS_HTTPS === '1';
  res.setHeader('Set-Cookie', `type_invaders_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? sessionAge : 0}${secure ? '; Secure' : ''}`);
}

const ipAttempts = new Map();
function limitAuth(req) {
  const now = Date.now();
  for (const [ip, entry] of ipAttempts) {
    if (entry.until <= now) ipAttempts.delete(ip);
  }
  const ip = req.socket.remoteAddress;
  const entry = ipAttempts.get(ip) || { count: 0, until: now + 60_000 };
  if (++entry.count > 30) error(429, 'Too many sign-in attempts. Try again in a minute.');
  ipAttempts.set(ip, entry);
}

async function api(req, res, path) {
  const token = /(?:^|;\s*)type_invaders_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  const user = token && db.prepare(`
    SELECT users.id, username, display_name AS displayName, bio
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE token = ? AND expires > ?
  `).get(digest(token), Date.now());

  const route = req.method + ' ' + path;
  if (route === 'GET /api/session') return { user: user || null };
  if (route === 'POST /api/register' || route === 'POST /api/login') {
    const { username, password } = await readBody(req);
    if (typeof username !== 'string' || !/^[a-z0-9_]{3,16}$/i.test(username) ||
        typeof password !== 'string' || password.length < 8 || password.length > 128) {
      error(400, 'Use 3–16 letters, digits or underscores for the username and 8–128 characters for the password.');
    }
    if (route === 'POST /api/register' && (!/[a-z]/.test(password) || !/[A-Z]/.test(password))) {
      error(400, 'Use both uppercase and lowercase letters in the password.');
    }
    limitAuth(req);
    let id;
    if (route === 'POST /api/register') {
      const salt = randomBytes(16).toString('hex');
      const key = await hashPassword(password, salt, 64);
      const result = db.prepare(`
        INSERT INTO users (username, salt, password, display_name) VALUES (?, ?, ?, ?)
        ON CONFLICT(username) DO NOTHING
      `).run(username, salt, key.toString('hex'), username);
      if (!result.changes) error(409, 'That username is already taken.');
      id = result.lastInsertRowid;
    } else {
      const account = db.prepare('SELECT id, salt, password FROM users WHERE username = ?').get(username);
      const key = await hashPassword(password, account?.salt || 'glyph-placeholder', 64);
      if (!account || !timingSafeEqual(key, Buffer.from(account.password, 'hex'))) {
        error(401, 'Incorrect username or password.');
      }
      id = account.id;
    }
    const newToken = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires <= ? OR token = ?').run(Date.now(), token ? digest(token) : '');
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(newToken), id, Date.now() + sessionAge * 1000);
    sessionCookie(req, res, newToken);
    return { ok: true };
  }

  const publicRoutes = ['GET /api/leaderboard', 'GET /api/chat', 'GET /api/activity'];
  if (!user && !publicRoutes.includes(route)) error(401, 'Sign in to use this feature.');
  switch (route) {
    case 'POST /api/logout':
      await readBody(req);
      db.prepare('DELETE FROM sessions WHERE token = ?').run(digest(token));
      sessionCookie(req, res);
      return { ok: true };
    case 'PUT /api/profile': {
      const { displayName, bio } = await readBody(req);
      if (typeof displayName !== 'string' || !displayName.trim() || displayName.length > 32 ||
          typeof bio !== 'string' || bio.length > 240) error(400, 'Enter a display name and a bio of up to 240 characters.');
      db.prepare('UPDATE users SET display_name = ?, bio = ? WHERE id = ?').run(displayName.trim(), bio.trim(), user.id);
      return { ok: true };
    }
    case 'GET /api/missions':
      return {
        stats: db.prepare(`
          SELECT COUNT(*) AS count, MAX(score) AS best, MAX(wave) AS wave, MAX(combo) AS combo
          FROM missions WHERE user_id = ?
        `).get(user.id),
        recent: db.prepare(`
          SELECT date, score, wave, combo FROM missions
          WHERE user_id = ? ORDER BY date DESC, rowid DESC LIMIT 10
        `).all(user.id)
      };
    case 'POST /api/missions': {
      const { userId, runId, score, wave, combo } = await readBody(req);
      if (userId !== user.id) error(403, 'This mission belongs to a different account.');
      if (typeof runId !== 'string' || !/^[a-f0-9]{32}$/.test(runId) ||
          ![score, wave, combo].every(n => Number.isSafeInteger(n) && n >= 0) || wave < 1) {
        error(400, 'Invalid mission.');
      }
      db.prepare('INSERT OR IGNORE INTO missions VALUES (?, ?, ?, ?, ?, ?)').run(
        user.id, runId, Date.now(), score, wave, combo
      );
      return { ok: true };
    }
    case 'GET /api/leaderboard':
      return { players: db.prepare(`
        SELECT users.id, username, display_name AS displayName, bio, scores.best AS score,
          (SELECT COUNT(*) FROM likes WHERE recipient = users.id) AS likes,
          EXISTS(SELECT 1 FROM likes WHERE sender = ? AND recipient = users.id) AS liked
        FROM users LEFT JOIN (
          SELECT user_id, MAX(score) AS best FROM missions GROUP BY user_id
        ) scores ON scores.user_id = users.id
        WHERE scores.best > 0
        ORDER BY score DESC, username COLLATE NOCASE LIMIT 5
      `).all(user?.id ?? 0) };
    case 'PUT /api/likes': {
      const { recipient, liked } = await readBody(req);
      if (!Number.isSafeInteger(recipient) || recipient === user.id || typeof liked !== 'boolean') error(400, 'Choose another pilot.');
      if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(recipient)) error(404, 'Pilot not found.');
      const query = liked
        ? 'INSERT OR IGNORE INTO likes VALUES (?, ?)'
        : 'DELETE FROM likes WHERE sender = ? AND recipient = ?';
      db.prepare(query).run(user.id, recipient);
      return { likes: db.prepare('SELECT COUNT(*) AS count FROM likes WHERE recipient = ?').get(recipient).count };
    }
    case 'GET /api/activity':
      return { entries: db.prepare('SELECT id, body FROM activity WHERE date > ? ORDER BY id DESC LIMIT 20')
        .all(Date.now() - 15_000).reverse() };
    case 'POST /api/activity': {
      const { kind, score } = await readBody(req);
      if (!['start', 'score', 'lost'].includes(kind) || !Number.isSafeInteger(score) || score < 0) {
        error(400, 'Invalid game activity.');
      }
      const message = kind === 'start' ? ' started playing!'
        : kind === 'lost' ? ' finished with ' + score + ' points!'
          : ' reached ' + score + ' points!';
      db.prepare('DELETE FROM activity WHERE date <= ?').run(Date.now() - 60_000);
      const result = db.prepare('INSERT INTO activity (user_id, body, date) VALUES (?, ?, ?)').run(
        user.id, user.username + message, Date.now()
      );
      return { id: result.lastInsertRowid, body: user.username + message };
    }
    case 'GET /api/chat':
      return { messages: db.prepare(`
        SELECT messages.id, display_name AS displayName, username, body, date FROM messages
        JOIN users ON users.id = messages.user_id ORDER BY messages.id DESC LIMIT 50
      `).all().reverse() };
    case 'POST /api/chat': {
      const { message } = await readBody(req);
      if (typeof message !== 'string' || !message.trim() || message.length > 300) {
        error(400, 'Enter a message of up to 300 characters.');
      }
      db.prepare('INSERT INTO messages (user_id, body, date) VALUES (?, ?, ?)').run(user.id, message.trim(), Date.now());
      return { ok: true };
    }
    default:
      error(404, 'Endpoint not found.');
  }
}

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/')) {
      if (req.headers['sec-fetch-site'] === 'cross-site') error(403, 'Use the arcade website.');
      const result = await api(req, res, path);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(result));
      return;
    }
    const file = files.get(path === '/' ? '/index.html' : path);
    if (!file || !['GET', 'HEAD'].includes(req.method)) error(404, 'Page not found.');
    res.setHeader('Content-Type', file[0].startsWith('audio/') ? file[0] : file[0] + '; charset=utf-8');
    res.end(req.method === 'HEAD' ? undefined : file[1]);
  } catch (err) {
    if (!err.status) console.error(err);
    res.writeHead(err.status || 500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: err.status ? err.message : 'The server could not complete the request.' }));
  }
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', function () {
  console.log(`Type Invaders is listening on port ${this.address().port}.`);
});
