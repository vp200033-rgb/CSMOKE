# Jak Dodawać Nowe Lineupy (Poradnik Krok po Kroku)

Ten poradnik wyjaśnia, jak poprawnie przygotować i dodać nowe rzuty granatów dymnych (smoke lineups) do bazy danych **CS2 Tactical Lineups**.

---

## 📸 Krok 1: Wykonanie Zrzutów Ekranu w Grze CS2

Dla każdego dodawanego rzutu potrzebujemy trzech perspektyw z gry:

1. **Gdzie stanąć (Standing spot)**:
   - Zrzut pokazujący pozycję postaci, np. wciśnięcie w narożnik ściany, ustawienie nóg względem deski lub krawędzi schodów.
2. **Gdzie celować (Crosshair / Aim)**:
   - Widok z perspektywy pierwszej osoby z wyciągniętym granatem dymnym w dłoni i celownikiem precyzyjnie wycelowanym w punkt odniesienia (np. antena, róg dachu, plama na ścianie).
3. **Jak ląduje (Landing spot)**:
   - Zrzut pokazujący w pełni rozpostartą chmurę dymu i obszar, który został zasłonięty przed okiem rywala.

> ⚠️ **ŚCIŚLE PRZESTRZEGANA ZASADA**:  
> Jeżeli nie masz jeszcze zrzutu dla danego etapu (np. nie zrobiłeś screena lądowania), **nigdy nie wstawiaj fałszywych lub niesprawdzonych grafik**. W pole to wstaw ścieżkę do czarnego tła: `assets/images/black_placeholder.png`. Aplikacja automatycznie wyświetli informację o braku zdjęcia i poprosi o jego uzupełnienie.

### Gdzie zapisać pliki graficzne?
Zapisz pliki w folderze `mapy/` lub `assets/images/lineups/` z czytelną nazwą, np.:
- `mapy/mirage-window-aim.png`
- `mapy/mirage-window-standing.png`
- `mapy/mirage-window-landing.png`

---

## 🎯 Krok 2: Wyznaczenie Współrzędnych na Radarze (`X`, `Y`)

Współrzędne na radarze są wyrażane w **procentach od 0.0 do 100.0**:
- Punkt `(0, 0)`: lewy górny róg radaru.
- Punkt `(100, 100)`: prawy dolny róg radaru.
- Punkt `(50, 50)`: idealny środek mapy.

```
(0, 0) ------------------------- (100, 0)
  |                                 |
  |        startX, startY (Rzut)    |
  |             ●                   |
  |              \                  |
  |               ▼                 |
  |         endX, endY (Wybuch)     |
  |                                 |
(0, 100) ----------------------- (100, 100)
```

- `startX`, `startY`: miejsce rzutu (pozycja gracza na radarze).
- `endX`, `endY`: miejsce wybuchu smoke'a (lądowanie).

---

## 🛠️ Krok 3: Dodanie Lineupu do Aplikacji

Możesz dodać lineup na jeden z trzech sposobów:

### Metoda A: Przez Interfejs Aplikacji (Formularz w Przeglądarce)
1. Uruchom aplikację (`start_server.bat` lub otwórz `index.html`).
2. W prawym górnym rogu upewnij się, że masz wybraną rolę **USER** lub **ADMIN**.
3. Kliknij na interesującą Cię mapę, aby przejść do radaru.
4. W prawym bocznym panelu kliknij zielony przycisk `[+ DODAJ NOWY LINEUP]`.
5. Wypełnij formularz:
   - Tytuł (np. *Mirage: Smoke na Window z T-Spawn*)
   - Strona: `T` lub `CT`
   - Strefa: `MID`, `A` lub `B`
   - Typ rzutu: `STAND`, `JUMPTHROW` lub `RUN_JUMPTHROW`
   - Współrzędne: `startX`, `startY` oraz `endX`, `endY`
   - Wgraj zrzuty ekranu lub pozostaw puste (automatycznie przypisze się czarny placeholder).
6. Kliknij `Zapisz Lineup`. Rzut od razu pojawi się na radarze!

---

### Metoda B: Na Stałe w Kodzie Źródłowym (`js/data/seedLineups.js`)
Dla domyślnych lineupów, które mają być od razu widoczne dla każdego po sklonowaniu repozytorium z GitHuba:

1. Otwórz plik `js/data/seedLineups.js`.
2. Dodaj nowy obiekt do tablicy `SEED_LINEUPS`:
   ```javascript
   {
     id: 101, // Unikalne ID
     mapId: 1, // ID mapy (1: Mirage, 2: Dust2, 3: Ancient, 4: Anubis, 5: Nuke, 6: Overpass, 7: Cache)
     userId: 1,
     title: 'Mirage: Smoke na Window z T-Roof',
     startX: 23.5,
     startY: 78.0,
     endX: 47.0,
     endY: 52.5,
     videoURL: '',
     crosshairImageUrl: 'mapy/mirage-window-aim.png',
     standingImageUrl: 'mapy/mirage-window-standing.png',
     landingImageUrl: BLACK_PLACEHOLDER, // Jeśli brak screena lądowania
     throwType: TrowType.JUMPTHROW,
     description: 'Kluczowy smoke odcinający okno na środku. Wykonaj jumpthrow zza kosza.',
     status: Status.APPROVED,
     side: 'T',
     site: 'MID',
     steps: [
       '1. Wciśnij się w narożnik przy koszu na T-Roof.',
       '2. Wyceluj w czubek anteny na budynku naprzeciwko.',
       '3. Użyj bindu Jumpthrow.'
     ],
     bindRecommendation: 'bind "c" "+jump; -attack; -attack2"'
   }
   ```
3. Zbuduj plik bundle poleceniem:
   ```bash
   node scripts/build-bundle.js
   ```

---

### Metoda C: Bezpośrednio w Bazie Danych SQL
Gdy podłączona jest baza PostgreSQL/MySQL:
```sql
INSERT INTO lineups (
    map_id, user_id, title, start_x, start_y, end_x, end_y,
    crosshair_image_url, standing_image_url, landing_image_url,
    throw_type, description, status, side, site
) VALUES (
    1, 1, 'Mirage: Smoke na Window', 23.50, 78.00, 47.00, 52.50,
    'mapy/mirage-window-aim.png', 'mapy/mirage-window-standing.png', 'assets/images/black_placeholder.png',
    1, 'Kluczowy smoke na Window.', 1, 'T', 'MID'
);
```

---

## 🔍 Krok 4: Weryfikacja na Radarze

Po dodaniu lineupu sprawdź:
1. Czy strzałka startuje w miejscu pozycji gracza i wskazuje na punkt lądowania.
2. Czy strzałka ma właściwy kolor (pomarańczowy dla T, błękitny dla CT).
3. Czy kliknięcie w pin otwiera modal z 3 zakładkami i poprawnymi zrzutami z gry.

## Dokładne pozycje z gry (getpos)

1. Admin raz kalibruje mapę: na radarze przycisk 📐 → w grze stań w znanym miejscu, wpisz `getpos`, wklej linię, kliknij to samo miejsce na mapie. Powtórz 3-4 razy w odległych punktach, sprawdź „Średni błąd” (cel: poniżej 0,5%), kliknij „Zapisz”. „Kopiuj JSON” daje wartości do tabeli `map_calibration`.
2. Dodając lineup, wklej `getpos` ze stania w miejscu rzutu oraz `getpos` ze środka dymu. Pozycje policzą się same, z podglądem i ostrzeżeniem, gdy punkt wypada poza mapą.
3. W szczegółach lineupu przycisk „Teleport na pozycję” kopiuje `setpos ...;setang ...` (serwer treningowy z `sv_cheats 1`).
Migracja bazy: `database/migracja_wspolrzedne_mysql.sql`. Kalibracja jest na razie w localStorage przeglądarki.
