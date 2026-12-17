import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = path.join(__dirname, 'cs2lineups.db');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// ============================================================================
// BAZA DANYCH SQLITE (tabele: users, maps, lineups, sessions)
// ============================================================================
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
const newDatabase = !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").get();

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    nickname TEXT NOT NULL DEFAULT 'Gracz CS2',
    password_hash TEXT NOT NULL,
    role INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS maps (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    radar_image_url TEXT NOT NULL,
    logo_image_url TEXT,
    active_pool INTEGER DEFAULT 1,
    description TEXT
  );

  CREATE TABLE IF NOT EXISTS lineups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    map_id INTEGER NOT NULL,
    user_id INTEGER,
    title TEXT NOT NULL,
    start_x REAL NOT NULL,
    start_y REAL NOT NULL,
    end_x REAL NOT NULL,
    end_y REAL NOT NULL,
    video_url TEXT DEFAULT '',
    crosshair_image_url TEXT DEFAULT 'assets/images/black_placeholder.png',
    standing_image_url TEXT DEFAULT 'assets/images/black_placeholder.png',
    landing_image_url TEXT DEFAULT 'assets/images/black_placeholder.png',
    throw_type INTEGER NOT NULL DEFAULT 0,
    description TEXT DEFAULT '',
    steps_json TEXT DEFAULT '[]',
    bind_recommendation TEXT DEFAULT 'bind "c" "+jump; -attack; -attack2"',
    status INTEGER NOT NULL DEFAULT 0,
    side TEXT DEFAULT 'T',
    site TEXT DEFAULT 'MID',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

function seedDatabase() {
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, nickname, password_hash, role)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertUser.run(1, 'admin@cs2lineups.local', 'CS2_Admin', hashPassword('admin123'), 2);
  insertUser.run(2, 'player@cs2lineups.local', 'CS2_Player', hashPassword('player123'), 1);

  const insertMap = db.prepare(`
    INSERT OR IGNORE INTO maps (id, name, display_name, radar_image_url, logo_image_url, active_pool, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const maps = [
    [1, 'de_mirage', 'Mirage', 'mapy/mirage.png', 'mapy/mirage_logo.png', 1, 'Klasyczna mapa turniejowa osadzona na Bliskim Wschodzie. Kluczowa kontrola środka (Mid) i A ramp.'],
    [2, 'de_dust2', 'Dust II', 'mapy/dust2.png', 'mapy/dust2_logo.png', 1, 'Najbardziej kultowa mapa Counter-Strike. Prosty układ czterech alei z legendarną bramą na środku i długą A.'],
    [3, 'de_ancient', 'Ancient', 'mapy/ancient.png', 'mapy/ancient_logo.png', 1, 'Ruiny Azteków w bujnym lesie deszczowym. Szybkie starcia o kontrolę Donuta i B Cave.'],
    [4, 'de_anubis', 'Anubis', 'mapy/anubis.png', 'mapy/anubis_logo.png', 1, 'Egipska lokacja nad kanałem wodnym. Wiele poziomów i dynamiczna kontrola Mid Bridge.'],
    [5, 'de_nuke', 'Nuke (Upper)', 'mapy/nukeuper.png', 'mapy/nuke_logo.png', 1, 'Dwupoziomowy kompleks elektrowni atomowej. Ważne ściany smoke\'ów na Outside i A Site.'],
    [6, 'de_overpass', 'Overpass', 'mapy/overpas.png', 'mapy/overpass_logo.png', 0, 'Berliński park, kanały i wiadukt kolejowy. Trudne do skoordynowania egzekucje na B Short i Monster.'],
    [7, 'de_cache', 'Cache', 'mapy/cashe.png', 'mapy/cache_logo.png', 0, 'Opuszczona strefa Czarnobyla. Klasyczna mapa wymagająca precyzyjnych smoke\'ów na Mid i Checkers.']
  ];
  for (const m of maps) insertMap.run(...m);

  const insertLineup = db.prepare(`
    INSERT OR IGNORE INTO lineups (
      id, map_id, user_id, title, start_x, start_y, end_x, end_y,
      video_url, crosshair_image_url, standing_image_url, landing_image_url,
      throw_type, description, steps_json, bind_recommendation, status, side, site
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedLineups = [
    [
      301, 3, 1,
      'Ancient: Smoke Drzwi na Mid z T-Spawn (T-Start)',
      48.0, 86.0, 49.5, 55.0, '',
      'mapy/jumphtrow-drzwi-na-mid-z-t.png',
      'mapy/jumphtrow-drzwi-na-mid-z-t.png',
      'assets/images/black_placeholder.png',
      1,
      'Rzut ze strefy T-Start (schodki na spawnie T). Granat leci nad kamiennymi łukami i ląduje idealnie w drewnianych wrotach na środku (Mid Doors), odcinając snajpera CT i ułatwiając przejęcie Midu.',
      JSON.stringify([
        '1. Ustaw się na schodach w strefie T-Start (spawn Terrorystów).',
        '2. Wyjmij Smoke i wyceluj dokładnie w środek drewnianych drzwi w kamiennej bramie na wprost.',
        '3. Wykonaj Jumpthrow (rzut ze skokiem).'
      ]),
      'bind "c" "+jump; -attack; -attack2"',
      1, 'T', 'MID'
    ],
    [
      302, 3, 1,
      'Ancient: Smoke na Cave z Ruins (Wejście na B)',
      21.0, 59.0, 25.5, 36.5, '',
      'mapy/jumpthrow-na-cave-z-t.png',
      'mapy/jumpthrow-na-cave-z-t.png',
      'assets/images/black_placeholder.png',
      1,
      'Rzut ze strefy Ruins (przed wejściem na B). Zablokuj się przy skrzyni z plandeką i rzuć Jumpthrow w płaskorzeźbę nad wejściem B. Granat wpada do korytarza Cave (Cheetah), uniemożliwiając obrońcom CT kontrolę rampy B.',
      JSON.stringify([
        '1. Podejdź do skrzyni przykrytej plandeką w strefie Ruins.',
        '2. Wyceluj w kamienną płaskorzeźbę nad wejściem do przejścia B.',
        '3. Naciśnij bind Jumpthrow.'
      ]),
      'bind "c" "+jump; -attack; -attack2"',
      1, 'T', 'B'
    ],
    [
      303, 3, 1,
      'Ancient: Smoke na B Elbow ze spawnu CT (Pozycja 1)',
      49.5, 18.0, 37.0, 25.0, '',
      'mapy/jumpthrow-na-elbow-z-ct.png',
      'mapy/jumpthrow-na-elbow-z-ct.png',
      'assets/images/black_placeholder.png',
      1,
      'Szybki smoke ze spawnu Antyterrorystów (CT Start). Rzucony w dach budynku świątynnego w ułamku sekundy gasi przejście B Elbow / B Short, zatrzymując szybki rush Terrorystów na bombside B.',
      JSON.stringify([
        '1. Stań w strefie CT Start na wprost budynku z oznaczeniami Plaza B i Plaza A.',
        '2. Wyceluj w środek spadzistego dachu nad filarem rozdzielającym wejścia.',
        '3. Wykonaj Jumpthrow natychmiast po spawnie rundy.'
      ]),
      'bind "c" "+jump; -attack; -attack2"',
      1, 'CT', 'B'
    ],
    [
      304, 3, 1,
      'Ancient: Smoke na Głębokie Elbow (Elbow 2) ze spawnu CT',
      52.0, 18.5, 32.0, 28.5, '',
      'mapy/jumphtow-na-elbow2-z-ct.png',
      'mapy/jumphtow-na-elbow2-z-ct.png',
      'assets/images/black_placeholder.png',
      1,
      'Alternatywny, głęboki smoke na Elbow ze spawnu CT. Gracz stoi przy prawej ścianie pokrytej pnączami i celuje w samą kalenicę (szczyt dachu). Dym odcina głębszą część korytarza Elbow w stronę Bombsitu B.',
      JSON.stringify([
        '1. Ustaw się przy prawej kamiennej ścianie porośniętej pnączami w CT Start.',
        '2. Wyceluj w szczyt krawędzi (kalenicę) dachu świątyni.',
        '3. Wykonaj Jumpthrow z lewego przycisku myszy.'
      ]),
      'bind "c" "+jump; -attack; -attack2"',
      1, 'CT', 'B'
    ]
  ];

  for (const l of seedLineups) insertLineup.run(...l);
}

// Usunięte konta i rzuty przykładowe nie mogą wracać po restarcie.
if (newDatabase) seedDatabase();

// ============================================================================
// POMOCNICZE FUNKCJE HTTP / JSON / SESJA / UPLOAD
// ============================================================================
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const MAX = 15 * 1024 * 1024; // dwa zrzuty po 5 MB po zakodowaniu base64
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX) {
        reject(Object.assign(new Error('Zbyt duży rozmiar żądania'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Nieprawidłowy format JSON'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getAuthToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = parseCookies(req);
  return cookies.cs2_session || null;
}

function getSessionUser(req) {
  const token = getAuthToken(req);
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.email, u.nickname, u.role, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  return row || null;
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, Date.now());
  return token;
}

function saveImageIfDataUrl(val, fallback = 'assets/images/black_placeholder.png') {
  if (!val || typeof val !== 'string') return fallback;
  if (!val.startsWith('data:image/')) {
    // Bezpieczna ścieżka lokalna
    return val.startsWith('/') ? val.slice(1) : val;
  }
  const match = val.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) throw Object.assign(new Error('Wybierz obraz PNG, JPG lub WebP.'), { status: 400 });
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) throw Object.assign(new Error('Maksymalny rozmiar zdjęcia to 5 MB.'), { status: 413 });
  const filename = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  return `uploads/${filename}`;
}

function availableImage(url) {
  if (url && /^(mapy|uploads|assets\/images)\/[\w.-]+$/i.test(url) && fs.existsSync(path.join(__dirname, url))) {
    return url;
  }
  return 'assets/images/black_placeholder.png';
}

function formatLineupRow(row) {
  let steps = [];
  try {
    steps = JSON.parse(row.steps_json || '[]');
  } catch {
    steps = [];
  }
  return {
    id: row.id,
    mapId: row.map_id,
    userId: row.user_id,
    author: row.author || 'CS2_User',
    title: row.title,
    startX: row.start_x,
    startY: row.start_y,
    endX: row.end_x,
    endY: row.end_y,
    videoURL: row.video_url || '',
    crosshairImageUrl: availableImage(row.crosshair_image_url),
    standingImageUrl: availableImage(row.standing_image_url),
    landingImageUrl: availableImage(row.landing_image_url),
    throwType: row.throw_type,
    description: row.description || '',
    steps,
    bindRecommendation: row.bind_recommendation || 'bind "c" "+jump; -attack; -attack2"',
    status: row.status,
    side: row.side || 'T',
    site: row.site || 'MID',
    createdAt: row.created_at
  };
}

// ============================================================================
// ROUTER API I SERWER STATYCZNY
// ============================================================================
const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(urlObj.pathname);

    // --- API ROUTES ---
    if (pathname.startsWith('/api/')) {
      // 1. AUTH: LOGIN
      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || !password) {
          return sendJson(res, 400, { success: false, error: 'Podaj adres e-mail oraz hasło.' });
        }
        const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email);
        if (!user || !verifyPassword(password, user.password_hash)) {
          return sendJson(res, 401, { success: false, error: 'Nieprawidłowy e-mail lub hasło.' });
        }
        const token = createSession(user.id);
        const safeUser = { id: user.id, email: user.email, nickname: user.nickname, role: user.role, createdAt: user.created_at };
        return sendJson(res, 200, { success: true, token, user: safeUser }, {
          'Set-Cookie': `cs2_session=${token}; Path=/; HttpOnly; SameSite=Lax`
        });
      }

      // 2. AUTH: REGISTER
      if (pathname === '/api/auth/register' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const nickname = String(body.nickname || '').trim() || email.split('@')[0];
        const password = String(body.password || '');

        if (!email || !email.includes('@')) {
          return sendJson(res, 400, { success: false, error: 'Podaj poprawny adres e-mail.' });
        }
        if (nickname.length < 2 || nickname.length > 30) {
          return sendJson(res, 400, { success: false, error: 'Nick musi mieć od 2 do 30 znaków.' });
        }
        if (password.length < 4) {
          return sendJson(res, 400, { success: false, error: 'Hasło musi mieć co najmniej 4 znaki.' });
        }

        const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
        if (existing) {
          return sendJson(res, 409, { success: false, error: 'Użytkownik o takim adresie e-mail już istnieje!' });
        }

        const result = db.prepare('INSERT INTO users (email, nickname, password_hash, role) VALUES (?, ?, ?, 1)')
          .run(email, nickname, hashPassword(password));
        const userId = Number(result.lastInsertRowid);
        const token = createSession(userId);
        const safeUser = { id: userId, email, nickname, role: 1, createdAt: new Date().toISOString() };
        return sendJson(res, 201, { success: true, token, user: safeUser }, {
          'Set-Cookie': `cs2_session=${token}; Path=/; HttpOnly; SameSite=Lax`
        });
      }

      // 3. AUTH: LOGOUT
      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        const token = getAuthToken(req);
        if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        return sendJson(res, 200, { success: true }, {
          'Set-Cookie': 'cs2_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'
        });
      }

      // 4. AUTH: ME
      if (pathname === '/api/auth/me' && req.method === 'GET') {
        const user = getSessionUser(req);
        return sendJson(res, 200, { user: user ? { id: user.id, email: user.email, nickname: user.nickname, role: user.role, createdAt: user.created_at } : null });
      }

      // 5. MAPS: LIST
      if (pathname === '/api/maps' && req.method === 'GET') {
        const rows = db.prepare('SELECT * FROM maps ORDER BY id').all();
        return sendJson(res, 200, rows.map(m => ({
          id: m.id,
          name: m.name,
          displayName: m.display_name,
          radarImageUrl: m.radar_image_url,
          logoImageUrl: m.logo_image_url,
          activePool: Boolean(m.active_pool),
          description: m.description
        })));
      }

      // 6. LINEUPS: LIST
      if (pathname === '/api/lineups' && req.method === 'GET') {
        const currentUser = getSessionUser(req);
        let rows;
        if (currentUser && currentUser.role === 2) {
          rows = db.prepare(`
            SELECT l.*, u.nickname AS author
            FROM lineups l
            LEFT JOIN users u ON u.id = l.user_id
            ORDER BY l.id DESC
          `).all();
        } else if (currentUser && currentUser.role === 1) {
          rows = db.prepare(`
            SELECT l.*, u.nickname AS author
            FROM lineups l
            LEFT JOIN users u ON u.id = l.user_id
            WHERE l.status = 1 OR l.user_id = ?
            ORDER BY l.id DESC
          `).all(currentUser.id);
        } else {
          rows = db.prepare(`
            SELECT l.*, u.nickname AS author
            FROM lineups l
            LEFT JOIN users u ON u.id = l.user_id
            WHERE l.status = 1
            ORDER BY l.id DESC
          `).all();
        }
        return sendJson(res, 200, rows.map(formatLineupRow));
      }

      // 7. LINEUPS: CREATE (zalogowany użytkownik lub admin)
      if (pathname === '/api/lineups' && req.method === 'POST') {
        const currentUser = getSessionUser(req);
        if (!currentUser || currentUser.role < 1) {
          return sendJson(res, 401, { error: 'Musisz być zalogowany, aby dodać lineup.' });
        }
        const body = await readJsonBody(req);
        const mapId = Number(body.mapId);
        const title = String(body.title || '').trim();
        const startX = Number(body.startX);
        const startY = Number(body.startY);
        const endX = Number(body.endX);
        const endY = Number(body.endY);
        const throwType = Number(body.throwType ?? 0);
        const side = ['T', 'CT'].includes(body.side) ? body.side : 'T';
        const site = ['MID', 'A', 'B'].includes(body.site) ? body.site : 'MID';
        const description = String(body.description || '').trim();
        const videoURL = String(body.videoURL || '').trim();
        const steps = Array.isArray(body.steps) ? body.steps : [];
        const bindRec = String(body.bindRecommendation || 'bind "c" "+jump; -attack; -attack2"');

        if (!title || title.length < 3) {
          return sendJson(res, 400, { error: 'Tytuł musi mieć co najmniej 3 znaki.' });
        }
        if (!db.prepare('SELECT 1 FROM maps WHERE id = ?').get(mapId) || ![0, 1, 2].includes(throwType)) {
          return sendJson(res, 400, { error: 'Wybierz mapę i typ rzutu.' });
        }
        if ([body.startX, body.startY, body.endX, body.endY].some(n => !Number.isFinite(n) || n < 0 || n > 100)) {
          return sendJson(res, 400, { error: 'Nieprawidłowe współrzędne na radarze.' });
        }

        const crosshairUrl = saveImageIfDataUrl(body.crosshairImageUrl);
        const standingUrl = body.standingImageUrl === body.crosshairImageUrl ? crosshairUrl : saveImageIfDataUrl(body.standingImageUrl, crosshairUrl);
        const landingUrl = saveImageIfDataUrl(body.landingImageUrl);
        const status = currentUser.role === 2 ? 1 : 0;

        const resInsert = db.prepare(`
          INSERT INTO lineups (
            map_id, user_id, title, start_x, start_y, end_x, end_y,
            video_url, crosshair_image_url, standing_image_url, landing_image_url,
            throw_type, description, steps_json, bind_recommendation, status, side, site
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          mapId, currentUser.id, title, startX, startY, endX, endY,
          videoURL, crosshairUrl, standingUrl, landingUrl,
          throwType, description, JSON.stringify(steps), bindRec, status, side, site
        );

        const created = db.prepare(`
          SELECT l.*, u.nickname AS author
          FROM lineups l
          LEFT JOIN users u ON u.id = l.user_id
          WHERE l.id = ?
        `).get(Number(resInsert.lastInsertRowid));

        return sendJson(res, 201, formatLineupRow(created));
      }

      // 8. LINEUPS: VERIFY (tylko Admin)
      const verifyMatch = pathname.match(/^\/api\/lineups\/(\d+)\/verify$/);
      if (verifyMatch && req.method === 'POST') {
        const currentUser = getSessionUser(req);
        if (!currentUser || currentUser.role !== 2) {
          return sendJson(res, 403, { error: 'Brak uprawnień administratora.' });
        }
        const id = Number(verifyMatch[1]);
        const body = await readJsonBody(req);
        const status = Number(body.status);
        if (![0, 1, 2].includes(status)) {
          return sendJson(res, 400, { error: 'Nieprawidłowy status.' });
        }
        const result = db.prepare('UPDATE lineups SET status = ? WHERE id = ?').run(status, id);
        if (!result.changes) return sendJson(res, 404, { error: 'Lineup nie istnieje.' });
        return sendJson(res, 200, { success: true });
      }

      // 9. LINEUPS: UPDATE / DELETE
      const lineupMatch = pathname.match(/^\/api\/lineups\/(\d+)$/);
      if (lineupMatch) {
        const id = Number(lineupMatch[1]);
        const currentUser = getSessionUser(req);
        if (!currentUser) {
          return sendJson(res, 401, { error: 'Musisz być zalogowany.' });
        }
        const existing = db.prepare('SELECT * FROM lineups WHERE id = ?').get(id);
        if (!existing) {
          return sendJson(res, 404, { error: 'Lineup nie istnieje.' });
        }
        const isAdmin = currentUser.role === 2;
        const isAuthor = currentUser.role === 1 && existing.user_id === currentUser.id;
        if (!isAdmin && !isAuthor) {
          return sendJson(res, 403, { error: 'Brak uprawnień.' });
        }

        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const nextStatus = isAdmin && [0, 1, 2].includes(Number(body.status)) ? Number(body.status) : existing.status;
          const crosshairUrl = body.crosshairImageUrl ? saveImageIfDataUrl(body.crosshairImageUrl, existing.crosshair_image_url) : existing.crosshair_image_url;
          const standingUrl = body.standingImageUrl ? saveImageIfDataUrl(body.standingImageUrl, existing.standing_image_url) : existing.standing_image_url;
          const landingUrl = body.landingImageUrl ? saveImageIfDataUrl(body.landingImageUrl, existing.landing_image_url) : existing.landing_image_url;

          db.prepare(`
            UPDATE lineups
            SET title = ?, description = ?, crosshair_image_url = ?, standing_image_url = ?, landing_image_url = ?, status = ?
            WHERE id = ?
          `).run(
            String(body.title || existing.title),
            String(body.description ?? existing.description),
            crosshairUrl,
            standingUrl,
            landingUrl,
            nextStatus,
            id
          );
          const updated = db.prepare('SELECT l.*, u.nickname AS author FROM lineups l LEFT JOIN users u ON u.id = l.user_id WHERE l.id = ?').get(id);
          return sendJson(res, 200, formatLineupRow(updated));
        }

        if (req.method === 'DELETE') {
          db.prepare('DELETE FROM lineups WHERE id = ?').run(id);
          return sendJson(res, 200, { success: true });
        }
      }

      // 10. USERS ADMINISTRATION (tylko Admin)
      if (pathname === '/api/users' && req.method === 'GET') {
        const currentUser = getSessionUser(req);
        if (!currentUser || currentUser.role !== 2) {
          return sendJson(res, 403, { error: 'Brak uprawnień administratora.' });
        }
        const users = db.prepare('SELECT id, email, nickname, role, created_at FROM users ORDER BY id ASC').all();
        return sendJson(res, 200, users.map(u => ({
          id: u.id,
          email: u.email,
          nickname: u.nickname,
          role: u.role,
          createdAt: u.created_at
        })));
      }

      if (pathname === '/api/users' && req.method === 'POST') {
        const currentUser = getSessionUser(req);
        if (!currentUser || currentUser.role !== 2) {
          return sendJson(res, 403, { error: 'Brak uprawnień administratora.' });
        }
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const nickname = String(body.nickname || '').trim();
        const password = String(body.password || '');
        const role = [0, 1, 2].includes(Number(body.role)) ? Number(body.role) : 1;

        if (!email || !email.includes('@') || !nickname || password.length < 4) {
          return sendJson(res, 400, { error: 'Podaj poprawny e-mail, nick oraz hasło (min. 4 znaki).' });
        }
        const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
        if (existing) {
          return sendJson(res, 409, { error: 'Użytkownik o takim adresie e-mail już istnieje.' });
        }
        const resInsert = db.prepare('INSERT INTO users (email, nickname, password_hash, role) VALUES (?, ?, ?, ?)')
          .run(email, nickname, hashPassword(password), role);
        const created = db.prepare('SELECT id, email, nickname, role, created_at FROM users WHERE id = ?').get(Number(resInsert.lastInsertRowid));
        return sendJson(res, 201, {
          id: created.id,
          email: created.email,
          nickname: created.nickname,
          role: created.role,
          createdAt: created.created_at
        });
      }

      const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
      if (userMatch) {
        const targetId = Number(userMatch[1]);
        const currentUser = getSessionUser(req);
        if (!currentUser || currentUser.role !== 2) {
          return sendJson(res, 403, { error: 'Brak uprawnień administratora.' });
        }
        const target = db.prepare('SELECT id, email, nickname, role FROM users WHERE id = ?').get(targetId);
        if (!target) {
          return sendJson(res, 404, { error: 'Użytkownik nie istnieje.' });
        }

        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const nextRole = [0, 1, 2].includes(Number(body.role)) ? Number(body.role) : target.role;
          if (targetId === currentUser.id && nextRole !== 2) {
            return sendJson(res, 400, { error: 'Nie możesz odebrać sobie uprawnień administratora.' });
          }
          const nextNick = body.nickname ? String(body.nickname).trim() : target.nickname;
          db.prepare('UPDATE users SET role = ?, nickname = ? WHERE id = ?').run(nextRole, nextNick, targetId);
          return sendJson(res, 200, { success: true });
        }

        if (req.method === 'DELETE') {
          if (targetId === currentUser.id) {
            return sendJson(res, 400, { error: 'Nie możesz usunąć aktualnie zalogowanego administratora.' });
          }
          db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
          return sendJson(res, 200, { success: true });
        }
      }

      return sendJson(res, 404, { error: 'Nie znaleziono endpointu API.' });
    }

    // --- STATIC FILE SERVING ---
    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const filePath = path.join(__dirname, safePath);

    const publicPath = path.relative(__dirname, filePath).split(path.sep).join('/');
    const isPublic = /^(index\.html|popup\.html|style\.css|csspopup\.css|logo\.png|js\/[\w\/-]+\.js|(?:mapy|assets|uploads)\/[\w\/-]+\.(?:png|jpe?g|webp|svg|ico))$/i.test(publicPath);
    if (!isPublic || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    if (err.status) return sendJson(res, err.status, { error: err.message });
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: err.message || 'Błąd wewnętrzny serwera' });
  }
});

const address = `http://localhost:${PORT}/`;
const launchBrowser = process.platform === 'win32' && process.argv.includes('--open');

function openPage() {
  spawn('explorer.exe', [address], { windowsHide: true, stdio: 'ignore' })
    .on('error', () => console.log(`Otwórz ${address} w przeglądarce.`));
}

server.on('error', async error => {
  if (launchBrowser && error.code === 'EADDRINUSE') {
    // Kolejne uruchomienie start.bat korzysta z już działającej aplikacji.
    const maps = await fetch(address + 'api/maps', { signal: AbortSignal.timeout(2000), redirect: 'error' })
      .then(response => response.json()).catch(() => null);
    if (Array.isArray(maps) && maps.some(map => map.name === 'de_mirage')) {
      openPage();
      return;
    }
  }
  console.error(error.message);
  process.exitCode = 1;
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`CS2 Lineups server running at ${address}`);
  console.log(`Database: ${DB_PATH}`);
  if (launchBrowser) openPage();
});
