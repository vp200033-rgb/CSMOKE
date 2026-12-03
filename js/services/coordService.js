/**
 * CoordService - współrzędne świata CS2 <-> pozycja na obrazku radaru (w procentach 0-100).
 *
 * 1) parseGetpos(): wyciąga x y z oraz pitch/yaw z linii wklejonej z konsoli gry (komenda getpos).
 * 2) fitCalibration(): z min. 2 punktów (współrzędne gry + kliknięte miejsce na obrazku)
 *    liczy przeliczenie metodą najmniejszych kwadratów:
 *        px% = ax * wx + bx
 *        py% = ay * wy + by          (ay jest ujemne, bo oś Y w grze rośnie "w górę", a na obrazku "w dół")
 * 3) Kalibracje są zapisywane w localStorage (klucz cs2_map_calibration) i można je wyeksportować jako JSON,
 *    żeby zespół od bazy mógł je trzymać w tabeli map_calibration.
 */

const CALIBRATION_STORAGE_KEY = 'cs2_map_calibration';

export class CoordService {
  /**
   * Parsuje linię z getpos, np. "setpos 123.4 -567.8 12.0;setang 10.2 85.3 0.0".
   * Akceptuje też setpos_exact oraz samo "x y z" (wtedy bez kątów).
   * @param {string} text
   * @returns {{x:number,y:number,z:number,pitch:number|null,yaw:number|null}|null}
   */
  static parseGetpos(text) {
    if (!text || typeof text !== 'string') return null;
    const num = '(-?\\d+(?:\\.\\d+)?)';
    const posMatch = text.match(new RegExp(`setpos(?:_exact)?\\s+${num}\\s+${num}\\s+${num}`, 'i'));
    let x, y, z;
    if (posMatch) {
      [x, y, z] = [posMatch[1], posMatch[2], posMatch[3]].map(Number);
    } else {
      const plain = text.trim().match(new RegExp(`^${num}[\\s,;]+${num}[\\s,;]+${num}$`));
      if (!plain) return null;
      [x, y, z] = [plain[1], plain[2], plain[3]].map(Number);
    }
    const angMatch = text.match(new RegExp(`setang(?:_exact)?\\s+${num}\\s+${num}`, 'i'));
    const pitch = angMatch ? Number(angMatch[1]) : null;
    const yaw = angMatch ? Number(angMatch[2]) : null;
    if (![x, y, z].every(Number.isFinite)) return null;
    return { x, y, z, pitch, yaw };
  }

  /** Dopasowanie prostej y = a*x + b metodą najmniejszych kwadratów (min. 2 punkty). */
  static _fitLine(xs, ys) {
    const n = xs.length;
    const mx = xs.reduce((s, v) => s + v, 0) / n;
    const my = ys.reduce((s, v) => s + v, 0) / n;
    let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      sxx += (xs[i] - mx) ** 2;
      sxy += (xs[i] - mx) * (ys[i] - my);
    }
    if (sxx === 0) return null; // wszystkie punkty w tej samej współrzędnej - nie da się policzyć skali
    const a = sxy / sxx;
    return { a, b: my - a * mx };
  }

  /**
   * @param {{wx:number,wy:number,px:number,py:number}[]} points px/py w procentach obrazka
   * @returns {{ax:number,bx:number,ay:number,by:number,rms:number,count:number}|{error:string}}
   */
  static fitCalibration(points) {
    if (!Array.isArray(points) || points.length < 2) {
      return { error: 'Potrzebne są co najmniej 2 punkty (najlepiej 3-4, daleko od siebie).' };
    }
    const fx = this._fitLine(points.map(p => p.wx), points.map(p => p.px));
    const fy = this._fitLine(points.map(p => p.wy), points.map(p => p.py));
    if (!fx || !fy) {
      return { error: 'Punkty muszą się różnić zarówno w osi X, jak i Y (np. jeden z lewej-góry, drugi z prawej-dołu).' };
    }
    const cal = { ax: fx.a, bx: fx.b, ay: fy.a, by: fy.b, count: points.length };
    let sq = 0;
    points.forEach(p => {
      const q = this.worldToPercent(cal, p.wx, p.wy);
      sq += (q.px - p.px) ** 2 + (q.py - p.py) ** 2;
    });
    cal.rms = Math.sqrt(sq / points.length);
    if (cal.ax <= 0 || cal.ay >= 0) {
      return { error: 'Wynik wygląda na odwrócony (X powinno rosnąć w prawo, Y w górę). Sprawdź, czy kliknąłeś te same miejsca, które wkleiłeś z getpos.' };
    }
    return cal;
  }

  /** Przelicza współrzędne gry na procenty obrazka. */
  static worldToPercent(cal, wx, wy) {
    return { px: cal.ax * wx + cal.bx, py: cal.ay * wy + cal.by };
  }

  /** Procenty obrazka -> współrzędne gry (przydatne do podglądu / debugowania). */
  static percentToWorld(cal, px, py) {
    return { wx: (px - cal.bx) / cal.ax, wy: (py - cal.by) / cal.ay };
  }

  /** Czy punkt mieści się w obrazie (z lekkim marginesem na błąd kalibracji). */
  static isInsideMap(px, py, margin = 0) {
    return px >= -margin && px <= 100 + margin && py >= -margin && py <= 100 + margin;
  }

  /** Tekst do wklejenia w konsoli serwera treningowego (sv_cheats 1): teleport na pozycję i kierunek rzutu. */
  static buildSetpos(lineup) {
    if (lineup.startWx == null || lineup.startWy == null || lineup.startWz == null) return '';
    const pos = `setpos ${lineup.startWx} ${lineup.startWy} ${lineup.startWz}`;
    if (lineup.startPitch == null || lineup.startYaw == null) return pos;
    return `${pos};setang ${lineup.startPitch} ${lineup.startYaw} 0`;
  }

  // ---- zapis kalibracji (lokalnie; docelowo tabela map_calibration w bazie zespołu) ----
  static loadCalibrations() {
    try { return JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  static getCalibration(mapId) {
    const cal = this.loadCalibrations()[mapId];
    return cal && Number.isFinite(cal.ax) && Number.isFinite(cal.ay) ? cal : null;
  }

  static saveCalibration(mapId, cal) {
    const all = this.loadCalibrations();
    all[mapId] = cal;
    try { localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(all)); return true; }
    catch (e) { return false; }
  }

  static clearCalibration(mapId) {
    const all = this.loadCalibrations();
    delete all[mapId];
    try { localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(all)); } catch (e) {}
  }
}
