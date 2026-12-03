# Przewodnik po Plikach Projektu (File-by-File Reference)

Niniejszy przewodnik opisuje każdy plik i folder w repozytorium **CS2 Tactical Lineups**, wyjaśniając jego rolę, zawartość oraz zasady edycji.

---

## 🗂️ Drzewo Katalogów

```text
cs2lineups/
├── index.html                       # Główny szablon HTML aplikacji
├── style.css                        # Style wizualne inspirowane CS2 Panorama UI
├── server.py                        # Wielowątkowy lokalny serwer HTTP (Python)
├── start_server.bat                 # Skrypt startowy Windows (.bat)
├── README.md                        # Główna wizytówka repozytorium na GitHubie
├── .gitignore                       # Ignorowanie plików tymczasowych gita
│
├── docs/                            # Folder kompleksowej dokumentacji
│   ├── README.md                    # Spis treści dokumentacji
│   ├── OPIS_KODU_I_ARCHITEKTURY.md  # Architektura obiektowa i diagram UML
│   ├── PRZEWODNIK_PO_PLIKACH.md     # Niniejszy plik (katalog plików)
│   ├── INTERFEJS_I_WIDOKI.md        # Opis działania UI, radaru i modalów
│   ├── BAZA_DANYCH_I_BACKEND.md     # Poradnik podłączenia SQL i REST API
│   └── JAK_DODAWAC_NOWE_LINEUPY.md  # Instrukcja dodawania nowych rzutów
│
├── scripts/                         # Skrypty narzędziowe
│   └── build-bundle.js              # Narzędzie łączące moduły w jeden bundle.js
│
├── js/                              # Logika JavaScript aplikacji
│   ├── app.js                       # Główny kontroler widoków i zdarzeń (ES6)
│   ├── bundle.js                    # Samodzielny skrypt działający także na file:///
│   │
│   ├── models/                      # Klasy domenowe z diagramu UML
│   │   ├── enums.js                 # TrowType, Status, Role + etykiety PL
│   │   ├── Lineup.js                # Klasa pojedynczego smoke'a + stała czarnego tła
│   │   ├── Mapa.js                  # Klasa mapy + rejestr map (getRadars)
│   │   ├── User.js                  # Klasa konta gracza i ról
│   │   └── LineupManager.js         # Zarządzanie kolekcją i moderacja rzutów
│   │
│   ├── services/                    # Warstwa usług i integracji
│   │   ├── storageService.js        # Adapter danych (LocalStorage <-> REST API)
│   │   └── audioService.js          # Generator dźwięków CS2 (Web Audio API)
│   │
│   └── data/                        # Dane początkowe
│       └── seedLineups.js           # 4 zweryfikowane lineupy Ancient od użytkownika
│
├── mapy/                            # Grafiki map i zrzuty ekranu z gry
│   ├── ancient.png, dust2.png...    # Widoki map z góry (radary)
│   ├── ancient_logo.png...          # Logotypy map do menu głównego
│   └── jumpthrow-na-*.png           # Autentyczne zrzuty z gry dostarczone przez gracza
│
├── assets/images/                   # Zasoby graficzne interfejsu
│   ├── black_placeholder.png        # Czarne zdjęcie zastępcze przy braku screena
│   └── lineups/                     # Kopia zapasowa zrzutów lineupów
│
└── database/                        # Pliki relacyjnej bazy danych
    ├── schema.sql                   # Schemat SQL (tabele users, maps, lineups)
    └── README_DATABASE.md           # Instrukcja konfiguracji backendu i bazy
```

---

## 📄 Opis Poszczególnych Plików

### 1. Pliki Główne (Root)

#### `index.html`
- **Rola**: Główny punkt wejściowy aplikacji.
- **Zawartość**:
  - Pasek górny CS2 (`.cs2-topbar`): logo Counter-Strike 2, zakładki nawigacji, przełącznik dźwięków Web Audio API, karta gracza z rangą CS Rating oraz selektor testowania roli (`ADMIN`, `USER`, `GUEST`).
  - Sekcja 1: `#main-menu-view` – Menu wyboru map z wyszukiwarką oraz kontenerem siatki kart `#mapsGridContainer`.
  - Sekcja 2: `#radar-view` – Interaktywny obszar radaru mapy z góry (`#radarViewport`), kontener wektorów SVG (`#radarSvgOverlay`), piny oraz boczny pasek listy lineupów.
  - Sekcja 3: `#admin-view` – Panel moderacyjny z tabelą rzutów oczekujących na akceptację przez administratora (`Status.PENDING`).
  - Sekcja 4: `#architecture-view` – Zintegrowana ściągawka diagramu UML i podgląd schematu SQL.
  - Modale: `#lineupDetailModal` (3-krokowa inspekcja rzutu) oraz `#addLineupModal` (formularz dodawania nowego smoke'a).
  - Skrypt: ładuje `js/bundle.js` z parametrem wersji przeciw pamięci podręcznej.

#### `style.css`
- **Rola**: Kompletny arkusz stylów wizualnych.
- **Kluczowe elementy**:
  - Kolorystyka CS2: akcent złoty `--cs2-gold: #de9b35`, tła grafitowe `--cs2-bg-base: #0b0f14`, karty `--cs2-bg-card: rgba(20, 27, 36, 0.85)`.
  - Typografia: użycie fontów systemowych naśladujących CS2 (`Stratum2`, `Rajdhani`, `Segoe UI`).
  - Karty map: `.map-card-preview` o wysokości 250px z rozmyciem w tle `.map-card-bg-blur` oraz wyśrodkowanym logo `.map-logo-img`.
  - Trajektorie SVG: `.trajectory-path` o zoptymalizowanej grubości `0.35` i płynnych animacjach pulsowania.
  - Znaczniki: `.pin-thrower` (14px) oraz `.pin-smoke` (18px) z efektami hover.

#### `server.py`
- **Rola**: Lokalny serwer HTTP w Pythonie.
- **Cechy**:
  - Używa `socketserver.ThreadingTCPServer` – obsługuje zapytania wielowątkowo, dzięki czemu równoległe pobieranie obrazów map i skryptów nigdy się nie blokuje.
  - Dodaje rygorystyczne nagłówki blokujące pamięć podręczną (`Cache-Control: no-store, no-cache, must-revalidate, max-age=0`), co gwarantuje natychmiastowe widzenie zmian w kodzie po odświeżeniu strony.
  - Automatycznie otwiera przeglądarkę pod adresem `http://localhost:8000`.

#### `start_server.bat`
- **Rola**: Skrypt uruchomieniowy dla systemu Windows.
- Pozwala każdemu koledze z zespołu uruchomić serwer jednym dwuklikiem bez otwierania konsoli.

#### `scripts/build-bundle.js`
- **Rola**: Narzędzie budujące autonomiczny plik `js/bundle.js`.
- Czyta wszystkie moduły z folderów `js/models/`, `js/services/`, `js/data/` oraz `js/app.js`, usuwa instrukcje `import`/`export` i zapisuje spójny plik `.js`.

---

### 2. Moduły JavaScript (`js/`)

#### `js/models/enums.js`
- Zawiera obiekty wyliczeniowe `Object.freeze`:
  - `TrowType`: `STAND: 0`, `JUMPTHROW: 1`, `RUN_JUMPTHROW: 2` (zgodnie z pisownią w UML).
  - `Status`: `PENDING: 0`, `APPROVED: 1`, `REJECTED: 2`.
  - `Role`: `GUEST: 0`, `USER: 1`, `ADMIN: 2`.
  - Obiekty słownikowe z polskimi etykietami dla interfejsu użytkownika (`ThrowTypeLabels`, `StatusLabels`, `RoleLabels`).

#### `js/models/Lineup.js`
- Klasa pojedynczego rzutu smoke'a.
- Eksportuje stałą `BLACK_PLACEHOLDER = 'assets/images/black_placeholder.png'`.
- Konstruktor przyjmuje parametry zgodne z diagramem UML.
- Metody `save()`, `updateStatus()`, `delete()` współpracujące z `StorageService`.

#### `js/models/Mapa.js`
- Model mapy zawierający `id`, `name`, `displayName`, `radarImageUrl`, `logoImageUrl`, `activePool`, `description`.
- Metoda statyczna `Mapa.getRadars()` zwraca tablicę 7 map z przypisanymi prawidłowymi ścieżkami do `mapy/*_logo.png` oraz `mapy/*.png`.

#### `js/models/User.js`
- Model konta gracza z rolami i metodami autoryzacji.

#### `js/models/LineupManager.js`
- Zarządca kolekcji lineupów. Implementuje metody `getLineupsByMap(mapId)`, `searchLineups(query)` oraz `verifyLineup(lineupId, newStatus)`.

#### `js/data/seedLineups.js`
- Plik danych początkowych.
- **Zawiera wyłącznie 4 sprawdzone lineupy dla mapy Ancient**, przygotowane na bazie zrzutów ekranu dostarczonych przez użytkownika.
- Na pozostałych mapach nie ma fikcyjnych strzałek, dopóki zespół nie dostarczy do nich screenów.

#### `js/services/storageService.js`
- Centralny most danych (Data Access Layer).
- Posiada flagę `CONFIG.USE_REMOTE_API`.
  - `false`: odczyt z `seedLineups.js` oraz zapisywanie nowych rzutów w `localStorage`.
  - `true`: komunikacja przez `fetch()` z prawdziwym backendem REST API (`GET /lineups`, `POST /lineups`, `PUT /lineups/:id`, `DELETE /lineups/:id`).

#### `js/services/audioService.js`
- Generator efektów dźwiękowych CS2 oparty o Web Audio API.

#### `js/app.js`
- Główny kontroler aplikacji. Spina ze sobą logikę modeli, zdarzenia myszy, renderowanie siatki map, rysowanie wektorów na radarze i modal ze zrzutami z gry.

#### `js/bundle.js`
- Wersja skonsolidowana całego powyższego kodu JavaScript.
- Umożliwia uruchomienie projektu zarówno przez serwer HTTP, jak i bezpośrednio z dysku lokalnego (`file:///`).

---

### 3. Folder Map i Zrzutów (`mapy/`)

Zawiera grafiki wykorzystywane bezpośrednio przez grę:
1. **Widoki z góry (radary)**: `ancient.png`, `anubis.png`, `cashe.png`, `dust2.png`, `mirage.png`, `nukeuper.png`, `overpas.png`. Wyświetlają się po wejściu na daną mapę.
2. **Logotypy map**: `ancient_logo.png`, `anubis_logo.png`, `cache_logo.png`, `dust2_logo.png`, `mirage_logo.png`, `nuke_logo.png`, `overpass_logo.png`. Wyświetlają się na kafelkach w menu głównym.
3. **Zrzuty ekranu z gry (Ancient)**:
   - `jumphtrow-drzwi-na-mid-z-t.png`: rzut na Mid Doors z T-Spawna.
   - `jumpthrow-na-cave-z-t.png`: rzut na B Cave z Ruins.
   - `jumpthrow-na-elbow-z-ct.png`: rzut na B Elbow z CT Spawna.
   - `jumphtow-na-elbow2-z-ct.png`: głęboki rzut na Elbow 2 z CT Spawna.

---

### 4. Folder Bazy Danych (`database/`)

- **`schema.sql`**: Gotowy skrypt DDL dla PostgreSQL / MySQL tworzący strukturę tabel `users`, `maps`, `lineups` oraz wstępne dane seedowe.
- **`README_DATABASE.md`**: Instrukcja techniczna opisująca integrację bazy danych z aplikacją.
