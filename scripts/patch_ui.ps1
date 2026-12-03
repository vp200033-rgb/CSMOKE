$html = Get-Content 'C:\Users\4A\Documents\cs2lineups\index.html' -Raw -Encoding UTF8

# 1. Remove architecture nav tab button
$html = $html -replace '(?s)\s{0,10}<button class="nav-tab-btn" data-target-view="architecture-view" id="tabArchitecture">.*?</button>', ''

# 2. Remove entire architecture-view section (from comment to closing section)
$html = $html -replace '(?s)\r?\n\s*<!--\s*=+\s*\r?\n\s*WIDOK 4.*?</section>', ''

# 3. Remove Active Duty / Rezerwa badge from map card (in app.js and bundle.js, not html)
# In HTML: remove the badge span with activePool in the template literal area (not applicable in html, done in js)

# 4. Remove "1. Gdzie stanac" file input - change 3-col grid to 2-col grid in addLineupModal
# Remove the first file input (newLineupStandingFile)
$html = $html -replace '(?s)<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px;">.*?<div style="background: rgba\(255,255,255,0\.02\); padding: 8px; border-radius: 4px; border: 1px solid var\(--cs2-border\);">\s*<label style="font-size: 11px; color: var\(--cs2-gold\); display: block; margin-bottom: 4px;">1\. Gdzie stanac:<\/label>\s*<input type="file" id="newLineupStandingFile"[^>]+>\s*<\/div>\s*', '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">'

Set-Content 'C:\Users\4A\Documents\cs2lineups\index.html' -Value $html -Encoding UTF8 -NoNewline
Write-Host "HTML patch done"
