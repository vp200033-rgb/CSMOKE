/**
 * CS2 TACTICAL LINEUPS - SERWER REST API (BACKEND)
 *
 * Tryby bazy danych:
 * 1. SQLite (wbudowany node:sqlite, Node.js 22+) - domyślnie, plik backend/cs2lineups.db
 * 2. PostgreSQL - gdy ustawiona jest zmienna DATABASE_URL (wymaga: npm install pg)
 *
 * Autoryzacja: token Bearer (tabela auth_tokens). Role: 0 = GUEST, 1 = USER, 2 = ADMIN.
 */

const http = require('http');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.SQLITE_PATH || path.join(__dirname, 'cs2lineups.db');
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dni
const MAX_BODY_BYTES = 15 * 1024 * 1024;       // zrzuty ekranu jako base64
const PLACEHOLDER = 'assets/images/black_placeholder.png';
const DEFAULT_BIND = 'bind "c" "+jump; -attack; -attack2"';

const ROLE = { GUEST: 0, USER: 1, ADMIN: 2 };

// ---------------------------------------------------------------------------
// POŁĄCZENIE Z BAZĄ (jednolite, asynchroniczne API dla SQLite i PostgreSQL)
// ---------------------------------------------------------------------------
let rawDb = null;
let isPostgres = false;

if (process.env.DATABASE_URL) {
  try {
    const { Pool } = require('pg');
    rawDb = new Pool({ connectionString: process.env.DATABASE_URL });
    isPostgres = true;
    console.log('[DB] PostgreSQL:', process.env.DATABASE_URL.split('@')[1] || 'remote');
  } catch (e) {
    console.warn('[DB] Brak biblioteki "pg" (npm install pg). Przełączam na SQLite.');
  }
}

if (!rawDb) {
  const { DatabaseSync } = require('node:sqlite');
  rawDb = new DatabaseSync(DB_PATH);
  rawDb.exec('PRAGMA foreign_keys = ON;');
  console.log('[DB] SQLite:', DB_PATH);
}

// Zamiana placeholderów "?" na "$1, $2..." dla PostgreSQL
function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + (++i));
}

async function dbAll(sql, params = []) {
  if (isPostgres) return (await rawDb.query(toPg(sql), params)).rows;
  return rawDb.prepare(sql).all(...params);
}
async function dbGet(sql, params = []) {
  const rows = await dbAll(sql, params);
  return rows[0] || null;
}
async function dbRun(sql, params = []) {
  if (isPostgres) {
    const r = await rawDb.query(toPg(sql), params);
    return { changes: r.rowCount };
  }
  const info = rawDb.prepare(sql).run(...params);
  return { changes: Number(info.changes), lastInsertRowid: Number(info.lastInsertRowid) };
}
async function dbInsert(sql, params = []) {
  // zwraca id nowego rekordu (SQLite: lastInsertRowid, PostgreSQL: RETURNING id)
  if (isPostgres) {
    const r = await rawDb.query(toPg(sql) + ' RETURNING id', params);
    return r.rows[0].id;
  }
  return (await dbRun(sql, params)).lastInsertRowid;
}

// ---------------------------------------------------------------------------
// HASŁA (scrypt z losową solą; zgodność wsteczna ze starym SHA-256)
// ---------------------------------------------------------------------------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function legacyHash(password) {
  return crypto.createHash('sha256').update(password + '_cs2lineups_salt_2026').digest('hex');
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$');
    const test = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === test.length && crypto.timingSafeEqual(test, expected);
  }
  return stored === legacyHash(password); // stare konta (SHA-256)
}

// ---------------------------------------------------------------------------
// SCHEMAT BAZY + DANE POCZĄTKOWE
// ---------------------------------------------------------------------------
async function initSchema() {
  const pk = isPostgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const ts = isPostgres ? 'TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP' : 'DATETIME DEFAULT CURRENT_TIMESTAMP';
  const real = isPostgres ? 'DOUBLE PRECISION' : 'REAL';

  await rawExec(`CREATE TABLE IF NOT EXISTS users (
    id ${pk}, email TEXT UNIQUE NOT NULL, nickname TEXT DEFAULT 'Gracz CS2',
    password_hash TEXT NOT NULL, role INTEGER NOT NULL DEFAULT 1, created_at ${ts})`);
  await rawExec(`CREATE TABLE IF NOT EXISTS auth_tokens (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at ${ts})`);
  await rawExec(`CREATE TABLE IF NOT EXISTS maps (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, display_name TEXT NOT NULL, radar_image_url TEXT NOT NULL,
    logo_image_url TEXT, active_pool ${isPostgres ? 'BOOLEAN DEFAULT TRUE' : 'INTEGER DEFAULT 1'}, description TEXT)`);
  await rawExec(`CREATE TABLE IF NOT EXISTS lineups (
    id ${pk}, map_id INTEGER NOT NULL REFERENCES maps(id), user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title TEXT NOT NULL, start_x ${real} NOT NULL, start_y ${real} NOT NULL, end_x ${real} NOT NULL, end_y ${real} NOT NULL,
    video_url TEXT DEFAULT '', crosshair_image_url TEXT DEFAULT '${PLACEHOLDER}',
    standing_image_url TEXT DEFAULT '${PLACEHOLDER}', landing_image_url TEXT DEFAULT '${PLACEHOLDER}',
    throw_type INTEGER NOT NULL DEFAULT 0, description TEXT, status INTEGER NOT NULL DEFAULT 0,
    side TEXT DEFAULT 'T', site TEXT DEFAULT 'MID', steps_json TEXT DEFAULT '[]',
    bind_recommendation TEXT DEFAULT '${DEFAULT_BIND}', created_at ${ts})`);

  // Migracja haseł demo: dawne wpisy "hash_admin_cs2" / "hash_user_cs2" z schema.sql
  // oraz konta ze starym SHA-256 działały dzięki obejściu w kodzie - teraz dostają prawdziwe hashe.
  const legacyDemo = { 'hash_admin_cs2': 'admin123', 'hash_user_cs2': 'player123' };
  for (const [placeholder, pass] of Object.entries(legacyDemo)) {
    await dbRun('UPDATE users SET password_hash = ? WHERE password_hash = ?', [hashPassword(pass), placeholder]);
  }

  if ((await dbGet('SELECT COUNT(*) AS c FROM users')).c == 0) {
    console.log('[DB] Seed: konta demo (admin@cs2lineups.local / admin123, player@cs2lineups.local / player123)');
    await dbRun('INSERT INTO users (id, email, nickname, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [1, 'admin@cs2lineups.local', 'CS2_Admin', hashPassword('admin123'), ROLE.ADMIN]);
    await dbRun('INSERT INTO users (id, email, nickname, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [2, 'player@cs2lineups.local', 'CS2_Player', hashPassword('player123'), ROLE.USER]);
    if (isPostgres) await rawDb.query("SELECT setval(pg_get_serial_sequence('users','id'), (SELECT MAX(id) FROM users))");
  }

  if ((await dbGet('SELECT COUNT(*) AS c FROM maps')).c == 0) {
    const maps = [
      [1, 'de_mirage', 'Mirage', 'mapy/mirage.png', 'mapy/mirage_logo.png', 1, 'Kluczowa kontrola środka (Mid) i egzekucje na bombsity A i B.'],
      [2, 'de_dust2', 'Dust II', 'mapy/dust2.png', 'mapy/dust2_logo.png', 1, 'Kultowa mapa z legendarnym smokiem na Xboxa i długą A.'],
      [3, 'de_ancient', 'Ancient', 'mapy/ancient.png', 'mapy/ancient_logo.png', 1, 'Ruiny w dżungli z ważną walką o Donuta i jaskinię B.'],
      [4, 'de_anubis', 'Anubis', 'mapy/anubis.png', 'mapy/anubis_logo.png', 1, 'Egipska lokacja z kanałami i mostem na środku.'],
      [5, 'de_nuke', 'Nuke (Upper)', 'mapy/nukeuper.png', 'mapy/nuke_logo.png', 1, 'Elektrownia z rozbudowanym przejściem Outside do Secretu.'],
      [6, 'de_overpass', 'Overpass', 'mapy/overpas.png', 'mapy/overpass_logo.png', 0, 'Park, kanały i wiadukt z trudnymi egzekucjami na B Monster.'],
      [7, 'de_cache', 'Cache', 'mapy/cashe.png', 'mapy/cache_logo.png', 0, 'Klasyczna strefa Czarnobyla z kluczowym smokiem na Z-Connector.']
    ];
    for (const m of maps) {
      if (isPostgres) m[5] = !!m[5];
      await dbRun('INSERT INTO maps (id, name, display_name, radar_image_url, logo_image_url, active_pool, description) VALUES (?, ?, ?, ?, ?, ?, ?)', m);
    }
  }

  if ((await dbGet('SELECT COUNT(*) AS c FROM lineups')).c == 0) {
    const steps = (a, b, c) => JSON.stringify([a, b, c]);
    const seed = [
      [301, 3, 1, 'Ancient: Smoke Drzwi na Mid z T-Spawn (T-Start)', 48.0, 86.0, 49.5, 55.0, 'mapy/jumphtrow-drzwi-na-mid-z-t.png', 1,
        'Rzut ze schodów T-Start na drewniane drzwi na środku (Mid Doors).', 'T', 'MID',
        steps('1. Ustaw się na schodach w strefie T-Start.', '2. Wyceluj w środek drewnianych drzwi w kamiennej bramie.', '3. Wykonaj Jumpthrow.')],
      [302, 3, 1, 'Ancient: Smoke na Cave z Ruins (Wejście na B)', 21.0, 59.0, 25.5, 36.5, 'mapy/jumpthrow-na-cave-z-t.png', 1,
        'Rzut ze skrzyni z plandeką w Ruins do korytarza Cave (Cheetah).', 'T', 'B',
        steps('1. Podejdź do skrzyni przykrytej plandeką w strefie Ruins.', '2. Wyceluj w kamienną płaskorzeźbę nad wejściem.', '3. Naciśnij bind Jumpthrow.')],
      [303, 3, 1, 'Ancient: Smoke na B Elbow ze spawnu CT (Pozycja 1)', 49.5, 18.0, 37.0, 25.0, 'mapy/jumpthrow-na-elbow-z-ct.png', 1,
        'Szybki rzut ze spawnu CT w dach świątyni na B Elbow.', 'CT', 'B',
        steps('1. Stań w strefie CT Start na wprost budynku.', '2. Wyceluj w środek spadzistego dachu.', '3. Wykonaj Jumpthrow po spawnie.')],
      [304, 3, 1, 'Ancient: Smoke na Głębokie Elbow (Elbow 2) ze spawnu CT', 52.0, 18.5, 32.0, 28.5, 'mapy/jumphtow-na-elbow2-z-ct.png', 1,
        'Głęboki smoke z prawej ściany CT Start w kalenicę dachu na Elbow.', 'CT', 'B',
        steps('1. Ustaw się przy prawej kamiennej ścianie porośniętej pnączami.', '2. Wyceluj w kalenicę dachu.', '3. Wykonaj Jumpthrow.')]
    ];
    for (const s of seed) {
      await dbRun(`INSERT INTO lineups (id, map_id, user_id, title, start_x, start_y, end_x, end_y,
        crosshair_image_url, standing_image_url, landing_image_url, throw_type, description, status, side, site, steps_json, bind_recommendation)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
        [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[8], PLACEHOLDER, s[9], s[10], s[11], s[12], s[13], DEFAULT_BIND]);
    }
    if (isPostgres) await rawDb.query("SELECT setval(pg_get_serial_sequence('lineups','id'), (SELECT MAX(id) FROM lineups))");
    console.log('[DB] Seed: 7 map i 4 lineupy.');
  }

  await dbRun('DELETE FROM auth_tokens WHERE created_at < ?', [new Date(Date.now() - TOKEN_TTL_MS).toISOString().replace('T', ' ').slice(0, 19)]);
}

async function rawExec(sql) {
  if (isPostgres) await rawDb.query(sql); else rawDb.exec(sql);
}

// ---------------------------------------------------------------------------
// POMOCNICZE
// ---------------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function mapMap(r) {
  return {
    id: r.id, name: r.name, displayName: r.display_name, radarImageUrl: r.radar_image_url,
    logoImageUrl: r.logo_image_url, activePool: Boolean(r.active_pool), description: r.description || ''
  };
}

function mapLineup(r) {
  let steps = [];
  try { steps = JSON.parse(r.steps_json || '[]'); } catch (e) {}
  return {
    id: Number(r.id), mapId: r.map_id, userId: r.user_id,
    title: r.title, startX: Number(r.start_x), startY: Number(r.start_y), endX: Number(r.end_x), endY: Number(r.end_y),
    videoURL: r.video_url || '',
    crosshairImageUrl: r.crosshair_image_url || PLACEHOLDER,
    standingImageUrl: r.standing_image_url || PLACEHOLDER,
    landingImageUrl: r.landing_image_url || PLACEHOLDER,
    throwType: r.throw_type, description: r.description || '', status: r.status,
    side: r.side || 'T', site: r.site || 'MID', steps,
    bindRecommendation: r.bind_recommendation || DEFAULT_BIND,
    createdAt: r.created_at ? new Date(String(r.created_at).replace(' ', 'T') + (String(r.created_at).includes('T') || String(r.created_at).includes('Z') ? '' : 'Z')).toISOString() : new Date().toISOString()
  };
}

function mapUser(r) {
  return { id: Number(r.id), email: r.email, nickname: r.nickname, role: r.role, createdAt: r.created_at };
}

function cleanToken(header) {
  return String(header || '').replace(/^Bearer\s+/i, '').trim();
}

async function getUserByToken(header) {
  const token = cleanToken(header);
  if (!token) return null;
  const row = await dbGet(`SELECT u.id, u.email, u.nickname, u.role, u.created_at, t.created_at AS token_created
    FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ?`, [token]);
  if (!row) return null;
  const created = new Date(String(row.token_created).replace(' ', 'T') + (String(row.token_created).includes('Z') ? '' : 'Z')).getTime();
  if (Number.isFinite(created) && Date.now() - created > TOKEN_TTL_MS) {
    await dbRun('DELETE FROM auth_tokens WHERE token = ?', [token]);
    return null;
  }
  return row;
}

async function issueToken(userId) {
  const token = 'token_' + crypto.randomBytes(24).toString('hex');
  await dbRun('INSERT INTO auth_tokens (token, user_id) VALUES (?, ?)', [token, userId]);
  return token;
}

function requireUser(user) {
  if (!user) throw new HttpError(401, 'Musisz być zalogowany.');
  return user;
}
function requireAdmin(user) {
  requireUser(user);
  if (user.role !== ROLE.ADMIN) throw new HttpError(403, 'Ta akcja wymaga uprawnień Administratora.');
  return user;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function validateEmail(email) {
  if (!EMAIL_RE.test(email) || email.length > 200) throw new HttpError(400, 'Podaj poprawny adres e-mail.');
}
function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 4) throw new HttpError(400, 'Hasło musi mieć co najmniej 4 znaki.');
  if (pw.length > 200) throw new HttpError(400, 'Hasło jest zbyt długie.');
}

// Obrazy: tylko ścieżki lokalne projektu lub data:image (png/jpeg/webp/gif)
function sanitizeImage(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const v = String(value);
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) return v;
  if (/^(mapy|assets)\/[\w\-./ ]+$/.test(v) && !v.includes('..')) return v;
  return fallback;
}

function toNum01(v, name) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new HttpError(400, `Pole ${name} musi być liczbą 0-100.`);
  return n;
}

// Proste ograniczenie prób logowania (IP + e-mail)
const loginAttempts = new Map();
function checkLoginRate(key) {
  const now = Date.now();
  const rec = (loginAttempts.get(key) || []).filter(t => now - t < 15 * 60 * 1000);
  loginAttempts.set(key, rec);
  if (rec.length >= 10) throw new HttpError(429, 'Zbyt wiele prób logowania. Spróbuj ponownie za kilkanaście minut.');
}
function registerLoginFailure(key) {
  const rec = loginAttempts.get(key) || [];
  rec.push(Date.now());
  loginAttempts.set(key, rec);
}

async function countAdmins() {
  return Number((await dbGet('SELECT COUNT(*) AS c FROM users WHERE role = ?', [ROLE.ADMIN])).c);
}

// ---------------------------------------------------------------------------
// SERWER HTTP
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;

  const sendJson = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  const getBody = () => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(new HttpError(413, 'Żądanie jest zbyt duże (maks. 15 MB).')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try { resolve(JSON.parse(text)); } catch (e) { reject(new HttpError(400, 'Nieprawidłowy JSON.')); }
    });
    req.on('error', reject);
  });

  try {
    const authHeader = req.headers['authorization'] || '';
    const me = await getUserByToken(authHeader);
    let m;

    // ---- HEALTH ----
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(200, { status: 'OK', type: isPostgres ? 'PostgreSQL' : 'SQLite' });
    }

    // ---- AUTH ----
    if (pathname === '/api/auth/register' && method === 'POST') {
      const p = await getBody();
      const email = String(p.email || '').trim().toLowerCase();
      const password = String(p.password || '');
      const nickname = String(p.nickname || '').trim().slice(0, 40) || email.split('@')[0];
      validateEmail(email); validatePassword(password);
      if (await dbGet('SELECT id FROM users WHERE email = ?', [email])) {
        throw new HttpError(409, 'Użytkownik o podanym adresie e-mail już istnieje.');
      }
      const id = await dbInsert('INSERT INTO users (email, nickname, password_hash, role) VALUES (?, ?, ?, ?)',
        [email, nickname, hashPassword(password), ROLE.USER]); // rejestracja zawsze = USER
      const token = await issueToken(id);
      return sendJson(201, { success: true, token, user: { id: Number(id), email, nickname, role: ROLE.USER } });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const p = await getBody();
      const email = String(p.email || '').trim().toLowerCase();
      const password = String(p.password || '');
      if (!email || !password) throw new HttpError(400, 'Podaj e-mail oraz hasło.');
      const rateKey = (req.socket.remoteAddress || '') + '|' + email;
      checkLoginRate(rateKey);
      const user = await dbGet('SELECT * FROM users WHERE email = ?', [email]);
      if (!user || !verifyPassword(password, user.password_hash)) {
        registerLoginFailure(rateKey);
        throw new HttpError(401, 'Nieprawidłowy adres e-mail lub hasło.');
      }
      if (!user.password_hash.startsWith('scrypt$')) { // automatyczna migracja starego hasha
        await dbRun('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(password), user.id]);
      }
      const token = await issueToken(user.id);
      return sendJson(200, { success: true, token, user: { id: Number(user.id), email: user.email, nickname: user.nickname, role: user.role } });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      requireUser(me);
      return sendJson(200, { user: mapUser(me) });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const token = cleanToken(authHeader);
      if (token) await dbRun('DELETE FROM auth_tokens WHERE token = ?', [token]);
      return sendJson(200, { success: true });
    }

    // ---- UŻYTKOWNICY (tylko ADMIN) ----
    if (pathname === '/api/users' && method === 'GET') {
      requireAdmin(me);
      const rows = await dbAll(`SELECT u.id, u.email, u.nickname, u.role, u.created_at,
        (SELECT COUNT(*) FROM lineups l WHERE l.user_id = u.id) AS lineups_count FROM users u ORDER BY u.id ASC`);
      return sendJson(200, rows.map(r => ({ ...mapUser(r), lineupsCount: Number(r.lineups_count) })));
    }

    if (pathname === '/api/users' && method === 'POST') {
      requireAdmin(me);
      const p = await getBody();
      const email = String(p.email || '').trim().toLowerCase();
      const nickname = String(p.nickname || '').trim().slice(0, 40) || email.split('@')[0];
      const role = p.role === undefined ? ROLE.USER : Number(p.role);
      validateEmail(email); validatePassword(String(p.password || ''));
      if (![ROLE.USER, ROLE.ADMIN].includes(role)) throw new HttpError(400, 'Rola musi być 1 (USER) lub 2 (ADMIN).');
      if (await dbGet('SELECT id FROM users WHERE email = ?', [email])) throw new HttpError(409, 'Użytkownik o takim e-mailu już istnieje.');
      const id = await dbInsert('INSERT INTO users (email, nickname, password_hash, role) VALUES (?, ?, ?, ?)',
        [email, nickname, hashPassword(String(p.password)), role]);
      return sendJson(201, { id: Number(id), email, nickname, role });
    }

    if ((m = pathname.match(/^\/api\/users\/(\d+)$/))) {
      const id = Number(m[1]);
      if (method === 'PUT') {
        requireAdmin(me);
        const target = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
        if (!target) throw new HttpError(404, 'Nie znaleziono użytkownika.');
        const p = await getBody();
        const sets = []; const vals = [];
        if (p.nickname !== undefined) { sets.push('nickname = ?'); vals.push(String(p.nickname).trim().slice(0, 40) || target.nickname); }
        if (p.email !== undefined) {
          const email = String(p.email).trim().toLowerCase(); validateEmail(email);
          const dup = await dbGet('SELECT id FROM users WHERE email = ? AND id <> ?', [email, id]);
          if (dup) throw new HttpError(409, 'Ten adres e-mail jest już zajęty.');
          sets.push('email = ?'); vals.push(email);
        }
        if (p.role !== undefined) {
          const role = Number(p.role);
          if (![ROLE.USER, ROLE.ADMIN].includes(role)) throw new HttpError(400, 'Rola musi być 1 (USER) lub 2 (ADMIN).');
          if (target.role === ROLE.ADMIN && role !== ROLE.ADMIN && await countAdmins() <= 1) {
            throw new HttpError(400, 'Nie można odebrać uprawnień ostatniemu administratorowi.');
          }
          sets.push('role = ?'); vals.push(role);
        }
        if (p.password !== undefined && p.password !== '') {
          validatePassword(String(p.password));
          sets.push('password_hash = ?'); vals.push(hashPassword(String(p.password)));
        }
        if (!sets.length) throw new HttpError(400, 'Brak danych do zmiany.');
        await dbRun(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
        if (p.role !== undefined || p.password) await dbRun('DELETE FROM auth_tokens WHERE user_id = ? AND token <> ?', [id, cleanToken(authHeader)]);
        const updated = await dbGet('SELECT id, email, nickname, role, created_at FROM users WHERE id = ?', [id]);
        return sendJson(200, mapUser(updated));
      }
      if (method === 'DELETE') {
        requireAdmin(me);
        if (id === Number(me.id)) throw new HttpError(400, 'Nie możesz usunąć własnego konta.');
        const target = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
        if (!target) throw new HttpError(404, 'Nie znaleziono użytkownika.');
        if (target.role === ROLE.ADMIN && await countAdmins() <= 1) throw new HttpError(400, 'Nie można usunąć ostatniego administratora.');
        await dbRun('DELETE FROM auth_tokens WHERE user_id = ?', [id]);
        await dbRun('UPDATE lineups SET user_id = NULL WHERE user_id = ?', [id]);
        await dbRun('DELETE FROM users WHERE id = ?', [id]);
        return sendJson(200, { success: true, deletedId: id });
      }
    }

    // ---- MAPY ----
    if (pathname === '/api/maps' && method === 'GET') {
      return sendJson(200, (await dbAll('SELECT * FROM maps ORDER BY id ASC')).map(mapMap));
    }

    // ---- LINEUPY ----
    if (pathname === '/api/lineups' && method === 'GET') {
      const mapId = parsedUrl.searchParams.get('mapId');
      let sql = 'SELECT * FROM lineups'; const where = []; const params = [];
      if (mapId) { where.push('map_id = ?'); params.push(Number(mapId)); }
      if (!me) { where.push('status = 1'); }
      else if (me.role !== ROLE.ADMIN) { where.push('(status = 1 OR user_id = ?)'); params.push(me.id); }
      if (where.length) sql += ' WHERE ' + where.join(' AND ');
      sql += ' ORDER BY id ASC';
      return sendJson(200, (await dbAll(sql, params)).map(mapLineup));
    }

    if (pathname === '/api/lineups' && method === 'POST') {
      requireUser(me);
      const p = await getBody();
      const mapId = Number(p.mapId);
      if (!(await dbGet('SELECT id FROM maps WHERE id = ?', [mapId]))) throw new HttpError(400, 'Nieprawidłowa mapa.');
      const title = String(p.title || '').trim().slice(0, 200);
      if (!title) throw new HttpError(400, 'Tytuł lineupu jest wymagany.');
      const throwType = Number(p.throwType || 0);
      if (![0, 1, 2].includes(throwType)) throw new HttpError(400, 'Nieprawidłowy typ rzutu.');
      const side = p.side === 'CT' ? 'CT' : 'T';
      const site = ['MID', 'A', 'B'].includes(p.site) ? p.site : 'MID';
      const crosshair = sanitizeImage(p.crosshairImageUrl, PLACEHOLDER);
      const standing = sanitizeImage(p.standingImageUrl, crosshair);
      const landing = sanitizeImage(p.landingImageUrl, PLACEHOLDER);
      const steps = Array.isArray(p.steps) ? p.steps.slice(0, 20).map(s => String(s).slice(0, 500)) : [];
      // ADMIN -> od razu APPROVED, USER -> PENDING (status zawsze ustala serwer)
      const status = me.role === ROLE.ADMIN ? 1 : 0;
      const id = await dbInsert(`INSERT INTO lineups (map_id, user_id, title, start_x, start_y, end_x, end_y,
        crosshair_image_url, standing_image_url, landing_image_url, throw_type, description, status, side, site, steps_json, bind_recommendation)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [mapId, me.id, title, toNum01(p.startX, 'startX'), toNum01(p.startY, 'startY'), toNum01(p.endX, 'endX'), toNum01(p.endY, 'endY'),
          crosshair, standing, landing, throwType, String(p.description || '').slice(0, 2000), status, side, site,
          JSON.stringify(steps), DEFAULT_BIND]);
      return sendJson(201, mapLineup(await dbGet('SELECT * FROM lineups WHERE id = ?', [id])));
    }

    if ((m = pathname.match(/^\/api\/lineups\/(\d+)$/))) {
      const id = Number(m[1]);

      if (method === 'PUT') {
        requireUser(me);
        const lineup = await dbGet('SELECT * FROM lineups WHERE id = ?', [id]);
        if (!lineup) throw new HttpError(404, 'Nie znaleziono lineupu.');
        const isAdmin = me.role === ROLE.ADMIN;
        const isOwner = lineup.user_id !== null && Number(lineup.user_id) === Number(me.id);
        if (!isAdmin && !isOwner) throw new HttpError(403, 'Możesz edytować tylko własne lineupy.');
        const p = await getBody();
        const sets = []; const vals = [];

        if (p.status !== undefined) { // moderacja (verifyLineup) - wyłącznie ADMIN
          requireAdmin(me);
          const st = Number(p.status);
          if (![0, 1, 2].includes(st)) throw new HttpError(400, 'Nieprawidłowy status.');
          sets.push('status = ?'); vals.push(st);
        }
        if (p.title !== undefined) { const t = String(p.title).trim().slice(0, 200); if (t) { sets.push('title = ?'); vals.push(t); } }
        if (p.description !== undefined) { sets.push('description = ?'); vals.push(String(p.description).slice(0, 2000)); }
        for (const [field, col] of [['crosshairImageUrl', 'crosshair_image_url'], ['standingImageUrl', 'standing_image_url'], ['landingImageUrl', 'landing_image_url']]) {
          if (p[field] !== undefined) { sets.push(`${col} = ?`); vals.push(sanitizeImage(p[field], PLACEHOLDER)); }
        }
        if (!sets.length) throw new HttpError(400, 'Brak danych do zmiany.');
        await dbRun(`UPDATE lineups SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
        return sendJson(200, mapLineup(await dbGet('SELECT * FROM lineups WHERE id = ?', [id])));
      }

      if (method === 'DELETE') {
        requireUser(me);
        const lineup = await dbGet('SELECT user_id FROM lineups WHERE id = ?', [id]);
        if (!lineup) throw new HttpError(404, 'Nie znaleziono lineupu.');
        const isOwner = lineup.user_id !== null && Number(lineup.user_id) === Number(me.id);
        if (me.role !== ROLE.ADMIN && !isOwner) throw new HttpError(403, 'Możesz usuwać tylko własne lineupy.');
        await dbRun('DELETE FROM lineups WHERE id = ?', [id]);
        return sendJson(200, { success: true, deletedId: id });
      }
    }

    throw new HttpError(404, 'Nie znaleziono endpointu API: ' + pathname);
  } catch (err) {
    if (err instanceof HttpError) return sendJson(err.status, { error: err.message });
    console.error('Błąd zapytania API:', err);
    return sendJson(500, { error: 'Wewnętrzny błąd serwera.' });
  }
});

initSchema().then(() => {
  server.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('  CS2 TACTICAL LINEUPS - BACKEND REST API');
    console.log('='.repeat(60));
    console.log(`API: http://localhost:${PORT}/api  (baza: ${isPostgres ? 'PostgreSQL' : 'SQLite'})`);
    console.log('='.repeat(60));
  });
}).catch(err => {
  console.error('[DB] Nie udało się zainicjalizować bazy:', err);
  process.exit(1);
});
