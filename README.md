# CS2 Tactical Lineups - Baza Granatów Dymnych Counter-Strike 2

Nowoczesna aplikacja webowa prezentująca lineupy granatów dymnych (smoke grenades) dla gry **Counter-Strike 2**. Interfejs został zaprojektowany w stylu menu głównego CS2 z oficjalnymi logotypami map na kartach wyboru, interaktywnym widokiem radaru z góry, smukłymi trajektoriami wektorowymi oraz 3-etapowym oknem inspekcji rzutu ze zrzutami z samej gry.

Projekt został przygotowany pod kątem pracy zespołowej na **GitHubie** oraz podłączenia relacyjnej bazy danych (PostgreSQL / MySQL) na podstawie dostarczonego diagramu UML.

---

## 📚 Kompletna Dokumentacja Projektu w folderze `docs/`

Dla Ciebie i Twojego zespołu przygotowaliśmy dedykowaną, wyczerpującą dokumentację techniczną:

- 🗄️ [**docs/INSTRUKCJA_BAZY_DANYCH_DLA_ZESPOLU.md**](docs/INSTRUKCJA_BAZY_DANYCH_DLA_ZESPOLU.md) – **Kompletna instrukcja bazy danych dla zespołu** (5 metod postawienia bazy: SQLite w 1 min, chmura Supabase/Neon, PostgreSQL, MySQL/XAMPP, Docker, gotowy backend i spięcie).
- 📄 [**INSTRUKCJA_BAZY_DANYCH.txt**](INSTRUKCJA_BAZY_DANYCH.txt) – **Plik tekstowy (.txt)** z instrukcją bazy danych do otwarcia w Notatniku.
- 📄 [**FUNKCJE_I_PLIKI.txt**](FUNKCJE_I_PLIKI.txt) – **Plik tekstowy (.txt)** z pełną mapą funkcji: gdzie co znaleźć, w jakich plikach i co dokładnie robi każda funkcja/metoda.
- 📖 [**docs/README.md**](docs/README.md) – Spis treści i szybki przewodnik wprowadzający.
- 📐 [**docs/OPIS_KODU_I_ARCHITEKTURY.md**](docs/OPIS_KODU_I_ARCHITEKTURY.md) – Szczegółowy opis kodu, diagramu UML (`Lineup`, `Mapa`, `User`, `Lineup_Manager`), enumów, cyklu życia aplikacji i wektorów SVG.
- 📂 [**docs/PRZEWODNIK_PO_PLIKACH.md**](docs/PRZEWODNIK_PO_PLIKACH.md) – Katalog każdego pliku i folderu w repozytorium (za co odpowiada, co zawiera i jak go edytować).
- 🖥️ [**docs/INTERFEJS_I_WIDOKI.md**](docs/INTERFEJS_I_WIDOKI.md) – Przewodnik po UI (karty z logotypami map, radar mapy z góry, współrzędne procentowe, 3 etapy zrzutów z gry oraz reguła czarnego tła).
- 🎯 [**docs/JAK_DODAWAC_NOWE_LINEUPY.md**](docs/JAK_DODAWAC_NOWE_LINEUPY.md) – Instrukcja krok po kroku jak dodawać kolejne rzuty przez GUI lub w kodzie.

---

## 🎮 Główne Funkcjonalności

1. **Menu Główne w Stylu Counter-Strike 2**:
   - Karty map wyświetlające oficjalne grafiki logotypów (`ancient_logo.png`, `mirage_logo.png`, `dust2_logo.png`, `anubis_logo.png`, `nuke_logo.png`, `overpass_logo.png`, `cache_logo.png`) z rozmyciem w tle.
   - Pasek gracza CS2 z rangą (`19,842 CS Rating`) oraz selektor ról testowych (`GUEST: 0`, `USER: 1`, `ADMIN: 2`).
   - Dźwięki interfejsu CS2 syntezowane na żywo przez Web Audio API (brak zewnętrznych plików mp3).

2. **Widok Radaru Mapy z Góry (Overhead Radar View)**:
   - Po kliknięciu w kartę mapy ukazuje się jej oryginalny widok z góry (`mapy/ancient.png`, `mapy/dust2.png` itd.).
   - Smukłe trajektorie SVG (`stroke-width: 0.35`) z rozróżnieniem stron (pomarańczowy dla Terrorystów T, błękitny dla Antyterrorystów CT).
   - Strzałki i piny wyświetlają się **wyłącznie na mapach z potwierdzonymi rzutami** (obecnie 4 autentyczne rzuty na **Ancient** z dostarczonych przez użytkownika zrzutów; usunięto fikcyjne strzałki z pozostałych map).
   - Filtry strony (`T` / `CT`), strefy (`MID`, `A`, `B`) oraz typu rzutu (`STAND`, `JUMPTHROW`, `RUN_JUMPTHROW`).
   - Przybliżanie (zoom) i przeciąganie mapy (pan & drag).

3. **3-Etapowy Inspektor Lineupu (Perspektywy z Gry)**:
   - **Gdzie stanąć (Standing spot)**: zrzut pozycji ciała/nóg gracza w geometrii mapy.
   - **Gdzie celować (Crosshair / Aim)**: widok z pierwszej osoby z celownikiem wycelowanym w punkt rzutu.
   - **Jak ląduje (Landing spot)**: rozpostarta chmura dymu odcinająca daną pozycję.
   - **Rygorystyczna reguła zdjęć**: W przypadku braku screena dla danego etapu, wyświetlane jest jednolite czarne zdjęcie (`assets/images/black_placeholder.png`) wraz z taktycznym komunikatem ostrzegawczym i polem do wgrania autentycznego zrzutu.
   - Gotowy bind do jumpthrow w CS2 z funkcją kopiowania do schowka:
     ```text
     bind "c" "+jump; -attack; -attack2"
     ```

4. **Kolejka Moderacji Administratora**:
   - Dedykowany widok moderacji (`verifyLineup()`) z możliwością zatwierdzania i odrzucania rzutów nadesłanych przez graczy.

---

## 🚀 Jak Uruchomić Projekt?

Masz do dyspozycji dwie wygodne metody:

### Sposób 1 (Zalecany - Serwer bez buforowania cache)
Uruchom plik:
```text
start_server.bat
```
Skrypt uruchamia wielowątkowy serwer w Pythonie pod adresem `http://localhost:8000` z wyłączonym buforowaniem plików, dzięki czemu każda zmiana w obrazach czy kodzie jest widoczna natychmiast.

### Sposób 2 (Bezpośredni dwuklik z dysku `file:///`)
Dzięki skompilowanemu plikowi `js/bundle.js` możesz **po prostu dwukrotnie kliknąć `index.html`** w eksploratorze Windows. Strona zadziała w 100% poprawnie bez konieczności instalowania czegokolwiek i bez błędów CORS!

---

## 🛠️ Praca w Zespole i Budowanie Kodu

Jeśli edytujesz pliki modularne w `js/models/`, `js/services/` lub `js/data/`, uruchom proste polecenie w terminalu:
```bash
node scripts/build-bundle.js
```
Zaktualizuje ono automatycznie plik `js/bundle.js`.

---

## 🔐 Konta, baza danych i panel administratora (aktualizacja)

`start_server.bat` (lub `node server.js`) uruchamia teraz **jednocześnie stronę i backend z bazą SQLite** pod jednym adresem `http://localhost:8000` (wymaga Node.js 22+). Pasek u góry pokazuje status: **● BAZA: SQLite** (zielony) albo **● TRYB LOKALNY** (pomarańczowy – backend niedostępny, dane tylko w przeglądarce).

- **Konta:** rejestracja, logowanie i wylogowanie działają na tabeli `users` w bazie (hasła hashowane scrypt, sesja przez token, wygasa po 30 dniach). Niezalogowany = Gość (tylko przeglądanie).
- **Lineupy (smoke'i):** zalogowany użytkownik dodaje smoke (status PENDING); administrator dodaje od razu jako zatwierdzony. Usuwać może admin albo autor. Zatwierdzanie/odrzucanie – tylko admin (panel **MODERACJA**). Zwykły użytkownik widzi zatwierdzone + własne oczekujące.
- **Użytkownicy (ADMIN):** zakładka **UŻYTKOWNICY** – dodawanie kont USER/ADMIN, zmiana roli, reset hasła, usuwanie kont (nie można usunąć siebie ani ostatniego admina).
- **Konta startowe:** `admin@cs2lineups.local` / `admin123`, `player@cs2lineups.local` / `player123` – **zmień hasła przed udostępnieniem strony** (zakładka UŻYTKOWNICY → „Nowe hasło”).
- Uprawnienia są egzekwowane **po stronie serwera** (backend), nie tylko w interfejsie.
