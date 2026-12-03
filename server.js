/**
 * CS2 TACTICAL LINEUPS - SERWER LOKALNY NODE.JS (strona + baza danych jednym poleceniem)
 *
 *  - Serwuje stronę pod http://localhost:8000 (bez cache).
 *  - Automatycznie uruchamia backend REST API z bazą SQLite (backend/server.js, port 3000).
 *  - Przekazuje zapytania /api/* z portu 8000 do backendu (jeden adres, brak problemów z CORS).
 *
 * Nie wymaga instalacji pakietów npm (wymaga Node.js 22+ dla wbudowanego node:sqlite).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');

const PORT = 8000;
const BACKEND_PORT = Number(process.env.BACKEND_PORT) || 3000;
const ROOT = path.resolve(__dirname);

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=UTF-8',
  '.md': 'text/markdown; charset=UTF-8'
};

const server = http.createServer((req, res) => {
  // Wyłącz buforowanie w przeglądarce
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  // Proxy API -> backend (baza danych)
  if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) {
    const proxyReq = http.request({
      host: '127.0.0.1',
      port: BACKEND_PORT,
      path: req.url,
      method: req.method,
      headers: req.headers
    }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });
    proxyReq.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({ error: 'Backend (baza danych) nie odpowiada.' }));
    });
    req.pipe(proxyReq);
    return;
  }

  let cleanUrl = req.url.split('?')[0].split('#')[0];
  if (cleanUrl === '/' || cleanUrl === '') cleanUrl = '/index.html';

  // Ochrona przed path traversal + blokada plików bazy/konfiguracji
  let decoded;
  try { decoded = decodeURIComponent(cleanUrl); } catch (e) { decoded = ''; }
  const filePath = path.join(ROOT, path.normalize(decoded));
  const relative = path.relative(ROOT, filePath);
  const blocked = /(^|[\\/])(backend|node_modules|\.git|scripts|database|__pycache__)([\\/]|$)|\.(db|env|sqlite)$/i.test(relative);
  if (!decoded || relative.startsWith('..') || path.isAbsolute(relative) || blocked) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('404 Nie znaleziono pliku: ' + cleanUrl);
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('404 Nie znaleziono pliku: ' + cleanUrl);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': stats.size });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

// Uruchomienie backendu (baza SQLite) jako proces potomny
function startBackend() {
  const backendFile = path.join(ROOT, 'backend', 'server.js');
  if (!fs.existsSync(backendFile)) {
    console.warn('[Backend] Brak pliku backend/server.js - strona działa w trybie lokalnym (localStorage).');
    return;
  }
  const child = spawn(process.execPath, [backendFile], {
    cwd: path.join(ROOT, 'backend'),
    env: { ...process.env, PORT: String(BACKEND_PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', d => String(d).split('\n').filter(l => l.trim() && !l.includes('ExperimentalWarning') && !l.includes('trace-warnings')).forEach(l => console.log('[Backend] ' + l)));
  child.stderr.on('data', d => {
    const text = String(d);
    if (text.includes('EADDRINUSE')) {
      console.log(`[Backend] Port ${BACKEND_PORT} jest już zajęty - zakładam, że backend już działa.`);
    } else if (!text.includes('ExperimentalWarning') && !text.includes('trace-warnings')) {
      console.error('[Backend] ' + text.trim());
    }
  });
  child.on('exit', code => { if (code) console.warn(`[Backend] Proces zakończony (kod ${code}).`); });
  const stop = () => { try { child.kill(); } catch (e) {} };
  process.on('exit', stop);
  process.on('SIGINT', () => { stop(); process.exit(0); });
  process.on('SIGTERM', () => { stop(); process.exit(0); });
}

server.listen(PORT, () => {
  startBackend();
  console.log('='.repeat(60));
  console.log('  CS2 TACTICAL LINEUPS - SERWER LOKALNY NODE.JS');
  console.log('='.repeat(60));
  console.log(`Adres strony: http://localhost:${PORT}`);
  console.log('Pliki (.js, .css, obrazy .png) serwowane bez buforowania cache.');
  console.log(`API bazy danych: http://localhost:${PORT}/api  (proxy -> backend :${BACKEND_PORT})`);
  console.log('='.repeat(60));

  // Otwórz przeglądarkę
  const startCmd = process.platform === 'win32' ? `start http://localhost:${PORT}` : `open http://localhost:${PORT}`;
  exec(startCmd, () => {});
});
