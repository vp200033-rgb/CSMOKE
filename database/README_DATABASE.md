# CS2 Lineups - Instrukcja Podłączenia Bazy Danych i Backend dla Zespołu

Cześć! Ten plik zawiera szczegółowe instrukcje dla Ciebie i Twoich kolegów z zespołu, jak podłączyć bazę danych do projektu **CS2 Lineups** oraz jak pracować z kodem na GitHubie.

---

## 1. Zgodność z diagramem UML

Struktura bazy danych i klas w aplikacji jest w 100% zgodna z dostarczonym diagramem:
- **`Lineup`**: smoke z pozycją rzutu (`startX`, `startY`), lądowania (`endX`, `endY`), typem rzutu (`TrowType`), statusem (`Status`) i zrzutami ekranu.
- **`Mapa`**: obiekty map (`id`, `name`, `radarImageUrl`).
- **`User`**: użytkownicy i role (`GUEST: 0`, `USER: 1`, `ADMIN: 2`).
- **`Lineup_Manager`**: zarządzanie pobieraniem, wyszukiwaniem i weryfikacją (`verifyLineup`).

---

## 2. Gotowy schemat bazy danych SQL

W pliku `database/schema.sql` znajduje się gotowy skrypt tworzący tabele:
1. `users`
2. `maps`
3. `lineups`

### Uruchomienie schematu w PostgreSQL:
```bash
psql -U postgres -d cs2lineups -f database/schema.sql
```

### Uruchomienie schematu w MySQL / MariaDB:
```bash
mysql -u root -p cs2lineups < database/schema.sql
```

---

## 3. Jak podłączyć backend (Node.js / Express lub Python FastAPI)?

Aplikacja posiada gotową warstwę adaptera w pliku:
`js/services/storageService.js`

Gdy któryś z kolegów przygotuje serwer API, wystarczy zmienić jedną flagę w `js/services/storageService.js`:

```javascript
export const CONFIG = {
  USE_REMOTE_API: true, // Zmień na true!
  API_BASE_URL: 'http://localhost:3000/api' // Adres Twojego backendu
};
```

### Oczekiwane endpointy REST API:
- `GET /api/lineups` -> Zwraca listę wszystkich lineupów w formacie JSON
- `POST /api/lineups` -> Dodaje nowy lineup
- `PUT /api/lineups/:id` -> Aktualizuje istniejący lineup (np. zmiana statusu weryfikacji)
- `DELETE /api/lineups/:id` -> Usuwa lineup
- `GET /api/maps` -> Zwraca listę map

---

## 4. Zasada dotycząca zrzutów ekranu (Screenshots)

Zgodnie z wymogiem:
> **"Nie rób samemu zdjęć, jeżeli jakiegoś będzie brakować to nie rób go samemu a zrób czarne zdjęcie, o którym poinformujesz."**

- Domyślnie wszystkie smoke'i wskazują na plik `assets/images/black_placeholder.png`.
- Aplikacja automatycznie wykrywa czarny placeholder i wyświetla żółty taktyczny baner informacyjny:
  `⚠️ Brak autentycznego zrzutu ekranu z gry dla tego rzutu. Zgodnie z wytycznymi wyświetlono czarne zdjęcie zastępcze (black_placeholder.png).`
- Aby dodać zrzuty ekranu:
  1. Możesz przeciągnąć plik zrzutu bezpośrednio w oknie szczegółów w przeglądarce.
  2. Możesz wrzucić plik `.png` do folderu `assets/images/lineups/` i podać ścieżkę w bazie danych.
