const fs = require('fs');

const path = String.raw`C:\Users\4A\Documents\cs2lineups\js\app.js`;
let content = fs.readFileSync(path, 'utf8');

const original_len = content.length;
let fixes = [];

// Fix 1: picking state reset - add after step = 1
const old1 = `        this.pickingState.active = true;\n        this.pickingState.step = 1;\n\n        const banner`;
const new1 = `        this.pickingState.active = true;\n        this.pickingState.step = 1;\n        this.pickingState.startX = null;\n        this.pickingState.startY = null;\n        this.pickingState.endX = null;\n        this.pickingState.endY = null;\n\n        const banner`;
if (content.includes(old1)) { content = content.replace(old1, new1); fixes.push('1: picking reset'); }
else fixes.push('1: NOT FOUND');

// Fix 2: picking text msg step 1
content = content.replace(
  "text.textContent = 'KLIKNIJ NA RADARZE: Krok 1/2 - Wskaż miejsce rzutu gracza (START)';",
  "text.textContent = 'KROK 1/2: Kliknij gdzie gracz STOI przy rzucie (pozycja startowa)';"
);
fixes.push('2: msg1');

// Fix 3: picking text msg step 2
content = content.replace(
  "text.textContent = `POZYCJA STARTOWA: (${roundedX}%, ${roundedY}%) -> Krok 2/2: Kliknij gdzie ląduje smoke (END)`;",
  "text.textContent = `✅ START: (${roundedX}%, ${roundedY}%) | KROK 2/2: Kliknij gdzie LĄDUJE smoke (cel)`;"
);
fixes.push('3: msg2');

// Fix 4: After coord pick, replace manual field fill with status update + enable submit button
const old4 = `          // Uzupełnij pola formularza
          document.getElementById('newLineupStartX').value = this.pickingState.startX;
          document.getElementById('newLineupStartY').value = this.pickingState.startY;
          document.getElementById('newLineupEndX').value = roundedX;
          document.getElementById('newLineupEndY').value = roundedY;

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');`;
const new4 = `          // Zapisz wybrane punkty
          this.pickingState.endX = roundedX;
          this.pickingState.endY = roundedY;

          // Zaktualizuj podgląd statusu współrzędnych w formularzu
          const statusText = document.getElementById('coordsStatusText');
          if (statusText) {
            statusText.innerHTML = \`<span style='color:#2ecc71;font-weight:bold;'>✅ Pozycje wybrane na mapie:</span><br>START (gdzie stoisz): \${this.pickingState.startX}%, \${this.pickingState.startY}% &nbsp;|&nbsp; CEL (gdzie spada): \${roundedX}%, \${roundedY}%\`;
          }

          // Odblokuj przycisk zapisu
          const submitBtn = document.getElementById('submitAddLineupBtn');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            submitBtn.style.cursor = 'pointer';
          }

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');`;
if (content.includes(old4)) { content = content.replace(old4, new4); fixes.push('4: coord status'); }
else fixes.push('4: NOT FOUND');

// Fix 5: Remove Active Duty / Rezerwa badge 
const old5a = `          <span class="map-card-badge \${mapItem.activePool ? 'badge-active-duty' : 'badge-reserves'}">\n            \${mapItem.activePool ? 'ACTIVE DUTY' : 'REZERWA'}\n          </span>`;
if (content.includes(old5a)) { content = content.replace(old5a, ''); fixes.push('5a: badge removed'); }
else {
  // try without leading spaces
  content = content.replace(/\s*<span class="map-card-badge \$\{mapItem\.activePool \? 'badge-active-duty' : 'badge-reserves'\}">\s*\$\{mapItem\.activePool \? 'ACTIVE DUTY' : 'REZERWA'\}\s*<\/span>/g, '');
  fixes.push('5b: badge regex');
}

// Fix 6: Update stepOrder to 2 steps in setupEventListeners
content = content.replace(
  "    const stepOrder = ['standing', 'crosshair', 'landing'];",
  "    const stepOrder = ['crosshair', 'landing'];"
);
fixes.push('6: stepOrder 3->2');

// Fix 7: Update stepOrder in setScreenTab (second occurrence)
content = content.replace(
  "    const stepOrder = ['standing', 'crosshair', 'landing'];\n    const idx = stepOrder",
  "    const stepOrder = ['crosshair', 'landing'];\n    const idx = stepOrder"
);
fixes.push('7: stepOrder setScreenTab');

// Fix 8: setScreenTab - remove standing case, update labels for 2 steps
const old8 = `    if (tabType === 'standing') {
      if (stepBadge) stepBadge.textContent = 'KROK 1/3: POZYCJA GRACZA (GDZIE STANĄĆ)';
      if (stepLabel) stepLabel.textContent = '1. POZYCJA STANIA GRACZA';
    } else if (tabType === 'crosshair') {
      if (stepBadge) stepBadge.textContent = 'KROK 2/3: PUNKT RZUTU (GDZIE WYCELOWAĆ)';
      if (stepLabel) stepLabel.textContent = '2. CELOWNIK I PUNKT RZUTU';
    } else if (tabType === 'landing') {
      if (stepBadge) stepBadge.textContent = 'KROK 3/3: EFEKT SMOKE\\'A (JAK I GDZIE LĄDUJE)';
      if (stepLabel) stepLabel.textContent = '3. MIEJSCE LĄDOWANIA SMOKE\\'A';
    }`;
const new8 = `    if (tabType === 'crosshair') {
      if (stepBadge) stepBadge.textContent = 'KROK 1/2: JAK WYCELOWAĆ (CELOWNIK / AIM)';
      if (stepLabel) stepLabel.textContent = '1. JAK WYCELOWAĆ';
    } else if (tabType === 'landing') {
      if (stepBadge) stepBadge.textContent = 'KROK 2/2: GDZIE SPADA SMOKE (LĄDOWANIE)';
      if (stepLabel) stepLabel.textContent = '2. GDZIE SPADA SMOKE';
    }`;
if (content.includes(old8)) { content = content.replace(old8, new8); fixes.push('8: tab labels'); }
else fixes.push('8: NOT FOUND');

// Fix 9: openLineupModal - change setScreenTab('standing') to 'crosshair'
content = content.replace(
  "this.setScreenTab('standing'); // Zgodnie z wymaganiem: najpierw gdzie się znajduje (pozycja)",
  "this.setScreenTab('crosshair'); // Domyślna zakładka: jak wycelować"
);
fixes.push('9: openModal tab');

// Fix 10: updateModalScreenImage - remove standing case
const old10 = `    let currentUrl = '';
    let stepTitle = '';
    if (this.currentScreenTab === 'standing') {
      currentUrl = this.activeLineup.standingImageUrl;
      stepTitle = '1. POZYCJA STANIA GRACZA (GDZIE SIĘ ZNAJDUJE)';
    } else if (this.currentScreenTab === 'landing') {
      currentUrl = this.activeLineup.landingImageUrl;
      stepTitle = '3. EFEKT SMOKE\\'A (JAK I GDZIE LĄDUJE)';
    } else {
      currentUrl = this.activeLineup.crosshairImageUrl;
      stepTitle = '2. WIDOK CELOWNIKA (GDZIE GO RZUCIĆ)';
    }`;
const new10 = `    let currentUrl = '';
    let stepTitle = '';
    if (this.currentScreenTab === 'landing') {
      currentUrl = this.activeLineup.landingImageUrl;
      stepTitle = '2. GDZIE SPADA SMOKE (LĄDOWANIE)';
    } else {
      currentUrl = this.activeLineup.crosshairImageUrl;
      stepTitle = '1. JAK WYCELOWAĆ (CELOWNIK / AIM)';
    }`;
if (content.includes(old10)) { content = content.replace(old10, new10); fixes.push('10: updateScreen'); }
else fixes.push('10: NOT FOUND');

// Fix 11: handleScreenshotUpload - remove standing case
const old11 = `      if (this.currentScreenTab === 'standing') {
        this.activeLineup.standingImageUrl = dataUrl;
      } else if (this.currentScreenTab === 'landing') {
        this.activeLineup.landingImageUrl = dataUrl;
      } else {
        this.activeLineup.crosshairImageUrl = dataUrl;
      }`;
const new11 = `      if (this.currentScreenTab === 'landing') {
        this.activeLineup.landingImageUrl = dataUrl;
      } else {
        this.activeLineup.crosshairImageUrl = dataUrl;
      }`;
if (content.includes(old11)) { content = content.replace(old11, new11); fixes.push('11: upload'); }
else fixes.push('11: NOT FOUND');

// Fix 12: handleAddNewLineup - read coords from pickingState instead of manual inputs
const old12 = `    const startX = parseFloat(document.getElementById('newLineupStartX').value) || 25.0;
    const startY = parseFloat(document.getElementById('newLineupStartY').value) || 75.0;
    const endX = parseFloat(document.getElementById('newLineupEndX').value) || 50.0;
    const endY = parseFloat(document.getElementById('newLineupEndY').value) || 50.0;`;
const new12 = `    const startX = this.pickingState.startX != null ? this.pickingState.startX : 25.0;
    const startY = this.pickingState.startY != null ? this.pickingState.startY : 75.0;
    const endX = this.pickingState.endX != null ? this.pickingState.endX : 50.0;
    const endY = this.pickingState.endY != null ? this.pickingState.endY : 50.0;`;
if (content.includes(old12)) { content = content.replace(old12, new12); fixes.push('12: coord read'); }
else fixes.push('12: NOT FOUND');

// Fix 13: handleAddNewLineup - remove standing image read
const old13 = `    const standingImg = await readFile(document.getElementById('newLineupStandingFile'));
    const crosshairImg = await readFile(document.getElementById('newLineupCrosshairFile'));`;
const new13 = `    const crosshairImg = await readFile(document.getElementById('newLineupCrosshairFile'));`;
if (content.includes(old13)) { content = content.replace(old13, new13); fixes.push('13: standingImg'); }
else fixes.push('13: NOT FOUND');

// Fix 14: handleAddNewLineup - remove standingImageUrl from new Lineup
const old14 = `      crosshairImageUrl: crosshairImg,\n      standingImageUrl: standingImg,\n      landingImageUrl: landingImg,`;
const new14 = `      crosshairImageUrl: crosshairImg,\n      landingImageUrl: landingImg,`;
if (content.includes(old14)) { content = content.replace(old14, new14); fixes.push('14: Lineup standing'); }
else fixes.push('14: NOT FOUND');

// Fix 15: Reset pickingState after lineup saved
const old15 = `    this.lineupManager.addLineup(newLineup);
    sound.playSelect();
    this.closeAddLineupModal();`;
const new15 = `    this.lineupManager.addLineup(newLineup);
    sound.playSelect();
    // Reset stanu wskazywania dla następnego lineupu
    this.pickingState.startX = null;
    this.pickingState.startY = null;
    this.pickingState.endX = null;
    this.pickingState.endY = null;
    // Reset submit button
    const sb = document.getElementById('submitAddLineupBtn');
    if (sb) { sb.disabled = true; sb.style.opacity = '0.5'; sb.style.cursor = 'not-allowed'; }
    const st = document.getElementById('coordsStatusText');
    if (st) st.textContent = 'Kliknij przycisk poniżej, aby otworzyć mapę i wskazać punkt rzutu oraz lądowania smoke\\'a.';
    this.closeAddLineupModal();`;
if (content.includes(old15)) { content = content.replace(old15, new15); fixes.push('15: reset after save'); }
else fixes.push('15: NOT FOUND');

console.log('Fixes applied:', fixes.join(', '));
console.log(`Original: ${original_len}, New: ${content.length}`);

fs.writeFileSync(path, content, 'utf8');
console.log('app.js patched successfully!');
