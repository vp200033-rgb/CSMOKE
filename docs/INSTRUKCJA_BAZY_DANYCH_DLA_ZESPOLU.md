# 🗄️ Kompletna Instrukcja Bazy Danych i Backendu dla Zespołu

Witaj w oficjalnym przewodniku bazy danych projektu **CS2 Tactical Lineups**. 

Niniejszy dokument został stworzony krok po kroku z myślą o każdym członku zespołu (niezależnie od poziomu zaawansowania), abyście mogli bezproblemowo:
1. Wybrać i postawić relacyjną bazę danych (PostgreSQL, MySQL, SQLite, darmowa chmura lub Docker).
2. Wgrać strukturę tabel i dane początkowe ze skryptu `schema.sql`.
3. Uruchomić gotowy serwer REST API (w Node.js lub Pythonie).
4. Połączyć aplikację frontendową z bazą danych (zmiana 1 linijki konfiguracji).
5. Współpracować w zespole na GitHubie bez konfliktów haseł i plików.

---

## 🧭 Spis Treści
1. [Struktura Danych i Mapowanie Diagramu UML](#1-struktura-danych-i-mapowanie-diagramu-uml)
2. [Wybór Bazy Danych – 5 Metod do Wyboru](#2-wybór-bazy-danych--5-metod-do-wyboru)
   - [Opcja 1: SQLite (Najprostsza, zero instalacji, 1 minuta)](#opcja-1-sqlite-najprostsza-zero-instalacji)
   - [Opcja 2: Darmowa Chmura (Supabase / Neon / Render – wspólna baza dla całego zespołu)](#opcja-2-darmowa-chmura-supabase--neon)
   - [Opcja 3: PostgreSQL lokalnie (pgAdmin / DBeaver)](#opcja-3-postgresql-lokalnie)
   - [Opcja 4: MySQL / XAMPP / phpMyAdmin](#opcja-4-mysql--xampp--phpmyadmin)
   - [Opcja 5: Docker (Jedno polecenie: docker compose up)](#opcja-5-docker)
3. [Analiza Schematu SQL (`database/schema.sql`)](#3-analiza-schematu-sql)
4. [Gotowy Backend REST API (Node.js Express)](#4-gotowy-backend-rest-api-nodejs-express)
5. [Jak Spiąć Frontend z Bazą Danych](#5-jak-spiąć-frontend-z-bazą-danych)
6. [Dobre Praktyki Pracy w Zespole na GitHubie](#6-dobre-praktyki-pracy-w-zespole-na-githubie)

---

## 1. Struktura Danych i Mapowanie Diagramu UML

Baza danych ściśle odwzorowuje diagram klas UML dostarczony do projektu:

```mermaid
erDiagram
    USERS ||--o{ LINEUPS : "tworzy (userId)"
    MAPS ||--o{ LINEUPS : "zawiera (mapId)"

    USERS {
        int id PK
        string email
        string nickname
        string password_hash
        int role "0: GUEST, 1: USER, 2: ADMIN"
        timestamp created_at
    }

    MAPS {
        int id PK
        string name "np. de_ancient"
        string display_name "np. Ancient"
        string radar_image_url "mapy/ancient.png"
        string logo_image_url "mapy/ancient_logo.png"
        boolean active_pool
        text description
    }

    LINEUPS {
        int id PK
        int map_id FK
        int user_id FK
        string title
        float start_x "0.0 - 100.0%"
        float start_y "0.0 - 100.0%"
        float end_x "0.0 - 100.0%"
        float end_y "0.0 - 100.0%"
        string video_url
        string crosshair_image_url
        string standing_image_url
        string landing_image_url
        int throw_type "0: STAND, 1: JUMPTHROW, 2: RUN_JUMPTHROW"
        text description
        int status "0: PENDING, 1: APPROVED, 2: REJECTED"
        string side "T lub CT"
        string site "MID, A, B"
        timestamp created_at
    }
```

### Typy Wyliczeniowe (Enums) w Bazie:
* **`role` (Użytkownicy)**:
  - `0`: **GUEST** (Gość – tylko podgląd publicznych rzutów)
  - `1`: **USER** (Gracz – dodawanie własnych lineupów)
  - `2`: **ADMIN** (Administrator – akceptacja i odrzucanie rzutów)
* **`throw_type` (Typ rzutu)**:
  - `0`: **STAND** (Rzut ze stania w miejscu)
  - `1`: **JUMPTHROW** (Rzut ze skoku – synchronizacja CS2 sub-tick)
  - `2`: **RUN_JUMPTHROW** (Rzut z biegu i skoku)
* **`status` (Weryfikacja rzutu)**:
  - `0`: **PENDING** (Oczekuje na akceptację przez Administratora)
  - `1`: **APPROVED** (Zatwierdzony przez Administratora – widoczny publicznie)
  - `2`: **REJECTED** (Odrzucony przez Administratora)

---

## 2. Wybór Bazy Danych – 5 Metod do Wyboru

Wybierzcie z zespołem opcję, która najbardziej Wam odpowiada:

---

### Opcja 1: SQLite (Najprostsza, Zero Instalacji)
> **Dla kogo:** Jeśli chcecie mieć działającą bazę w 1 minutę bez instalowania żadnych serwerów (PostgreSQL/MySQL). Baza to pojedynczy plik `cs2lineups.db` na dysku.

1. Przejdźcie do folderu `backend/`:
   ```bash
   cd backend
   npm install
   ```
2. Zainicjalizujcie bazę SQLite jednym poleceniem:
   ```bash
   npm run init-db
   ```
   Polecenie utworzy plik `backend/cs2lineups.db` i automatycznie wgra schemat tabel oraz 4 zweryfikowane rzuty na Ancient!
3. Uruchomcie serwer backendu:
   ```bash
   npm start
   ```
   Backend działa na `http://localhost:3000/api`.

---

### Opcja 2: Darmowa Chmura (Supabase / Neon)
> **Dla kogo:** **NAJLEPSZA OPCJA DLA ZESPOŁU!** Każdy z Was łączy się do tej samej bazy przez Internet. Nie musicie przesyłać sobie zrzutów bazy ani uruchamiać jej lokalnie.

1. Wejdź na [supabase.com](https://supabase.com) lub [neon.tech](https://neon.tech) i zaloguj się kontem GitHub.
2. Kliknij **New Project** (wybierz darmowy plan Free tier).
3. Wejdź w zakładkę **SQL Editor** po lewej stronie.
4. Skopiuj całą zawartość pliku `database/schema.sql` i wklej w edytorze SQL.
5. Kliknij zielony przycisk **RUN**.
6. Gotowe! Tabele i dane początkowe zostały utworzone.
7. W zakładce **Settings -> Database** skopiuj ciąg połączeniowy (*Connection String URI*), np.:
   `postgresql://postgres:[HASLO]@db.xxx.supabase.co:5432/postgres`
8. Wklej ten adres do pliku `backend/.env` (w sekcji `DATABASE_URL`).

---

### Opcja 3: PostgreSQL Lokalnie (pgAdmin / DBeaver)
> **Dla kogo:** Jeśli macie już zainstalowany PostgreSQL na komputerze.

1. Otwórz program **pgAdmin** lub **DBeaver**.
2. Kliknij prawym przyciskiem myszy na *Databases* -> *Create* -> *Database*:
   - Nazwa bazy: `cs2lineups`
3. Otwórz *Query Tool* (Narzędzie zapytań SQL) dla bazy `cs2lineups`.
4. Otwórz plik `database/schema.sql` i wklej jego treść do okna zapytań.
5. Naciśnij **F5** (Wykonaj / Execute).
6. Wszystkie tabele (`users`, `maps`, `lineups`) oraz dane seedowe zostaną utworzone.

---

### Opcja 4: MySQL / XAMPP / phpMyAdmin
> **Dla kogo:** Jeśli w szkole/na uczelni korzystacie z pakietu XAMPP.

1. Otwórz **XAMPP Control Panel** i kliknij **Start** przy module **MySQL**.
2. Wejdź w przeglądarce pod adres: `http://localhost/phpmyadmin`.
3. Kliknij **Nowa** (New Database) po lewej stronie:
   - Nazwa: `cs2lineups`
   - Metoda porównywania znaków: `utf8mb4_unicode_ci`
4. Przejdź do zakładki **Import**.
5. Wybierz plik `database/schema.sql` i kliknij **Wykonaj** (Go).
*(Uwaga: w pliku schema.sql typ SERIAL jest automatycznie mapowany na INT AUTO_INCREMENT).*

---

### Opcja 5: Docker (Jedno Polecenie)
> **Dla kogo:** Jeśli używacie Dockera.

W głównym folderze projektu przygotowaliśmy plik `docker-compose.yml`:
```bash
docker compose up -d
```
Polecenie uruchomi:
- Serwer PostgreSQL na porcie `5432` (login: `postgres`, hasło: `cs2secret`, baza: `cs2lineups`).
- Interfejs webowy pgAdmin na porcie `5050` (`http://localhost:5050`).

---

## 3. Analiza Schematu SQL (`database/schema.sql`)

Nasz schemat składa się z 3 tabel i relacji kluczy obcych:

1. **`users`**:
   - `id`: unikalny identyfikator gracza (Primary Key).
   - `email`: unikalny adres e-mail konta.
   - `password_hash`: zahaszowane hasło użytkownika.
   - `role`: rola w systemie (`0`: GUEST, `1`: USER, `2`: ADMIN).
2. **`maps`**:
   - `id`: identyfikator mapy (1: Mirage, 2: Dust II, 3: Ancient, 4: Anubis, 5: Nuke, 6: Overpass, 7: Cache).
   - `name`: nazwa techniczna silnika gry (`de_ancient`).
   - `display_name`: nazwa czytelna dla gracza (`Ancient`).
   - `radar_image_url`: ścieżka do widoku z góry (`mapy/ancient.png`).
   - `logo_image_url`: ścieżka do oficjalnego logo na kafelku w menu (`mapy/ancient_logo.png`).
3. **`lineups`**:
   - `map_id`: klucz obcy wskazujący na tabelę `maps`.
   - `user_id`: klucz obcy wskazujący na autora rzutu w `users`.
   - `start_x`, `start_y`: współrzędne gracza w procentach (0.00% do 100.00%).
   - `end_x`, `end_y`: współrzędne lądowania dymu w procentach.
   - `crosshair_image_url`: zrzut celownika (Aim) z gry CS2.
   - `standing_image_url`: zrzut pozycji ciała gracza (gdzie stanąć).
   - `landing_image_url`: zrzut efektu wybuchu chmury dymu.
   - `throw_type`: typ rzutu (`0`: STAND, `1`: JUMPTHROW, `2`: RUN_JUMPTHROW).
   - `status`: status akceptacji (`0`: PENDING, `1`: APPROVED, `2`: REJECTED).

---

## 4. Gotowy Backend REST API (Node.js Express)

W folderze `backend/` znajduje się w pełni gotowy, przetestowany serwer API.

### Struktura folderu `backend/`:
```text
backend/
├── server.js            # Główny serwer Express.js z obsługą endpointów REST
├── init_db.js           # Skrypt automatycznie tworzący bazę SQLite z danymi seed
├── package.json         # Zależności (express, cors, sqlite3, pg)
├── .env.example         # Wzór pliku zmiennych środowiskowych
└── README.md            # Szybka ściągawka dla backendowca
```

### Dostępne Endpointy API:

| Metoda HTTP | Ścieżka URL | Parametry | Opis działania |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/maps` | brak | Zwraca listę wszystkich map z bazy danych wraz z logotypami i radarami. |
| `GET` | `/api/lineups` | `?mapId=3` (opcjonalny) | Zwraca listę lineupów (domyślnie zatwierdzone + oczekujące). |
| `POST` | `/api/lineups` | Obiekt JSON w body | Zapisuje nowy lineup zgłoszony przez gracza ze statusem `PENDING: 0`. |
| `PUT` | `/api/lineups/:id` | `{ "status": 1 }` | Metoda Administratora (`verifyLineup`): zatwierdza (`1`) lub odrzuca (`2`) rzut. |
| `DELETE` | `/api/lineups/:id` | brak | Usuwa wskazany lineup z bazy danych. |

### Jak uruchomić backend:
```bash
cd backend
npm install
npm start
```
Serwer wystartuje pod adresem: `http://localhost:3000`.

---

## 5. Jak Spiąć Frontend z Bazą Danych

Aplikacja frontendowa posiada wbudowany wzorzec adaptera danych. Aby przełączyć frontend z trybu lokalnego na bazę danych:

1. Otwórz plik:
   [js/services/storageService.js](file:///C:/Users/4A/Documents/cs2lineups/js/services/storageService.js)
2. W liniach 18–21 zmień flagę `USE_REMOTE_API` z `false` na `true`:
   ```javascript
   export const CONFIG = {
     USE_REMOTE_API: true, // Przestaw na true!
     API_BASE_URL: 'http://localhost:3000/api' // Adres Twojego backendu
   };
   ```
3. Zaktualizuj plik `bundle.js`, uruchamiając w terminalu:
   ```bash
   node scripts/build-bundle.js
   ```
4. Odśwież stronę w przeglądarce (`Ctrl + F5`).
5. **Sukces!** Wszystkie pobierane mapy, nowe lineupy zgłaszane przez graczy oraz akceptacje administratora są od teraz trwale zapisywane w Twojej relacyjnej bazie danych!

---

## 6. Dobre Praktyki Pracy w Zespole na GitHubie

Aby uniknąć konfliktów w zespole podczas pracy z repozytorium:

1. **Nigdy nie commitujcie haseł do bazy danych!**
   - Plik `backend/.env` jest wpisany do `.gitignore`.
   - Każdy członek zespołu tworzy u siebie własny plik `backend/.env` na podstawie wzorca `backend/.env.example`.
2. **Nie commitujcie folderu `node_modules/`**.
   - Wystarczy polecenie `npm install` po sklonowaniu repozytorium.
3. **Pliki graficzne smoke'ów**:
   - Nowe zrzuty z gry wrzucajcie do folderu `mapy/` lub `assets/images/lineups/`.
   - Zgodnie z wytyczną: jeśli nie macie zrzutu dla jakiegoś etapu, **zawsze używajcie `assets/images/black_placeholder.png`** (system sam poinformuje użytkownika o braku zdjęcia).
4. **Edycja modułów JS**:
   - Po każdej modyfikacji plików w `js/models/` lub `js/services/` uruchomcie polecenie:
     ```bash
     node scripts/build-bundle.js
     ```
     Dzięki temu wersja dla kolegów otwierających stronę bezpośrednio przez dwuklik na `index.html` będzie zawsze aktualna!
