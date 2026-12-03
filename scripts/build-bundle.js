// build-bundle.js
// Tworzy plik js/bundle.js łączący moduły ES6 w jeden skrypt,
// który działa zarówno przez serwer HTTP, jak i przy bezpośrednim dwukliku na index.html (file:///)
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

const files = [
  'js/models/enums.js',
  'js/models/Lineup.js',
  'js/models/Mapa.js',
  'js/models/User.js',
  'js/models/LineupManager.js',
  'js/data/seedLineups.js',
  'js/services/audioService.js',
  'js/services/coordService.js',
  'js/services/storageService.js',
  'js/app.js'
];

let bundleContent = `/**
 * CS2 TACTICAL LINEUPS - STANDALONE BUNDLE
 * Zawiera pełny kod aplikacji zgodny z UML.
 * Działa zarówno na serwerze (http://localhost:8000), jak i bezpośrednio z dysku (file:///).
 */
(function() {
  'use strict';
`;

files.forEach(relPath => {
  const fullPath = path.join(rootDir, relPath);
  let content = fs.readFileSync(fullPath, 'utf8');

  // Usuwamy importy z innych plików
  content = content.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');

  // Usuwamy 'export const', 'export function', 'export class', 'export default'
  content = content.replace(/^export\s+(const|let|var|class|function)\s+/gm, '$1 ');
  content = content.replace(/^export\s*\{[^}]*\};?\s*$/gm, '');
  content = content.replace(/^export\s+default\s+.*$/gm, '');

  bundleContent += `\n/* --- SOURCE: ${relPath} --- */\n` + content + '\n';
});

bundleContent += `
  // Eksport do obiektu globalnego window dla łatwego debugowania w konsoli F12
  window.CS2 = {
    TrowType,
    Status,
    Role,
    Lineup,
    Mapa,
    User,
    Lineup_Manager,
    StorageService,
    CoordService,
    sound,
    MAP_LOGOS,
    getMapLogo,
    app: window.cs2App
  };
})();
`;

const outputPath = path.join(rootDir, 'js', 'bundle.js');
fs.writeFileSync(outputPath, bundleContent, 'utf8');
console.log(`Pomyślnie wygenerowano ${outputPath} (${(bundleContent.length / 1024).toFixed(1)} KB)`);
