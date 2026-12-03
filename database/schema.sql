-- ============================================================================
-- CS2 LINEUPS DATABASE SCHEMA (PostgreSQL / MySQL / SQLite)
-- Zgodny 1:1 z diagramem klas UML projektu CS2 Lineups
-- ============================================================================

-- 1. TABELA UŻYTKOWNIKÓW (Klasa User w UML)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    nickname VARCHAR(100) DEFAULT 'Gracz CS2',
    password_hash VARCHAR(255) NOT NULL,
    role INT NOT NULL DEFAULT 1, -- <<ENUM>> Role: 0 = GUEST, 1 = USER, 2 = ADMIN
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABELA MAP (Klasa Mapa w UML)
CREATE TABLE IF NOT EXISTS maps (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,            -- np. 'de_mirage'
    display_name VARCHAR(100) NOT NULL,    -- np. 'Mirage'
    radar_image_url VARCHAR(255) NOT NULL, -- np. 'mapy/mirage.png'
    logo_image_url VARCHAR(255),           -- np. 'mapy/mirage_logo.png'
    active_pool BOOLEAN DEFAULT TRUE,
    description TEXT
);

-- 3. TABELA LINEUPÓW GRANATÓW DYMNYCH (Klasa Lineup w UML)
CREATE TABLE IF NOT EXISTS lineups (
    id SERIAL PRIMARY KEY,
    map_id INT NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    start_x FLOAT NOT NULL,                 -- Pozycja gracza na radarze (0-100%)
    start_y FLOAT NOT NULL,
    end_x FLOAT NOT NULL,                   -- Miejsce wybuchu smoke'a (0-100%)
    end_y FLOAT NOT NULL,
    video_url VARCHAR(500) DEFAULT '',
    crosshair_image_url VARCHAR(500) DEFAULT 'assets/images/black_placeholder.png',
    standing_image_url VARCHAR(500) DEFAULT 'assets/images/black_placeholder.png',
    landing_image_url VARCHAR(500) DEFAULT 'assets/images/black_placeholder.png',
    throw_type INT NOT NULL DEFAULT 0,      -- <<ENUM>> TrowType: 0 = STAND, 1 = JUMPTHROW, 2 = RUN_JUMPTHROW
    description TEXT,
    status INT NOT NULL DEFAULT 0,          -- <<ENUM>> Status: 0 = PENDING, 1 = APPROVED, 2 = REJECTED
    side VARCHAR(10) DEFAULT 'T',           -- 'T' lub 'CT'
    site VARCHAR(10) DEFAULT 'MID',         -- 'MID', 'A', 'B'
    steps_json TEXT DEFAULT '[]',           -- kroki wykonania (JSON)
    bind_recommendation TEXT DEFAULT 'bind "c" "+jump; -attack; -attack2"',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. TABELA TOKENÓW SESJI (logowanie przez backend)
CREATE TABLE IF NOT EXISTS auth_tokens (
    token VARCHAR(100) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- DANE POCZĄTKOWE (SEED DATA)
-- ============================================================================

-- Domyślny administrator i użytkownik
-- (hasła: admin123 / player123; backend przy pierwszym starcie zamienia poniższe
--  wartości tymczasowe na bezpieczne hashe scrypt. ZMIEŃ te hasła przed publikacją strony!)
INSERT INTO users (id, email, nickname, password_hash, role) VALUES
(1, 'admin@cs2lineups.local', 'CS2_Admin', 'hash_admin_cs2', 2),
(2, 'player@cs2lineups.local', 'CS2_Player', 'hash_user_cs2', 1)
ON CONFLICT (id) DO NOTHING;

-- Mapy z folderu /mapy/ (wraz z grafikami _logo)
INSERT INTO maps (id, name, display_name, radar_image_url, logo_image_url, active_pool, description) VALUES
(1, 'de_mirage', 'Mirage', 'mapy/mirage.png', 'mapy/mirage_logo.png', TRUE, 'Kluczowa kontrola środka (Mid) i egzekucje na bombsity A i B.'),
(2, 'de_dust2', 'Dust II', 'mapy/dust2.png', 'mapy/dust2_logo.png', TRUE, 'Kultowa mapa z legendarnym smokiem na Xboxa i długą A.'),
(3, 'de_ancient', 'Ancient', 'mapy/ancient.png', 'mapy/ancient_logo.png', TRUE, 'Ruiny w dżungli z ważną walką o Donuta i jaskinię B.'),
(4, 'de_anubis', 'Anubis', 'mapy/anubis.png', 'mapy/anubis_logo.png', TRUE, 'Egipska lokacja z kanałami i mostem na środku.'),
(5, 'de_nuke', 'Nuke (Upper)', 'mapy/nukeuper.png', 'mapy/nuke_logo.png', TRUE, 'Elektrownia z rozbudowanym przejściem Outside do Secretu.'),
(6, 'de_overpass', 'Overpass', 'mapy/overpas.png', 'mapy/overpass_logo.png', FALSE, 'Park, kanały i wiadukt z trudnymi egzekucjami na B Monster.'),
(7, 'de_cache', 'Cache', 'mapy/cashe.png', 'mapy/cache_logo.png', FALSE, 'Klasyczna strefa Czarnobyla z kluczowym smokiem na Z-Connector.')
ON CONFLICT (id) DO NOTHING;

-- Początkowe zweryfikowane smoke'i z autentycznymi zrzutami z gry dla de_ancient
INSERT INTO lineups (id, map_id, user_id, title, start_x, start_y, end_x, end_y, crosshair_image_url, standing_image_url, landing_image_url, throw_type, description, status, side, site) VALUES
(301, 3, 1, 'Ancient: Smoke Drzwi na Mid z T-Spawn (T-Start)', 48.0, 86.0, 49.5, 55.0, 'mapy/jumphtrow-drzwi-na-mid-z-t.png', 'mapy/jumphtrow-drzwi-na-mid-z-t.png', 'assets/images/black_placeholder.png', 1, 'Rzut ze schodów T-Start na drewniane drzwi na środku (Mid Doors).', 1, 'T', 'MID'),
(302, 3, 1, 'Ancient: Smoke na Cave z Ruins (Wejście na B)', 21.0, 59.0, 25.5, 36.5, 'mapy/jumpthrow-na-cave-z-t.png', 'mapy/jumpthrow-na-cave-z-t.png', 'assets/images/black_placeholder.png', 1, 'Rzut ze skrzyni z plandeką w Ruins do korytarza Cave (Cheetah).', 1, 'T', 'B'),
(303, 3, 1, 'Ancient: Smoke na B Elbow ze spawnu CT (Pozycja 1)', 49.5, 18.0, 37.0, 25.0, 'mapy/jumpthrow-na-elbow-z-ct.png', 'mapy/jumpthrow-na-elbow-z-ct.png', 'assets/images/black_placeholder.png', 1, 'Szybki rzut ze spawnu CT w dach świątyni na B Elbow.', 1, 'CT', 'B'),
(304, 3, 1, 'Ancient: Smoke na Głębokie Elbow (Elbow 2) ze spawnu CT', 52.0, 18.5, 32.0, 28.5, 'mapy/jumphtow-na-elbow2-z-ct.png', 'mapy/jumphtow-na-elbow2-z-ct.png', 'assets/images/black_placeholder.png', 1, 'Głęboki smoke z prawej ściany CT Start w kalenicę dachu na Elbow.', 1, 'CT', 'B')
ON CONFLICT (id) DO NOTHING;
