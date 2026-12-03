# Opis Kodu i Architektury Systemu CS2 Lineups

Dokument ten szczegółowo wyjaśnia architekturę obiektową, wzorce projektowe, realizację diagramu UML oraz wewnętrzną logikę działania aplikacji webowej **CS2 Tactical Lineups**.

---

## 1. Zgodność z Diagramem UML i Wzorzec Domenowy

Architektura aplikacji została oparta o klasyczny wzorzec warstwowy, ściśle implementujący dostarczony diagram klas UML. Każda klasa posiada jednoznaczną odpowiedzialność (Single Responsibility Principle) i znajduje się w katalogu `js/models/`.

```mermaid
classDiagram
    class TrowType {
        <<enumeration>>
        STAND : 0
        JUMPTHROW : 1
        RUN_JUMPTHROW : 2
    }

    class Status {
        <<enumeration>>
        PENDING : 0
        APPROVED : 1
        REJECTED : 2
    }

    class Role {
        <<enumeration>>
        GUEST : 0
        USER : 1
        ADMIN : 2
    }

    class Lineup {
        +int id
        +int mapId
        +int userId
        +string title
        +float startX
        +float startY
        +float endX
        +float endY
        +string videoURL
        +string crosshairImageUrl
        +string standingImageUrl
        +string landingImageUrl
        +TrowType throwType
        +string description
        +Status status
        +Date createdAt
        +string side
        +string site
        +save() Promise~boolean~
        +updateStatus(newStatus) Promise~boolean~
        +delete() Promise~boolean~
    }

    class Mapa {
        +int id
        +string name
        +string displayName
        +string radarImageUrl
        +string logoImageUrl
        +boolean activePool
        +string description
        +static getRadars() List~Mapa~
    }

    class User {
        +int id
        +string email
        +string passwordHash
        +Role role
        +Date createdAt
        +register(email, password) Promise~User~
        +login(email, password) Promise~User~
        +logout() void
    }

    class Lineup_Manager {
        -List~Lineup~ lineups
        +getLineupsByMap(mapId) List~Lineup~
        +searchLineups(query) List~Lineup~
        +verifyLineup(lineupId, newStatus) Promise~boolean~
    }

    Lineup_Manager "1" o-- "*" Lineup : zarządza
    Lineup "*" --> "1" Mapa : przypisany do
    Lineup "*" --> "1" User : utworzony przez
    Lineup ..> TrowType : określa typ rzutu
    Lineup ..> Status : posiada status weryfikacji
    User ..> Role : posiada uprawnienia
```

---

## 2. Szczegółowy Opis Klas Domenowych

### 2.1. Klasa `Lineup` (`js/models/Lineup.js`)
Reprezentuje pojedynczą taktykę rzutu granatu dymnego.
- **Pola współrzędnych (`startX`, `startY`, `endX`, `endY`)**:
  - Wyrażone w procentach `0.0 - 100.0%` w odniesieniu do radaru.
  - Zapewniają całkowitą niezależność od rozdzielczości ekranu (zarówno na monitorze 1080p, 4K, jak i na urządzeniach mobilnych).
  - `startX`, `startY`: miejsce, w którym gracz staje do rzutu (znacznik gracza).
  - `endX`, `endY`: punkt docelowy, gdzie granat uderza o ziemię i wybucha chmura dymu.
- **Pola grafik i zrzutów z gry**:
  - `crosshairImageUrl`: widok celownika (gdzie wycelować broń/smoke przed rzutem).
  - `standingImageUrl`: zrzut pozycji gracza (gdzie zablokować się ciałem, np. w rogu ściany, na schodach).
  - `landingImageUrl`: widok docelowy po wybuchu dymu (jaki obszar jest odcięty).
  - **Stała `BLACK_PLACEHOLDER` (`assets/images/black_placeholder.png`)**: Jeżeli dla danego ujęcia nie dostarczono jeszcze autentycznego zrzutu z gry, pole to wskazuje na jednolite czarne zdjęcie. Nigdy nie jest generowany sztuczny zrzut ekranu.
- **Metody asynchroniczne**:
  - `save()`: zapisuje bieżącą instancję w bazie danych lub w `localStorage` za pośrednictwem serwisu `StorageService`.
  - `updateStatus(newStatus)`: aktualizuje stan moderacji (`PENDING` -> `APPROVED` / `REJECTED`).
  - `delete()`: usuwa dany lineup z systemu.

### 2.2. Klasa `Mapa` (`js/models/Mapa.js`)
Reprezentuje lokację turniejową w CS2.
- **Pola**:
  - `name`: identyfikator techniczny mapy w silniku Source 2 (np. `de_mirage`, `de_dust2`, `de_ancient`).
  - `displayName`: czytelna nazwa dla gracza (np. *Mirage*, *Dust II*, *Ancient*).
  - `radarImageUrl`: ścieżka do widoku mapy z góry (`mapy/mirage.png`, `mapy/dust2.png`), wyświetlanego po wejściu na radar.
  - `logoImageUrl`: ścieżka do oficjalnego logotypu mapy (`mapy/mirage_logo.png`, `mapy/dust2_logo.png`), wyświetlanego na karcie w menu głównym.
  - `activePool`: flaga bool określająca, czy mapa znajduje się w aktualnej puli turniejowej Valve (Active Duty).
- **Metoda statyczna `Mapa.getRadars()`**:
  - Zwraca kolekcję wszystkich 7 map przygotowanych w projekcie (Mirage, Dust II, Ancient, Anubis, Nuke, Overpass, Cache).

### 2.3. Klasa `User` (`js/models/User.js`)
Reprezentuje konto użytkownika oraz uprawnienia RBAC (Role-Based Access Control):
- **Role gracza**:
  - `Role.GUEST (0)`: Gość – ma prawo przeglądać menu, radar oraz otwierać zrzuty ekranu ze smoke'ami.
  - `Role.USER (1)`: Zalogowany gracz – może proponować nowe lineupy przez formularz dodawania. Rzut trafia do kolejki ze statusem `Status.PENDING`.
  - `Role.ADMIN (2)`: Administrator – ma pełny dostęp do panelu moderacji, zatwierdzania (`APPROVED`) i odrzucania (`REJECTED`) rzutów.
- **Metody**: `register()`, `login()`, `logout()`, `hasAdminPrivileges()`.

### 2.4. Klasa `Lineup_Manager` (`js/models/LineupManager.js`)
Zarządza kolekcją wszystkich lineupów w pamięci podręcznej aplikacji:
- `getLineupsByMap(mapId)`: filtruje smoke'i należące do konkretnej mapy, domyślnie zwracając zatwierdzone wpisy (`APPROVED`), a dla administratora również oczekujące (`PENDING`).
- `searchLineups(query)`: wyszukiwarka pełnotekstowa przeszukująca tytuły, strefy, opisy oraz nazwy miejsc.
- `verifyLineup(lineupId, newStatus)`: metoda administratora zmieniająca status weryfikacji.

---

## 3. Główny Kontroler Aplikacji: `CS2LineupApp` (`js/app.js`)

Klasa `CS2LineupApp` zarządza stanem widoku, zdarzeniami DOM oraz koordynacją serwisów.

```
+-----------------------------------------------------------------------+
|                            CS2LineupApp                               |
|                                                                       |
|  [Stan]                                                               |
|  - maps: Mapa[]                   - currentMap: Mapa                  |
|  - lineupManager: Lineup_Manager  - activeLineup: Lineup              |
|  - currentUser: User              - zoomState: {scale, translateX...} |
|  - filters: {side, site, throw}   - currentScreenTab: 'crosshair'     |
+-----------------------------------------------------------------------+
                                   |
         +-------------------------+-------------------------+
         |                         |                         |
         v                         v                         v
   [WIDOK 1: MENU]         [WIDOK 2: RADAR]         [WIDOK 3: MODAL]
   Karty z logo map        Widok z góry + wektory   3 zrzuty z gry
   (mapy/*_logo.png)       (mapy/*.png) + SVG       (Standing/Aim/Landing)
```

### 3.1. Jak działa dobieranie logotypów map (`getMapLogo`)
W menu głównym każda karta mapy wyświetla oryginalną grafikę `*_logo.png` (np. `dust2_logo.png`, `mirage_logo.png`):
```javascript
export const MAP_LOGOS = Object.freeze({
  'de_mirage': 'mapy/mirage_logo.png',
  'de_dust2': 'mapy/dust2_logo.png',
  'de_ancient': 'mapy/ancient_logo.png',
  'de_anubis': 'mapy/anubis_logo.png',
  'de_nuke': 'mapy/nuke_logo.png',
  'de_overpass': 'mapy/overpass_logo.png',
  'de_cache': 'mapy/cache_logo.png',
  ...
});
```
Funkcja `getMapLogo(mapItem)` sprawdza nazwę mapy, jej identyfikator i zwraca pewną ścieżkę do pliku logo. Na karcie tworzone są dwa elementy:
1. `.map-card-bg-blur`: tło z rozmyciem CSS (`blur(16px)`), nadające głębię w stylu interfejsu CS2 Panorama UI.
2. `img.map-logo-img`: właściwa grafika logo na pierwszym planie z efektem cienia i uniesienia po najechaniu myszą (`hover`).

### 3.2. Jak działa interaktywny radar i wektory SVG
Po kliknięciu w kartę mapy, aplikacja przełącza widok na `radar-view` i ładuje plik z widokiem mapy z góry (`radarImageUrl`, np. `mapy/ancient.png`).
- **Warstwa wektorowa SVG (`#radarSvgOverlay`)**:
  - Zawiera definicje markerów grotu strzałek: `<marker id="arrowT">` (pomarańczowy Terroryści) i `<marker id="arrowCT">` (błękitny Antyterroryści).
  - W pętli po aktywnych lineupach rysowany jest element `<path d="M startX startY Q ctrlX ctrlY endX endY" />`.
  - Łuk trajektorii jest wyliczany matematycznie przy użyciu krzywej Beziera drugiego stopnia, co daje efekt naturalnego, parabolicznego rzutu granatu nad ścianami i dachami.
  - Zastosowano optymalną grubość linii (`stroke-width: 0.35`) oraz pomniejszone groty strzałek dla maksymalnej czytelności taktycznej.
- **Piny pozycji**:
  - `pin-thrower`: okrągły pin oznaczający gracza rzucającego.
  - `pin-smoke`: pin oznaczający chmurę dymu w miejscu lądowania.

### 3.3. Zoom i przesuwanie (Pan & Drag)
Radar obsługuje powiększanie kółkiem myszy lub przyciskami `+` / `-`, a także swobodne przesuwanie przeciągając myszką. Stan jest przechowywany w obiekcie `this.zoomState` i aplikowany za pomocą transformacji CSS `transform: translate(...) scale(...)`.

---

## 4. Dźwięki CS2: `CS2AudioService` (`js/services/audioService.js`)

Aplikacja posiada wbudowany syntezator dźwięków interfejsu CS2 oparty o **Web Audio API**:
- `playHover()`: krótki, cichy ton o wysokiej częstotliwości (symuluje najechanie kursorem na kafel w CS2).
- `playSelect()`: metaliczny dwuton potwierdzający wybór mapy lub przycisku.
- `playSmoke()`: generator szumu białego z filtrem dolnoprzepustowym (symuluje syk otwierającego się granatu dymnego).
- `playTab()`: subtelny klik zmiany widoków.

Zaleta: brak konieczności ładowania plików `.mp3` lub `.wav`, natychmiastowa reakcja i zerowe zużycie transferu. W prawym górnym rogu znajduje się przycisk `DŹWIĘK`, którym można wyciszyć syntezator w dowolnym momencie.

---

## 5. Podsumowanie Przepływu Danych

```
[Użytkownik klika w menu]
       |
       v
[getMapLogo() pobiera logo]
       |
       v
[Kliknięcie w kartę mapy] ---> [openMapRadar(map)]
                                      |
                                      +--> Ustawienie tła: mapy/<map>.png (widok z góry)
                                      +--> Pobranie lineupów z Lineup_Manager
                                      +--> Rysowanie strzałek SVG i pinów
                                      |
                               [Kliknięcie w Lineup]
                                      |
                                      v
                               [openLineupDetailModal(lineup)]
                                      |
                                      +--> Sprawdzenie zdjęć:
                                           - Autentyczny screen -> Wyświetlenie
                                           - Brak screena -> black_placeholder.png + Ostrzeżenie
```
