/**
 * Serwis zarządzania danymi (Storage & Database Adapter)
 * 
 * Zapewnia pełną obsługę:
 * 1. Kont użytkowników (Rejestracja, Logowanie, Wylogowanie, Sesja).
 * 2. Zapisywania, pobierania i usuwania lineupów smoke'ów.
 * 3. Hybrydowego działania:
 *    - Jeśli backend API jest uruchomiony na http://localhost:3000/api -> łączy się z bazą danych (SQLite / PostgreSQL).
 *    - Jeśli backend nie jest jeszcze podpięty przez zespół -> działa w 100% lokalnie w pamięci przeglądarki (localStorage).
 */

import { Lineup } from '../models/Lineup.js?v=20261119_01';
import { Mapa } from '../models/Mapa.js?v=20261119_01';
import { User } from '../models/User.js?v=20261119_01';
import { Role, Status } from '../models/enums.js?v=20261119_01';
import { SEED_LINEUPS } from '../data/seedLineups.js?v=20261119_01';

// Konfiguracja połączenia z backendem (ustawiana automatycznie w StorageService.init())
export const CONFIG = {
  USE_REMOTE_API: false,   // true = dane z bazy SQL przez backend, false = tryb lokalny (localStorage)
  API_BASE_URL: null       // wykrywany automatycznie: '/api' (serwer :8000) lub 'http://localhost:3000/api'
};

const STORAGE_KEY_CUSTOM_LINEUPS = 'cs2_custom_lineups';
const STORAGE_KEY_CURRENT_USER = 'cs2_session_user';
const STORAGE_KEY_AUTH_TOKEN = 'cs2_session_token';
const STORAGE_KEY_USERS_DB = 'cs2_users_database';
const STORAGE_KEY_DELETED = 'cs2_deleted_lineup_ids';

// Konta demonstracyjne używane TYLKO w trybie lokalnym (bez backendu).
// Z backendem konta pochodzą z bazy danych (tabela users).
const SEED_USERS = [
  { id: 1, email: 'admin@cs2lineups.local', nickname: 'CS2_Admin', password: 'admin123', role: Role.ADMIN, createdAt: '2026-11-01T12:00:00.000Z' },
  { id: 2, email: 'player@cs2lineups.local', nickname: 'CS2_Player', password: 'player123', role: Role.USER, createdAt: '2026-11-05T14:30:00.000Z' }
];

function jsonOrEmpty(res) {
  return res.json().catch(() => ({}));
}

export class StorageService {
  // =========================================================================
  // INICJALIZACJA I WYKRYWANIE BACKENDU
  // =========================================================================
  /**
   * Wykrywa działający backend (baza SQL) i przywraca sesję użytkownika.
   * Wywołaj raz na starcie aplikacji (await StorageService.init()).
   * @returns {Promise<{remote: boolean, dbType: string|null}>}
   */
  static async init() {
    const candidates = [];
    if (location.protocol === 'http:' || location.protocol === 'https:') candidates.push('/api');
    candidates.push('http://localhost:3000/api');

    CONFIG.USE_REMOTE_API = false;
    CONFIG.API_BASE_URL = null;
    let dbType = null;

    for (const base of candidates) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(`${base}/health`, { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await jsonOrEmpty(res);
        if (data && data.status === 'OK') {
          CONFIG.USE_REMOTE_API = true;
          CONFIG.API_BASE_URL = base;
          dbType = data.type || 'SQL';
          break;
        }
      } catch (e) { /* próbujemy kolejny adres */ }
    }

    // W trybie z bazą dane lineupów NIE są dublowane w localStorage
    Lineup.persistLocally = !CONFIG.USE_REMOTE_API;

    if (CONFIG.USE_REMOTE_API) {
      await this.restoreSession();
    } else {
      this.initUsersDb();
    }
    console.log(CONFIG.USE_REMOTE_API
      ? `[StorageService] Połączono z bazą danych (${dbType}) przez ${CONFIG.API_BASE_URL}`
      : '[StorageService] Backend niedostępny - tryb lokalny (localStorage).');
    return { remote: CONFIG.USE_REMOTE_API, dbType };
  }

  static get isRemote() {
    return CONFIG.USE_REMOTE_API;
  }

  static getToken() {
    try { return localStorage.getItem(STORAGE_KEY_AUTH_TOKEN); } catch (e) { return null; }
  }

  /**
   * Wykonuje zapytanie do backendu z tokenem sesji.
   * @returns {Promise<{ok: boolean, status: number, data: any}>} (rzuca wyjątek przy braku połączenia)
   */
  static async api(method, path, body) {
    const headers = {};
    const token = this.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    const data = await jsonOrEmpty(res);
    return { ok: res.ok, status: res.status, data };
  }

  static networkError() {
    return { success: false, error: 'Brak połączenia z serwerem (backend). Uruchom start_server.bat i odśwież stronę.' };
  }

  /**
   * Sprawdza zapisany token w bazie. Nieważny / wygasły token = wylogowanie.
   */
  static async restoreSession() {
    const token = this.getToken();
    if (!token) { this.setCurrentUser(null); return null; }
    try {
      const r = await this.api('GET', '/auth/me');
      if (r.ok && r.data.user) {
        const user = new User(r.data.user);
        this.setCurrentUser(user, true);
        return user;
      }
      if (r.status === 401) this.setCurrentUser(null);
    } catch (e) { /* backend chwilowo niedostępny - zachowaj sesję */ }
    return this.getCurrentUser();
  }

  // =========================================================================
  // UŻYTKOWNICY LOKALNI (tylko tryb offline)
  // =========================================================================
  static initUsersDb() {
    try {
      if (!localStorage.getItem(STORAGE_KEY_USERS_DB)) {
        localStorage.setItem(STORAGE_KEY_USERS_DB, JSON.stringify(SEED_USERS));
      }
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }
  }

  static getAllUsers() {
    this.initUsersDb();
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_USERS_DB) || '[]');
    } catch (e) {
      return SEED_USERS;
    }
  }

  static saveAllUsers(users) {
    try { localStorage.setItem(STORAGE_KEY_USERS_DB, JSON.stringify(users)); } catch (e) {}
  }

  // =========================================================================
  // SESJA
  // =========================================================================
  /**
   * Aktualnie zalogowany użytkownik lub null (Gość). Brak automatycznego logowania na admina.
   * @returns {User|null}
   */
  static getCurrentUser() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_CURRENT_USER);
      if (stored && this.getToken()) return new User(JSON.parse(stored));
    } catch (e) {
      console.warn('Błąd odczytu sesji użytkownika:', e);
    }
    return null;
  }

  static setCurrentUser(user) {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify({
          id: user.id, email: user.email, nickname: user.nickname, role: user.role
        }));
      } else {
        localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
        localStorage.removeItem(STORAGE_KEY_AUTH_TOKEN);
      }
    } catch (e) {}
  }

  static async login(email, password) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();
    if (!cleanEmail || !cleanPass) return { success: false, error: 'Podaj adres e-mail oraz hasło.' };

    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('POST', '/auth/login', { email: cleanEmail, password: cleanPass });
        if (r.ok && r.data.success) {
          localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, r.data.token);
          const userObj = new User(r.data.user);
          this.setCurrentUser(userObj);
          return { success: true, user: userObj };
        }
        return { success: false, error: r.data.error || 'Nieprawidłowe dane logowania.' };
      } catch (err) {
        return this.networkError();
      }
    }

    const found = this.getAllUsers().find(u => u.email.toLowerCase() === cleanEmail && u.password === cleanPass);
    if (!found) return { success: false, error: 'Nieprawidłowy e-mail lub hasło.' };
    const userObj = new User({ id: found.id, email: found.email, nickname: found.nickname, role: found.role });
    localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, 'token_local_' + Date.now());
    this.setCurrentUser(userObj);
    return { success: true, user: userObj };
  }

  static async register({ email, password, nickname }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();
    const cleanNick = (nickname || '').trim() || cleanEmail.split('@')[0];

    if (!cleanEmail || !cleanPass) return { success: false, error: 'E-mail oraz hasło są wymagane.' };
    if (cleanPass.length < 4) return { success: false, error: 'Hasło musi mieć co najmniej 4 znaki.' };

    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('POST', '/auth/register', { email: cleanEmail, password: cleanPass, nickname: cleanNick });
        if (r.ok && r.data.success) {
          localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, r.data.token);
          const userObj = new User(r.data.user);
          this.setCurrentUser(userObj);
          return { success: true, user: userObj };
        }
        return { success: false, error: r.data.error || 'Błąd rejestracji konta.' };
      } catch (err) {
        return this.networkError();
      }
    }

    const users = this.getAllUsers();
    if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: 'Użytkownik o takim adresie e-mail już istnieje!' };
    }
    const record = { id: Date.now(), email: cleanEmail, nickname: cleanNick, password: cleanPass, role: Role.USER, createdAt: new Date().toISOString() };
    users.push(record);
    this.saveAllUsers(users);
    const userObj = new User(record);
    localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, 'token_local_' + Date.now());
    this.setCurrentUser(userObj);
    return { success: true, user: userObj };
  }

  static async logout() {
    if (CONFIG.USE_REMOTE_API && this.getToken()) {
      try { await this.api('POST', '/auth/logout'); } catch (e) {}
    }
    this.setCurrentUser(null);
  }

  // =========================================================================
  // ZARZĄDZANIE UŻYTKOWNIKAMI (panel Administratora)
  // =========================================================================
  /** @returns {Promise<{success: boolean, users?: Array, error?: string}>} */
  static async listUsers() {
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('GET', '/users');
        return r.ok ? { success: true, users: r.data } : { success: false, error: r.data.error || 'Błąd pobierania użytkowników.' };
      } catch (e) { return this.networkError(); }
    }
    const lineups = (await this.loadLineups());
    const users = this.getAllUsers().map(u => ({
      id: u.id, email: u.email, nickname: u.nickname, role: u.role, createdAt: u.createdAt,
      lineupsCount: lineups.filter(l => l.userId === u.id).length
    }));
    return { success: true, users };
  }

  static async createUser({ email, password, nickname, role }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) return { success: false, error: 'E-mail i hasło są wymagane.' };
    if (String(password).length < 4) return { success: false, error: 'Hasło musi mieć co najmniej 4 znaki.' };
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('POST', '/users', { email: cleanEmail, password, nickname, role });
        return r.ok ? { success: true, user: r.data } : { success: false, error: r.data.error || 'Nie udało się utworzyć konta.' };
      } catch (e) { return this.networkError(); }
    }
    const users = this.getAllUsers();
    if (users.some(u => u.email.toLowerCase() === cleanEmail)) return { success: false, error: 'Użytkownik o takim e-mailu już istnieje.' };
    const rec = { id: Date.now(), email: cleanEmail, nickname: (nickname || '').trim() || cleanEmail.split('@')[0], password, role: Number(role) === Role.ADMIN ? Role.ADMIN : Role.USER, createdAt: new Date().toISOString() };
    users.push(rec);
    this.saveAllUsers(users);
    return { success: true, user: rec };
  }

  /** @param {number} id @param {{nickname?: string, email?: string, role?: number, password?: string}} fields */
  static async updateUser(id, fields) {
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('PUT', `/users/${id}`, fields);
        return r.ok ? { success: true, user: r.data } : { success: false, error: r.data.error || 'Nie udało się zapisać zmian.' };
      } catch (e) { return this.networkError(); }
    }
    const users = this.getAllUsers();
    const u = users.find(x => x.id === Number(id));
    if (!u) return { success: false, error: 'Nie znaleziono użytkownika.' };
    if (fields.role !== undefined && Number(fields.role) !== Role.ADMIN && u.role === Role.ADMIN && users.filter(x => x.role === Role.ADMIN).length <= 1) {
      return { success: false, error: 'Nie można odebrać uprawnień ostatniemu administratorowi.' };
    }
    if (fields.nickname !== undefined) u.nickname = String(fields.nickname).trim() || u.nickname;
    if (fields.role !== undefined) u.role = Number(fields.role);
    if (fields.password) u.password = fields.password;
    this.saveAllUsers(users);
    return { success: true, user: u };
  }

  static async deleteUser(id) {
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('DELETE', `/users/${id}`);
        return r.ok ? { success: true } : { success: false, error: r.data.error || 'Nie udało się usunąć użytkownika.' };
      } catch (e) { return this.networkError(); }
    }
    const users = this.getAllUsers();
    const u = users.find(x => x.id === Number(id));
    if (!u) return { success: false, error: 'Nie znaleziono użytkownika.' };
    if (u.role === Role.ADMIN && users.filter(x => x.role === Role.ADMIN).length <= 1) {
      return { success: false, error: 'Nie można usunąć ostatniego administratora.' };
    }
    this.saveAllUsers(users.filter(x => x.id !== Number(id)));
    return { success: true };
  }

  // =========================================================================
  // LINEUPY
  // =========================================================================
  static async loadLineups() {
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('GET', '/lineups');
        if (!r.ok) throw new Error(r.data.error || 'Błąd pobierania lineupów');
        return r.data.map(item => new Lineup(item));
      } catch (err) {
        console.warn('Błąd połączenia z backendem API, używam danych lokalnych:', err);
      }
    }
    return this.loadLocalLineups();
  }

  static loadLocalLineups() {
    let customLineups = [];
    try {
      const stored = localStorage.getItem(STORAGE_KEY_CUSTOM_LINEUPS);
      if (stored) customLineups = JSON.parse(stored).map(item => new Lineup(item));
    } catch (e) {
      console.warn('Nie udało się odczytać z localStorage:', e);
    }
    const allSeeds = SEED_LINEUPS.map(item => new Lineup(item));
    const customMap = new Map(customLineups.map(l => [l.id, l]));
    const merged = allSeeds.map(seed => customMap.get(seed.id) || seed);
    customLineups.forEach(custom => {
      if (!allSeeds.some(s => s.id === custom.id)) merged.push(custom);
    });
    try {
      const deletedIds = JSON.parse(localStorage.getItem(STORAGE_KEY_DELETED) || '[]');
      return merged.filter(l => !deletedIds.includes(l.id));
    } catch (e) {
      return merged;
    }
  }

  static saveLocalLineup(lineup) {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_CUSTOM_LINEUPS) || '[]');
      const index = stored.findIndex(l => l.id === lineup.id);
      if (index >= 0) stored[index] = lineup; else stored.push(lineup);
      localStorage.setItem(STORAGE_KEY_CUSTOM_LINEUPS, JSON.stringify(stored));
      const deletedIds = JSON.parse(localStorage.getItem(STORAGE_KEY_DELETED) || '[]');
      localStorage.setItem(STORAGE_KEY_DELETED, JSON.stringify(deletedIds.filter(id => id !== lineup.id)));
      return true;
    } catch (e) {
      console.error('Błąd zapisu w localStorage:', e);
      return false;
    }
  }

  /**
   * Tworzy nowy lineup. Z backendem status (PENDING/APPROVED) i autora ustala serwer.
   * @param {Lineup} lineup
   * @returns {Promise<{success: boolean, lineup?: Lineup, error?: string}>}
   */
  static async createLineup(lineup) {
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('POST', '/lineups', lineup);
        if (r.ok) return { success: true, lineup: new Lineup(r.data) };
        if (r.status === 401) { this.setCurrentUser(null); return { success: false, error: 'Sesja wygasła. Zaloguj się ponownie.', sessionExpired: true }; }
        return { success: false, error: r.data.error || 'Nie udało się zapisać lineupu w bazie.' };
      } catch (e) { return this.networkError(); }
    }
    return this.saveLocalLineup(lineup)
      ? { success: true, lineup }
      : { success: false, error: 'Nie udało się zapisać lineupu w pamięci przeglądarki (brak miejsca?).' };
  }

  /**
   * Aktualizuje wybrane pola lineupu (status tylko Admin; obrazy/tytuł/opis - Admin lub autor).
   * @param {Lineup} lineup aktualny obiekt (używany w trybie lokalnym)
   * @param {Object} fields pola do zmiany, np. { status: 1 } lub { landingImageUrl: '...' }
   * @returns {Promise<{success: boolean, lineup?: Lineup, error?: string}>}
   */
  static async updateLineup(lineup, fields) {
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('PUT', `/lineups/${lineup.id}`, fields);
        if (r.ok) return { success: true, lineup: new Lineup(r.data) };
        if (r.status === 401) { this.setCurrentUser(null); return { success: false, error: 'Sesja wygasła. Zaloguj się ponownie.', sessionExpired: true }; }
        return { success: false, error: r.data.error || 'Nie udało się zapisać zmian.' };
      } catch (e) { return this.networkError(); }
    }
    Object.assign(lineup, fields);
    return this.saveLocalLineup(lineup) ? { success: true, lineup } : { success: false, error: 'Błąd zapisu lokalnego.' };
  }

  static setLineupStatus(lineup, status) {
    return this.updateLineup(lineup, { status: Number(status) });
  }

  /** @returns {Promise<{success: boolean, error?: string}>} */
  static async deleteLineup(id) {
    const numId = Number(id);
    if (CONFIG.USE_REMOTE_API) {
      try {
        const r = await this.api('DELETE', `/lineups/${numId}`);
        if (r.ok) return { success: true };
        return { success: false, error: r.data.error || 'Nie udało się usunąć lineupu.' };
      } catch (e) { return this.networkError(); }
    }
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_CUSTOM_LINEUPS) || '[]');
      localStorage.setItem(STORAGE_KEY_CUSTOM_LINEUPS, JSON.stringify(stored.filter(l => l.id !== numId)));
      const deletedIds = JSON.parse(localStorage.getItem(STORAGE_KEY_DELETED) || '[]');
      if (!deletedIds.includes(numId)) { deletedIds.push(numId); localStorage.setItem(STORAGE_KEY_DELETED, JSON.stringify(deletedIds)); }
      return { success: true };
    } catch (e) {
      return { success: false, error: 'Błąd usuwania z pamięci przeglądarki.' };
    }
  }

  static getMaps() {
    return Mapa.getRadars();
  }
}
