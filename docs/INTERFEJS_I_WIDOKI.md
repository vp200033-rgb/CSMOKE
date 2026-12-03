# Przewodnik po Interfejsie, Radarze i Zrzutach Ekranu

Niniejszy dokument opisuje jak funkcjonują poszczególne widoki aplikacji **CS2 Tactical Lineups**, jak zorganizowany jest interfejs użytkownika (UI) oraz w jaki sposób renderowane są trajektorie i zrzuty ekranu z gry.

---

## 1. Widok 1: Menu Główne CS2 (Wybór Mapy)

Widok główny (`#main-menu-view`) został zaprojektowany tak, aby oddawać klimat oficjalnego menu gry **Counter-Strike 2**.

```
+-----------------------------------------------------------------------------------+
|  [CS2 TOPBAR]                                                                     |
|  [CS] COUNTER-STRIKE 2   |  GRAJ  |  MODERACJA  |  ARCHITEKTURA  | [🔊] [Player 1]|
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  WYBIERZ MAPĘ DO ANALIZY LINEUPÓW              [🔍 Szukaj smoke'a...]             |
|                                                                                   |
|  +-------------------+  +-------------------+  +-------------------+              |
|  | [ANCIENT LOGO]    |  | [MIRAGE LOGO]     |  | [DUST II LOGO]    |              |
|  |                   |  |                   |  |                   |  ...         |
|  | DE_ANCIENT        |  | DE_MIRAGE         |  | DE_DUST2          |              |
|  | 4 Smoke'i         |  | 0 Smoke'ów        |  | 0 Smoke'ów        |              |
|  | [INTERAKTYWNA >]  |  | [INTERAKTYWNA >]  |  | [INTERAKTYWNA >]  |              |
|  +-------------------+  +-------------------+  +-------------------+              |
|                                                                                   |
|  [⚡ CS2 SUB-TICK & JUMPTHROW MECHANICS]    bind "c" "+jump; -attack; -attack2"   |
+-----------------------------------------------------------------------------------+
```

### Logotypy Map na Kartach (`mapy/*_logo.png`)
- Na kartach w menu głównym wyświetlane są oficjalne logotypy map (`ancient_logo.png`, `mirage_logo.png`, `dust2_logo.png`, `anubis_logo.png`, `nuke_logo.png`, `overpass_logo.png`, `cache_logo.png`).
- Karta posiada dwa elementy wizualne:
  1. `.map-card-bg-blur`: powiększona i rozmyta grafika logo w tle (`filter: blur(16px)`), tworząca efekt podświetlenia.
  2. `.map-logo-img`: wyśrodkowana grafika z cieniem `drop-shadow`.
- Po najechaniu kursorem (`hover`):
  - Karta delikatnie unosi się w górę (`translateY(-4px)`).
  - Ramka rozświetla się złotym kolorem CS2 (`#de9b35`).
  - Odtwarzany jest krótki dźwięk najechania z syntezatora Web Audio API.

---

## 2. Widok 2: Interaktywny Radar Mapy z Góry (Overhead View)

Po kliknięciu w dowolną mapę użytkownik przechodzi do widoku taktycznego radaru (`#radar-view`).

```
+-----------------------------------------------------------------------------------+
|  [◀ MENU GŁÓWNE]   DE_ANCIENT // ANCIENT                                          |
|  [Filtry Strony: WSZYSTKIE | T | CT]   [Filtry Strefy: CAŁA | MID | A | B]        |
+---------------------------------------------------------+-------------------------+
|                                                         | LINEUPY SMOKE (4)       |
|    [WIDOK MAPY Z GÓRY - mapy/ancient.png]               |                         |
|                                                         | 1. Smoke Drzwi Mid      |
|         (T-Start)                                       |    (T | MID | Jumpthrow)|
|            ●                                            |                         |
|             \                                           | 2. Smoke na Cave        |
|              \  trajektoria SVG                         |    (T | B | Jumpthrow)  |
|               \                                         |                         |
|                ▼                                        | 3. Smoke B Elbow        |
|               (Mid Doors)                               |    (CT | B | Jumpthrow) |
|                                                         |                         |
|    [+] [-] [↺ Reset]                                    | 4. Smoke Deep Elbow     |
|                                                         |    (CT | B | Jumpthrow) |
|                                                         |                         |
|                                                         | [+ DODAJ NOWY LINEUP]   |
+---------------------------------------------------------+-------------------------+
```

### Jak działa układ współrzędnych i rysowanie trajektorii?
1. **Współrzędne procentowe (0% - 100%)**:
   - Każdy punkt na radarze jest określony parą współrzędnych `(X, Y)` w procentach szerokości i wysokości obrazu radaru.
   - `startX, startY`: pozycja gracza rzucającego.
   - `endX, endY`: miejsce wybuchu granatu.
   - Dzięki temu piny i linie zachowują perfekcyjną pozycję niezależnie od rozmiaru okna przeglądarki czy przybliżenia.

2. **Wektorowe strzałki trajektorii (SVG)**:
   - Nałożony na obraz element `<svg viewBox="0 0 100 100" preserveAspectRatio="none">`.
   - Każdy lineup generuje ścieżkę `<path>` wyliczaną jako łukowa krzywa Beziera:
     ```javascript
     const midX = (lineup.startX + lineup.endX) / 2;
     const midY = (lineup.startY + lineup.endY) / 2;
     const dx = lineup.endX - lineup.startX;
     const dy = lineup.endY - lineup.startY;
     // Punkt kontrolny wygięcia łuku
     const ctrlX = midX - dy * 0.15;
     const ctrlY = midY + dx * 0.15;
     ```
   - Strzałki są smukłe (`stroke-width: 0.35`) i posiadają groty:
     - `#arrowT`: pomarańczowy grot dla strony Terrorystów.
     - `#arrowCT`: błękitny grot dla strony Antyterrorystów.
   - Tylko mapy z autentycznymi rzutami (obecnie **Ancient**) wyświetlają strzałki.

3. **Piny interaktywne**:
   - `.pin-thrower`: pin startowy z ikoną gracza (14px).
   - `.pin-smoke`: pin lądowania z ikoną chmury dymu (18px).
   - Kliknięcie w dowolny pin lub pozycję na bocznej liście natychmiast otwiera modal ze szczegółami rzutu.

---

## 3. Widok 3: Trzyetapowy Modal Zrzutów z Gry (Lineup Inspector)

Po kliknięciu w dany smoke otwiera się modal `#lineupDetailModal`. Zgodnie z wytycznymi przedstawia on trzy kluczowe perspektywy rzutu:

```
+-----------------------------------------------------------------------------------+
|  💨 ANCIENT: SMOKE DRZWI NA MID Z T-SPAWN (T-START)                       [X]     |
+-----------------------------------------------------------------------------------+
|  [ 👤 GDZIE STANĄĆ ]     [ 🎯 GDZIE CELOWAĆ ]     [ 💥 JAK LĄDUJE ]               |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  |                                                                             |  |
|  |                  [ ZRZUT EKRANU Z GRY COUNTER-STRIKE 2 ]                    |  |
|  |            (Gracz trzymający smoke i celujący w wyznaczone miejsce)         |  |
|  |                                                                             |  |
|  +-----------------------------------------------------------------------------+  |
|                                                                                   |
|  TYP RZUTU: [JUMPTHROW]    STRONA: [TERRORYŚCI (T)]    STREFA: [MID]              |
|                                                                                   |
|  OPIS I KROKI WYKONANIA:                                                          |
|  1. Ustaw się na schodach w strefie T-Start (spawn Terrorystów).                  |
|  2. Wyjmij Smoke i wyceluj dokładnie w środek drewnianych drzwi w kamiennej bramie.|
|  3. Wykonaj Jumpthrow (rzut ze skokiem).                                          |
|                                                                                   |
|  POLECANY BIND CS2:  bind "c" "+jump; -attack; -attack2"   [KOPIUJ DO SCHOWKA]    |
+-----------------------------------------------------------------------------------+
```

### 3 Zakładki Perspektyw:
1. **Gdzie stanąć (Standing Spot)**:
   - Zrzut ekranu pokazujący pozycję nóg gracza, narożnik ściany, skrzynkę lub krawędź schodów, w której należy się zablokować.
2. **Gdzie celować (Crosshair / Aim)**:
   - Widok z pierwszej osoby z celownikiem wycelowanym w charakterystyczny punkt na niebie, chmurze, antenie lub krawędzi budynku.
3. **Jak ląduje (Landing Spot)**:
   - Zrzut pokazujący rozpostartą chmurę dymu oraz obszar, który został zasłonięty przed wzrokiem przeciwnika.

---

## 4. Rygorystyczna Reguła Zdjęć i Czarne Zdjęcie Zastępcze

Projekt stosuje bezwzględną zasadę autentyczności:
> **Zasada**: Nigdy nie tworzymy sztucznych ani zmyślonych zrzutów ekranu. Jeżeli do danego etapu rzutu (np. lądowania) nie ma jeszcze zdjęcia z gry, aplikacja wyświetla jednolite czarne zdjęcie:
> `assets/images/black_placeholder.png`

Gdy wyświetlane jest czarne zdjęcie zastępcze:
1. Pojawia się widoczny taktyczny baner ostrzegawczy:
   > ⚠️ **BRAK AUTENTYCZNEGO ZRZUTU Z GRY**  
   > *Dla tego etapu lineupu nie dostarczono jeszcze zrzutu ekranu z CS2. Wyświetlane jest czarne zdjęcie zastępcze. Możesz wgrać brakujący screen poniżej.*
2. Pod zdjęciem dostępny jest moduł wgrywania pliku (Drag & Drop lub wybór pliku z dysku), który pozwala natychmiast uzupełnić brakujący zrzut.
