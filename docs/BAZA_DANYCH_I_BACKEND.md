# Poradnik Podłączenia Bazy Danych i Backendu (Dla Zespołu)

Dokument ten jest technicznym przewodnikiem dla członków zespołu odpowiedzialnych za postawienie serwera backendowego oraz podłączenie relacyjnej bazy danych do aplikacji **CS2 Tactical Lineups**.

---

## 1. Architektura Integracji

Aplikacja frontendowa posiada wbudowany wzorzec adaptera danych w pliku `js/services/storageService.js`. Dzięki temu przejście z trybu deweloperskiego (dane w pamięci przeglądarki `localStorage`) do pełnej bazy danych wymaga **zmiany tylko jednej flagi konfiguracyjnej**.

```
+-------------------------------------------------------------+
|                      PRZEGLĄDARKA (FRONTEND)                 |
|                                                             |
|   CS2LineupApp  --->  Lineup_Manager  --->  StorageService  |
+-------------------------------------------------------------+
                                     |
               +---------------------+---------------------+
               |                                           |
    Gdy USE_REMOTE_API = false                  Gdy USE_REMOTE_API = true
               |                                           |
               v                                           v
    [LocalStorage / Seed]                       [HTTP REST API (JSON)]
    - seedLineups.js                            - GET    /api/lineups
    - cs2_custom_lineups                        - POST   /api/lineups
                                                - PUT    /api/lineups/:id
                                                - DELETE /api/lineups/:id
                                                           |
                                                           v
                                                [SERWER BACKENDOWY]
                                                (Node.js / Express / Python)
                                                           |
                                                           v
                                                [RELACYJNA BAZA DANYCH]
                                                (PostgreSQL / MySQL / SQLite)
```

---

## 2. Schemat Bazy Danych (`database/schema.sql`)

W katalogu `database/schema.sql` znajduje się gotowy skrypt DDL. Tworzy on trzy powiązane relacjami tabele:

### 2.1. Tabela `users`
Przechowuje konta graczy i ich uprawnienia:
```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    nickname VARCHAR(64) NOT NULL,
    role INTEGER NOT NULL DEFAULT 0, -- 0: GUEST, 1: USER, 2: ADMIN
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### 2.2. Tabela `maps`
Przechowuje listę map turniejowych CS2:
```sql
CREATE TABLE maps (
    id SERIAL PRIMARY KEY,
    name VARCHAR(64) NOT NULL UNIQUE,        -- np. 'de_ancient'
    display_name VARCHAR(64) NOT NULL,        -- np. 'Ancient'
    radar_image_url VARCHAR(255) NOT NULL,    -- np. 'mapy/ancient.png'
    logo_image_url VARCHAR(255) NOT NULL,     -- np. 'mapy/ancient_logo.png'
    active_pool BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT
);
```

### 2.3. Tabela `lineups`
Przechowuje taktyki rzutów granatów dymnych:
```sql
CREATE TABLE lineups (
    id SERIAL PRIMARY KEY,
    map_id INTEGER NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    start_x NUMERIC(5, 2) NOT NULL,           -- Współrzędna X gracza (0.00 - 100.00%)
    start_y NUMERIC(5, 2) NOT NULL,           -- Współrzędna Y gracza (0.00 - 100.00%)
    end_x NUMERIC(5, 2) NOT NULL,             -- Współrzędna X lądowania (0.00 - 100.00%)
    end_y NUMERIC(5, 2) NOT NULL,             -- Współrzędna Y lądowania (0.00 - 100.00%)
    video_url VARCHAR(255) DEFAULT '',
    crosshair_image_url VARCHAR(255) NOT NULL,
    standing_image_url VARCHAR(255) NOT NULL,
    landing_image_url VARCHAR(255) NOT NULL,
    throw_type INTEGER NOT NULL DEFAULT 0,    -- 0: STAND, 1: JUMPTHROW, 2: RUN_JUMPTHROW
    description TEXT,
    status INTEGER NOT NULL DEFAULT 0,        -- 0: PENDING, 1: APPROVED, 2: REJECTED
    side VARCHAR(8) NOT NULL DEFAULT 'T',     -- 'T' lub 'CT'
    site VARCHAR(8) NOT NULL DEFAULT 'MID',   -- 'MID', 'A', 'B'
    steps JSONB,                              -- Tablica kroków tekstowych
    bind_recommendation VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

---

## 3. Jak Przełączyć Frontend na Backend?

W pliku `js/services/storageService.js` (oraz w `js/bundle.js` po przebudowie) zmień wartości w obiekcie `CONFIG`:

```javascript
// js/services/storageService.js
export const CONFIG = {
  USE_REMOTE_API: true, // Przestaw z false na true!
  API_BASE_URL: 'http://localhost:3000/api' // Adres Twojego serwera backendowego
};
```

Gdy flaga jest włączona, aplikacja wykonuje standardowe żądania HTTP:
- `GET http://localhost:3000/api/lineups`: pobranie wszystkich lineupów z bazy.
- `POST http://localhost:3000/api/lineups`: zapisanie nowego rzutu zaproponowanego przez gracza.
- `PUT http://localhost:3000/api/lineups/:id`: zmiana statusu weryfikacji przez administratora.
- `DELETE http://localhost:3000/api/lineups/:id`: usunięcie rzutu.

---

## 4. Przykładowa Implementacja Backendu

Poniżej przygotowaliśmy gotowe szablony minimalnego serwera API, z których koledzy mogą skorzystać:

### Opcja A: Node.js + Express + PostgreSQL

Utwórz plik `backend/server.js`:

```javascript
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:haslo@localhost:5432/cs2lineups'
});

// GET /api/lineups
app.get('/api/lineups', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM lineups ORDER BY id ASC');
    // Mapowanie kolumn snake_case z bazy na camelCase dla modeli JS:
    const lineups = result.rows.map(row => ({
      id: row.id,
      mapId: row.map_id,
      userId: row.user_id,
      title: row.title,
      startX: parseFloat(row.start_x),
      startY: parseFloat(row.start_y),
      endX: parseFloat(row.end_x),
      endY: parseFloat(row.end_y),
      crosshairImageUrl: row.crosshair_image_url,
      standingImageUrl: row.standing_image_url,
      landingImageUrl: row.landing_image_url,
      throwType: row.throw_type,
      description: row.description,
      status: row.status,
      side: row.side,
      site: row.site,
      steps: row.steps || [],
      bindRecommendation: row.bind_recommendation
    }));
    res.json(lineups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/lineups
app.post('/api/lineups', async (req, res) => {
  const l = req.body;
  try {
    const result = await pool.query(`
      INSERT INTO lineups (map_id, user_id, title, start_x, start_y, end_x, end_y, crosshair_image_url, standing_image_url, landing_image_url, throw_type, description, status, side, site)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `, [l.mapId, l.userId || 1, l.title, l.startX, l.startY, l.endX, l.endY, l.crosshairImageUrl, l.standingImageUrl, l.landingImageUrl, l.throwType, l.description, l.status || 0, l.side, l.site]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/lineups/:id
app.put('/api/lineups/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  try {
    await pool.query('UPDATE lineups SET status = $1 WHERE id = $2', [status, id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/lineups/:id
app.delete('/api/lineups/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM lineups WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(3000, () => console.log('Backend CS2 Lineups działa na porcie 3000'));
```

### Opcja B: Python + FastAPI + SQLite / PostgreSQL

Utwórz plik `backend/main.py`:

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List

app = FastAPI(title="CS2 Lineups API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class LineupPayload(BaseModel):
    mapId: int
    userId: Optional[int] = 1
    title: str
    startX: float
    startY: float
    endX: float
    endY: float
    crosshairImageUrl: str
    standingImageUrl: str
    landingImageUrl: str
    throwType: int = 0
    description: Optional[str] = ""
    status: int = 0
    side: str = "T"
    site: str = "MID"

@app.get("/api/lineups")
def get_lineups():
    # Pobierz z bazy danych
    return []

@app.post("/api/lineups")
def create_lineup(lineup: LineupPayload):
    # Zapisz w bazie danych
    return {"id": 999, **lineup.dict()}
```
