# CS2 Tactical Lineups - Backend REST API

Prosty, superszybki serwer REST API dla projektu **CS2 Tactical Lineups**, obsługujący bazę danych **SQLite** (lokalnie bez instalacji) oraz **PostgreSQL** (chmura Supabase / Neon / pgAdmin).

---

## 🚀 Jak uruchomić w 10 sekund?

1. Uruchom serwer w terminalu:
   ```bash
   node server.js
   ```
2. Serwer automatycznie:
   - Utworzy plik bazy `cs2lineups.db` (jeśli jeszcze nie istnieje).
   - Załaduje tabele `users`, `maps` i `lineups`.
   - Załaduje 7 map oraz 4 autentyczne lineupy dla mapy Ancient.
   - Wystartuje pod adresem: `http://localhost:3000/api`.

---

## 🌐 Przełączenie na wspólną bazę w chmurze (PostgreSQL / Supabase)

Jeśli chcecie korzystać ze wspólnej bazy online:
1. Skopiuj plik `.env.example` do nowego pliku `.env`.
2. Wklej swój adres połączenia:
   ```env
   DATABASE_URL=postgresql://postgres:haslo@db.xxx.supabase.co:5432/postgres
   ```
3. Zainstaluj sterownik PostgreSQL:
   ```bash
   npm install pg
   ```
4. Uruchom serwer:
   ```bash
   node server.js
   ```

---

## 📡 Dostępne Endpointy

Autoryzacja: nagłówek `Authorization: Bearer <token>` (token zwracany przez login/register).

| Metoda | Ścieżka | Dostęp |
|---|---|---|
| GET | `/api/health` | wszyscy |
| POST | `/api/auth/register` | wszyscy (zawsze rola USER) |
| POST | `/api/auth/login` | wszyscy (limit prób) |
| GET | `/api/auth/me` | zalogowani |
| POST | `/api/auth/logout` | zalogowani |
| GET | `/api/maps` | wszyscy |
| GET | `/api/lineups` | Gość: zatwierdzone; USER: zatwierdzone + własne; ADMIN: wszystkie |
| POST | `/api/lineups` | zalogowani (USER → PENDING, ADMIN → APPROVED) |
| PUT | `/api/lineups/:id` | autor/ADMIN (zmiana `status` tylko ADMIN) |
| DELETE | `/api/lineups/:id` | autor/ADMIN |
| GET/POST | `/api/users` | tylko ADMIN |
| PUT/DELETE | `/api/users/:id` | tylko ADMIN |
