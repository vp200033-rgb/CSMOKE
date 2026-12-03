import re

path = r"C:\Users\4A\Documents\cs2lineups\js\app.js"
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

original_len = len(content)

# Fix 1: comment update
content = content.replace(
    "// 'crosshair' | 'standing' | 'landing'",
    "// 'crosshair' | 'landing'"
)

# Fix 2: picking state reset - add after step = 1
content = content.replace(
    "        this.pickingState.active = true;\n        this.pickingState.step = 1;\n\n        const banner",
    "        this.pickingState.active = true;\n        this.pickingState.step = 1;\n        this.pickingState.startX = null;\n        this.pickingState.startY = null;\n        this.pickingState.endX = null;\n        this.pickingState.endY = null;\n\n        const banner"
)

# Fix 3: picking text msg step 1
content = content.replace(
    "text.textContent = 'KLIKNIJ NA RADARZE: Krok 1/2 - Wskaż miejsce rzutu gracza (START)';",
    "text.textContent = 'KROK 1/2: Kliknij gdzie gracz STOI przy rzucie (pozycja startowa)';"
)

# Fix 4: picking text msg step 2
content = content.replace(
    "text.textContent = `POZYCJA STARTOWA: (${roundedX}%, ${roundedY}%) -> Krok 2/2: Kliknij gdzie ląduje smoke (END)`;",
    "text.textContent = `✅ START: (${roundedX}%, ${roundedY}%) | KROK 2/2: Kliknij gdzie LĄDUJE smoke (cel)`;"
)

# Fix 5: After coord pick, replace manual field fill with status update + enable submit button
old5 = """          // Uzupełnij pola formularza
          document.getElementById('newLineupStartX').value = this.pickingState.startX;
          document.getElementById('newLineupStartY').value = this.pickingState.startY;
          document.getElementById('newLineupEndX').value = roundedX;
          document.getElementById('newLineupEndY').value = roundedY;

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');"""
new5 = """          // Zapisz wybrane punkty (endX/endY już w pickingState)
          this.pickingState.endX = roundedX;
          this.pickingState.endY = roundedY;

          // Zaktualizuj podgląd statusu współrzędnych w formularzu
          const statusText = document.getElementById('coordsStatusText');
          if (statusText) {
            statusText.innerHTML = `<span style='color:#2ecc71;font-weight:bold;'>✅ Pozycje wybrane na mapie:</span><br>START (gdzie stoisz): ${this.pickingState.startX}%, ${this.pickingState.startY}% &nbsp;|&nbsp; CEL (gdzie spada): ${roundedX}%, ${roundedY}%`;
          }

          // Odblokuj przycisk zapisu
          const submitBtn = document.getElementById('submitAddLineupBtn');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            submitBtn.style.cursor = 'pointer';
          }

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');"""
if old5 in content:
    content = content.replace(old5, new5)
    print("Fix 5 done")
else:
    print("Fix 5 NOT FOUND")

# Fix 6: Remove Active Duty / Rezerwa badge from map card rendering
old6 = """          <span class="map-card-badge ${mapItem.activePool ? 'badge-active-duty' : 'badge-reserves'}">
            ${mapItem.activePool ? 'ACTIVE DUTY' : 'REZERWA'}
          </span>"""
if old6 in content:
    content = content.replace(old6, "")
    print("Fix 6 done")
else:
    # Try with varying whitespace
    content = re.sub(
        r'<span class="map-card-badge \$\{mapItem\.activePool \? \'badge-active-duty\' : \'badge-reserves\'\}">\s*\$\{mapItem\.activePool \? \'ACTIVE DUTY\' : \'REZERWA\'\}\s*</span>',
        '',
        content
    )
    print("Fix 6 done (regex)")

# Fix 7: Update stepOrder to 2 steps in setupEventListeners
content = content.replace(
    "    const stepOrder = ['standing', 'crosshair', 'landing'];",
    "    const stepOrder = ['crosshair', 'landing'];"
)

# Fix 8: Update stepOrder in setScreenTab
content = content.replace(
    "    const stepOrder = ['standing', 'crosshair', 'landing'];\n    const idx = stepOrder",
    "    const stepOrder = ['crosshair', 'landing'];\n    const idx = stepOrder"
)

# Fix 9: setScreenTab - remove standing case, update labels for 2 steps
old9 = """    if (tabType === 'standing') {
      if (stepBadge) stepBadge.textContent = 'KROK 1/3: POZYCJA GRACZA (GDZIE STANĄĆ)';
      if (stepLabel) stepLabel.textContent = '1. POZYCJA STANIA GRACZA';
    } else if (tabType === 'crosshair') {
      if (stepBadge) stepBadge.textContent = 'KROK 2/3: PUNKT RZUTU (GDZIE WYCELOWAĆ)';
      if (stepLabel) stepLabel.textContent = '2. CELOWNIK I PUNKT RZUTU';
    } else if (tabType === 'landing') {
      if (stepBadge) stepBadge.textContent = 'KROK 3/3: EFEKT SMOKE\\'A (JAK I GDZIE LĄDUJE)';
      if (stepLabel) stepLabel.textContent = '3. MIEJSCE LĄDOWANIA SMOKE\\'A';
    }"""
new9 = """    if (tabType === 'crosshair') {
      if (stepBadge) stepBadge.textContent = 'KROK 1/2: CELOWNIK I PUNKT RZUTU (JAK WYCELOWAĆ)';
      if (stepLabel) stepLabel.textContent = '1. JAK WYCELOWAĆ';
    } else if (tabType === 'landing') {
      if (stepBadge) stepBadge.textContent = 'KROK 2/2: GDZIE SPADA SMOKE (LĄDOWANIE)';
      if (stepLabel) stepLabel.textContent = '2. GDZIE SPADA SMOKE';
    }"""
if old9 in content:
    content = content.replace(old9, new9)
    print("Fix 9 done")
else:
    print("Fix 9 NOT FOUND")

# Fix 10: openLineupModal - change setScreenTab('standing') to 'crosshair'
content = content.replace(
    "this.setScreenTab('standing'); // Zgodnie z wymaganiem: najpierw gdzie się znajduje (pozycja)",
    "this.setScreenTab('crosshair'); // Domyślna zakładka: jak wycelować"
)

# Fix 11: updateModalScreenImage - remove standing case
old11 = """    let currentUrl = '';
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
    }"""
new11 = """    let currentUrl = '';
    let stepTitle = '';
    if (this.currentScreenTab === 'landing') {
      currentUrl = this.activeLineup.landingImageUrl;
      stepTitle = '2. GDZIE SPADA SMOKE (LĄDOWANIE)';
    } else {
      currentUrl = this.activeLineup.crosshairImageUrl;
      stepTitle = '1. JAK WYCELOWAĆ (CELOWNIK / AIM)';
    }"""
if old11 in content:
    content = content.replace(old11, new11)
    print("Fix 11 done")
else:
    print("Fix 11 NOT FOUND")

# Fix 12: handleScreenshotUpload - remove standing case
old12 = """      if (this.currentScreenTab === 'standing') {
        this.activeLineup.standingImageUrl = dataUrl;
      } else if (this.currentScreenTab === 'landing') {
        this.activeLineup.landingImageUrl = dataUrl;
      } else {
        this.activeLineup.crosshairImageUrl = dataUrl;
      }"""
new12 = """      if (this.currentScreenTab === 'landing') {
        this.activeLineup.landingImageUrl = dataUrl;
      } else {
        this.activeLineup.crosshairImageUrl = dataUrl;
      }"""
if old12 in content:
    content = content.replace(old12, new12)
    print("Fix 12 done")
else:
    print("Fix 12 NOT FOUND")

# Fix 13: handleAddNewLineup - read coords from pickingState instead of manual inputs
old13 = """    const startX = parseFloat(document.getElementById('newLineupStartX').value) || 25.0;
    const startY = parseFloat(document.getElementById('newLineupStartY').value) || 75.0;
    const endX = parseFloat(document.getElementById('newLineupEndX').value) || 50.0;
    const endY = parseFloat(document.getElementById('newLineupEndY').value) || 50.0;"""
new13 = """    const startX = this.pickingState.startX != null ? this.pickingState.startX : 25.0;
    const startY = this.pickingState.startY != null ? this.pickingState.startY : 75.0;
    const endX = this.pickingState.endX != null ? this.pickingState.endX : 50.0;
    const endY = this.pickingState.endY != null ? this.pickingState.endY : 50.0;"""
if old13 in content:
    content = content.replace(old13, new13)
    print("Fix 13 done")
else:
    print("Fix 13 NOT FOUND")

# Fix 14: handleAddNewLineup - remove standing image read
old14 = """    const standingImg = await readFile(document.getElementById('newLineupStandingFile'));
    const crosshairImg = await readFile(document.getElementById('newLineupCrosshairFile'));
    const landingImg = await readFile(document.getElementById('newLineupLandingFile'));"""
new14 = """    const crosshairImg = await readFile(document.getElementById('newLineupCrosshairFile'));
    const landingImg = await readFile(document.getElementById('newLineupLandingFile'));"""
if old14 in content:
    content = content.replace(old14, new14)
    print("Fix 14 done")
else:
    print("Fix 14 NOT FOUND")

# Fix 15: handleAddNewLineup - remove standingImageUrl from new Lineup
old15 = "      crosshairImageUrl: crosshairImg,\n      standingImageUrl: standingImg,\n      landingImageUrl: landingImg,"
new15 = "      crosshairImageUrl: crosshairImg,\n      landingImageUrl: landingImg,"
if old15 in content:
    content = content.replace(old15, new15)
    print("Fix 15 done")
else:
    print("Fix 15 NOT FOUND")

# Fix 16: Reset pickingState.startX to null after lineup saved
old16 = "    this.lineupManager.addLineup(newLineup);\n    sound.playSelect();\n    this.closeAddLineupModal();"
new16 = "    this.lineupManager.addLineup(newLineup);\n    sound.playSelect();\n    // Reset stanu wskazywania dla następnego lineupu\n    this.pickingState.startX = null;\n    this.pickingState.startY = null;\n    this.pickingState.endX = null;\n    this.pickingState.endY = null;\n    this.closeAddLineupModal();"
content = content.replace(old16, new16)

print(f"Original: {original_len}, New: {len(content)}")

with open(path, 'w', encoding='utf-8') as f:
    f.write(content)

print("app.js patched successfully!")
