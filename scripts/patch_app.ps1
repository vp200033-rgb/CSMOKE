$path = "C:\Users\4A\Documents\cs2lineups\js\app.js"
$content = Get-Content $path -Raw -Encoding UTF8

# Fix 1: Update picking text messages (1/2 steps instead of old)
$content = $content -replace "text\.textContent = 'KLIKNIJ NA RADARZE: Krok 1/2 - Wskaż miejsce rzutu gracza \(START\)';", "text.textContent = 'KROK 1/2: Kliknij gdzie gracz STOI przy rzucie (pozycja startowa)';"

# Fix 2: Add pickingState reset in pick button handler after step = 1
$content = $content -replace "(this\.pickingState\.step = 1;)", "`$1`n        this.pickingState.startX = null;`n        this.pickingState.startY = null;`n        this.pickingState.endX = null;`n        this.pickingState.endY = null;"

Write-Host "Fix 1+2 done"

# Fix 3: Update the radar click handler messages and step logic
$content = $content -replace "text\.textContent = `"POZYCJA STARTOWA: \(\$\{roundedX\}%, \$\{roundedY\}%\) -> Krok 2/2: Kliknij gdzie ląduje smoke \(END\)`";", "text.textContent = `"✅ START: (`${roundedX}%, `${roundedY}%) | KROK 2/2: Kliknij gdzie LĄDUJE smoke (cel)`";"

Write-Host "Fix 3 done"

# Fix 4: After end coord picked, update coordsStatusDisplay and enable submit button
$oldCoords = "          // Uzupełnij pola formularza
          document.getElementById('newLineupStartX').value = this.pickingState.startX;
          document.getElementById('newLineupStartY').value = this.pickingState.startY;
          document.getElementById('newLineupEndX').value = roundedX;
          document.getElementById('newLineupEndY').value = roundedY;

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');"
$newCoords = "          // Zapisz wybrane punkty w stanie (bez pól formularza)
          this.pickingState.endX = roundedX;
          this.pickingState.endY = roundedY;

          // Zaktualizuj podgląd statusu współrzędnych w formularzu
          const statusText = document.getElementById('coordsStatusText');
          if (statusText) {
            statusText.innerHTML = `<span style='color:#2ecc71;font-weight:bold;'>✅ Pozycje wybrane na mapie:</span><br>START: (` + this.pickingState.startX + `%, ` + this.pickingState.startY + `%) | LĄDOWANIE: (` + roundedX + `%, ` + roundedY + `%)`;
          }

          // Odblokuj przycisk zapisu
          const submitBtn = document.getElementById('submitAddLineupBtn');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            submitBtn.style.cursor = 'pointer';
          }

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');"

if ($content.Contains($oldCoords)) {
  $content = $content.Replace($oldCoords, $newCoords)
  Write-Host "Fix 4 done"
} else {
  Write-Host "Fix 4 NOT FOUND - searching for partial match..."
  # Try to find what's there
  $lines = $content -split "`n"
  $found = $lines | Select-String "Uzupełnij pola formularza"
  Write-Host "Found: $found"
}

# Fix 5: Remove Active Duty / Rezerwa badge from map card rendering
$oldBadge = "`          <span class=`"map-card-badge `${mapItem.activePool ? 'badge-active-duty' : 'badge-reserves'}`">`r`n            `${mapItem.activePool ? 'ACTIVE DUTY' : 'REZERWA'}`r`n          </span>"
$content = $content -replace "(?s)<span class=""map-card-badge \`\$\{mapItem\.activePool \? 'badge-active-duty' : 'badge-reserves'\}`"">.*?</span>", ""

Write-Host "Fix 5 done"

# Fix 6: Update setScreenTab to only 2 steps (crosshair + landing), remove standing
$content = $content -replace "const stepOrder = \['standing', 'crosshair', 'landing'\];", "const stepOrder = ['crosshair', 'landing'];"
Write-Host "Fix 6 done"

# Fix 7: Update stepBadge texts - remove standing case, update crosshair to 1/2 and landing to 2/2
$content = $content -replace "if \(tabType === 'standing'\) \{[^}]+\} else if \(tabType === 'crosshair'\)", "if (tabType === 'crosshair')"
$content = $content -replace "'KROK 2/3: PUNKT RZUTU \(GDZIE WYCELOWAĆ\)'", "'KROK 1/2: CELOWNIK I PUNKT RZUTU'"
$content = $content -replace "'KROK 3/3: EFEKT SMOKE\\\\\\\\`'A \(JAK I GDZIE LĄDUJE\)'", "'KROK 2/2: LĄDOWANIE SMOKE`'A'"
$content = $content -replace "'2\. CELOWNIK I PUNKT RZUTU'", "'1. CELOWNIK I PUNKT RZUTU'"
$content = $content -replace "'3\. MIEJSCE LĄDOWANIA SMOKE\\\\`'A'", "'2. LĄDOWANIE SMOKE`'A'"

Write-Host "Fix 7 done"

# Fix 8: openLineupModal - change setScreenTab('standing') to setScreenTab('crosshair')
$content = $content -replace "this\.setScreenTab\('standing'\); // Zgodnie z wymaganiem", "this.setScreenTab('crosshair'); // Domyślna zakładka"

Write-Host "Fix 8 done"

# Fix 9: updateModalScreenImage - remove 'standing' case, only crosshair and landing
$oldScreenImg = "    let currentUrl = '';
    let stepTitle = '';
    if (this.currentScreenTab === 'standing') {
      currentUrl = this.activeLineup.standingImageUrl;
      stepTitle = '1. POZYCJA STANIA GRACZA (GDZIE SIĘ ZNAJDUJE)';
    } else if (this.currentScreenTab === 'landing') {
      currentUrl = this.activeLineup.landingImageUrl;
      stepTitle = '3. EFEKT SMOKE\'A (JAK I GDZIE LĄDUJE)';
    } else {
      currentUrl = this.activeLineup.crosshairImageUrl;
      stepTitle = '2. WIDOK CELOWNIKA (GDZIE GO RZUCIĆ)';
    }"
$newScreenImg = "    let currentUrl = '';
    let stepTitle = '';
    if (this.currentScreenTab === 'landing') {
      currentUrl = this.activeLineup.landingImageUrl;
      stepTitle = '2. GDZIE SPADA SMOKE (LĄDOWANIE)';
    } else {
      currentUrl = this.activeLineup.crosshairImageUrl;
      stepTitle = '1. JAK WYCELOWAĆ (CELOWNIK / AIM)';
    }"

if ($content.Contains($oldScreenImg)) {
  $content = $content.Replace($oldScreenImg, $newScreenImg)
  Write-Host "Fix 9 done"
} else {
  Write-Host "Fix 9 NOT FOUND"
}

# Fix 10: handleScreenshotUpload - remove 'standing' case
$oldUpload = "      if (this.currentScreenTab === 'standing') {
        this.activeLineup.standingImageUrl = dataUrl;
      } else if (this.currentScreenTab === 'landing') {
        this.activeLineup.landingImageUrl = dataUrl;
      } else {
        this.activeLineup.crosshairImageUrl = dataUrl;
      }"
$newUpload = "      if (this.currentScreenTab === 'landing') {
        this.activeLineup.landingImageUrl = dataUrl;
      } else {
        this.activeLineup.crosshairImageUrl = dataUrl;
      }"

if ($content.Contains($oldUpload)) {
  $content = $content.Replace($oldUpload, $newUpload)
  Write-Host "Fix 10 done"
} else {
  Write-Host "Fix 10 NOT FOUND"
}

Set-Content $path -Value $content -Encoding UTF8 -NoNewline
Write-Host "All patches written to app.js"
