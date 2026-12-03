-- Migracja MySQL/MariaDB: współrzędne świata CS2 (z komendy getpos) + kalibracja map.
-- Istniejące kolumny start_x, start_y, end_x, end_y (procenty na radarze) ZOSTAJĄ - rysowanie linii działa bez zmian.
-- NAZWY TABEL/KOLUMN dopasujcie do waszego schematu (poniżej zakładam tabelę `lineups`).

ALTER TABLE lineups
  ADD COLUMN start_wx    DOUBLE NULL,
  ADD COLUMN start_wy    DOUBLE NULL,
  ADD COLUMN start_wz    DOUBLE NULL,
  ADD COLUMN start_pitch DOUBLE NULL,
  ADD COLUMN start_yaw   DOUBLE NULL,
  ADD COLUMN end_wx      DOUBLE NULL,
  ADD COLUMN end_wy      DOUBLE NULL,
  ADD COLUMN end_wz      DOUBLE NULL;

-- Przeliczenie gra -> obrazek:  px% = ax * wx + bx ;  py% = ay * wy + by   (ay < 0)
CREATE TABLE IF NOT EXISTS map_calibration (
  map_id     INT NOT NULL PRIMARY KEY,
  ax         DOUBLE NOT NULL,
  bx         DOUBLE NOT NULL,
  ay         DOUBLE NOT NULL,
  `by`       DOUBLE NOT NULL,
  rms        DOUBLE NULL,          -- średni błąd dopasowania w % mapy
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
-- Pola w JSON z frontu (camelCase): startWx, startWy, startWz, startPitch, startYaw, endWx, endWy, endWz
