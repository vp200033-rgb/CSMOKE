# CS2 Tactical Lineups - Dokumentacja Projektu

Witaj w oficjalnej dokumentacji projektu **CS2 Tactical Lineups** – bazy granatów dymnych (smoke grenades) dla gry **Counter-Strike 2**.

Niniejszy folder (`docs/`) zawiera kompletny opis techniczny całego kodu, architektury, struktury plików, przepływu danych oraz instrukcje dla członków zespołu na temat rozwoju aplikacji i podłączenia relacyjnej bazy danych.

---

## 📚 Spis Dokumentów

| Dokument | Tematyka i zawartość |
| :--- | :--- |
| 🗄️ [**Instrukcja Bazy Danych dla Zespołu**](./INSTRUKCJA_BAZY_DANYCH_DLA_ZESPOLU.md) | **Kluczowy przewodnik dla zespołu**: 5 metod uruchomienia bazy (SQLite w 1 min, darmowa chmura Supabase/Neon, PostgreSQL, MySQL/XAMPP, Docker), gotowy backend w `backend/` i spięcie z frontendem. |
| 📄 [**Instrukcja Bazy Danych (TXT)**](../INSTRUKCJA_BAZY_DANYCH.txt) | Wersja tekstowa (.txt) instrukcji bazy danych do otwarcia w dowolnym notatniku. |
| 📄 [**Spis Funkcji i Plików (TXT)**](../FUNKCJE_I_PLIKI.txt) | Kompleksowy plik tekstowy (.txt) zawierający mapę "Gdzie znaleźć jaką funkcjonalność", wykaz wszystkich klas, funkcji, metod i plików oraz opis co dokładnie robią. |
| 📘 [**Opis Kodu i Architektury**](./OPIS_KODU_I_ARCHITEKTURY.md) | Szczegółowe omówienie klas UML (`Lineup`, `Mapa`, `User`, `Lineup_Manager`), Enumów (`TrowType`, `Status`, `Role`), cyklu życia aplikacji, przepływu zdarzeń oraz integracji komponentów. |
| 📂 [**Przewodnik po Plikach Projektu**](./PRZEWODNIK_PO_PLIKACH.md) | Przegląd każdego pliku w repozytorium: co robi, za co odpowiada, jakie metody zawiera i jak w nim pracować. |
| 🖥️ [**Interfejs, Radar i Lineupy**](./INTERFEJS_I_WIDOKI.md) | Opis działania menu głównego (karty map z logotypami), interaktywnego radaru (układ współrzędnych %, dynamiczne wektory SVG ze strzałkami) oraz 3-etapowego widoku zrzutów z gry. |
| 🎯 [**Jak Dodawać Nowe Lineupy**](./JAK_DODAWAC_NOWE_LINEUPY.md) | Instrukcja krok po kroku jak dodawać kolejne rzuty: robienie zrzutów z gry, obliczanie współrzędnych startu i lądowania na radarze, reguła czarnego zdjęcia zastępczego (`black_placeholder.png`). |

---

## ⚡ Szybki Start (Dla Współpracowników na GitHubie)

1. **Pobranie repozytorium:**
   ```bash
   git clone <url-twojego-repozytorium>
   cd cs2lineups
   ```

2. **Uruchomienie projektu (dwie metody):**
   - **Metoda A (Zalecana - Skrypt batch):** Uruchom plik `start_server.bat` (uruchamia wielowątkowy serwer bez buforowania cache na `http://localhost:8000`).
   - **Metoda B (Bezpośredni dwuklik):** Dzięki plikowi `js/bundle.js` możesz po prostu dwukrotnie kliknąć `index.html` w eksploratorze Windows – strona otworzy się poprawnie nawet w trybie `file:///` bez żadnych błędów CORS!

3. **Praca w zespole:**
   - Kod modularny znajduje się w folderze `js/` (podfoldery `models/`, `services/`, `data/`).
   - Jeśli edytujesz pliki modularne, uruchom polecenie `node scripts/build-bundle.js`, aby zaktualizować samodzielny plik `js/bundle.js`.
