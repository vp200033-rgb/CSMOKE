/**
 * Serwis zarządzania danymi (Storage & Database Adapter)
 * Łączy się z backendem Node.js + SQLite (/api).
 */

import { Lineup } from '../models/Lineup.js?v=20261119_01';
import { Mapa } from '../models/Mapa.js?v=20261119_01';
import { User } from '../models/User.js?v=20261119_01';

export const CONFIG = {
  USE_REMOTE_API: true,
  API_BASE_URL: '/api'
};

const STORAGE_KEY_CURRENT_USER = 'cs2_session_user';
const STORAGE_KEY_AUTH_TOKEN = 'cs2_session_token';

export class StorageService {
  static getAuthHeaders(extra = {}) {
    const headers = { ...extra };
    try {
      const token = localStorage.getItem(STORAGE_KEY_AUTH_TOKEN);
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch (e) {}
    return headers;
  }

  /**
   * Pobiera aktualnie zalogowanego użytkownika z localStorage (synchronicznie) lub null (Gość)
   * @returns {User|null}
   */
  static getCurrentUser() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_CURRENT_USER);
      if (stored) {
        return new User(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Błąd odczytu sesji użytkownika:', e);
    }
    return null;
  }

  /**
   * Weryfikuje sesję z serwerem (/api/auth/me)
   * @returns {Promise<User|null>}
   */
  static async fetchCurrentUser() {
    if (!CONFIG.USE_REMOTE_API) return this.getCurrentUser();
    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/auth/me`, {
        headers: this.getAuthHeaders(),
        credentials: 'same-origin'
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          const userObj = new User(data.user);
          this.setCurrentUser(userObj);
          return userObj;
        } else {
          this.setCurrentUser(null);
          return null;
        }
      }
    } catch (e) {
      console.warn('[StorageService] Nie udało się zweryfikować sesji:', e);
    }
    return null;
  }

  static setCurrentUser(user) {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify({
          id: user.id,
          email: user.email,
          nickname: user.nickname,
          role: user.role
        }));
      } else {
        localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
        localStorage.removeItem(STORAGE_KEY_AUTH_TOKEN);
      }
    } catch (e) {}
  }

  static async login(email, password) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = password || '';

    if (!cleanEmail || !cleanPass) {
      return { success: false, error: 'Podaj adres e-mail oraz hasło.' };
    }

    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: cleanEmail, password: cleanPass })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const userObj = new User(data.user);
        try { if (data.token) localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, data.token); } catch {}
        this.setCurrentUser(userObj);
        return { success: true, user: userObj };
      }
      return { success: false, error: data.error || 'Nieprawidłowy e-mail lub hasło.' };
    } catch (err) {
      return { success: false, error: 'Brak połączenia z serwerem bazy danych.' };
    }
  }

  static async register({ email, password, nickname }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = password || '';
    const cleanNick = (nickname || '').trim();
    if (!cleanNick) return { success: false, error: 'Wpisz nick gracza.' };

    if (!cleanEmail || !cleanPass) {
      return { success: false, error: 'E-mail oraz hasło są wymagane.' };
    }
    if (cleanPass.length < 4) {
      return { success: false, error: 'Hasło musi mieć co najmniej 4 znaki.' };
    }

    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: cleanEmail, password: cleanPass, nickname: cleanNick })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const userObj = new User(data.user);
        try { if (data.token) localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, data.token); } catch {}
        this.setCurrentUser(userObj);
        return { success: true, user: userObj };
      }
      return { success: false, error: data.error || 'Błąd rejestracji konta.' };
    } catch (err) {
      return { success: false, error: 'Brak połączenia z serwerem bazy danych.' };
    }
  }

  static async logout() {
    const res = await fetch(`${CONFIG.API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      credentials: 'same-origin'
    });
    if (!res.ok) throw new Error('Nie udało się wylogować.');
    this.setCurrentUser(null);
  }

  static async loadMaps() {
    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/maps`, { credentials: 'same-origin' });
      if (res.ok) {
        const rows = await res.json();
        return rows.map(m => new Mapa(m));
      }
    } catch (e) {}
    return Mapa.getRadars();
  }

  static getMaps() {
    return Mapa.getRadars();
  }

  static async loadLineups() {
    try {
      const response = await fetch(`${CONFIG.API_BASE_URL}/lineups`, {
        headers: this.getAuthHeaders(),
        credentials: 'same-origin'
      });
      if (!response.ok) throw new Error('Błąd sieci podczas pobierania lineupów');
      const remoteData = await response.json();
      return remoteData.map(item => new Lineup(item));
    } catch (err) {
      console.warn('Błąd połączenia z backendem API:', err);
      alert('Nie udało się pobrać lineupów. Sprawdź, czy serwer start.bat działa, i odśwież stronę.');
      return [];
    }
  }

  static async changeLineup(path, method, payload) {
    const res = await fetch(`${CONFIG.API_BASE_URL}/lineups${path}`, {
      method,
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Nie udało się zapisać zmian.');
    return data;
  }

  static async persistLineup(lineup, isNew = false) {
    const saved = isNew
      ? await this.changeLineup('', 'POST', lineup)
      : await this.changeLineup('/' + lineup.id, 'PUT', lineup);
    return new Lineup(saved);
  }

  static verifyLineup(id, status) {
    return this.changeLineup('/' + id + '/verify', 'POST', { status });
  }

  static deleteLineup(id) {
    return this.changeLineup('/' + id, 'DELETE');
  }

  // --- ADMINISTRACJA UŻYTKOWNIKAMI (ADMIN) ---
  static async getUsersRemote() {
    const res = await fetch(`${CONFIG.API_BASE_URL}/users`, {
      headers: this.getAuthHeaders(),
      credentials: 'same-origin'
    });
    if (!res.ok) throw new Error('Brak uprawnień lub błąd serwera');
    return await res.json();
  }

  static async createUserRemote(payload) {
    const res = await fetch(`${CONFIG.API_BASE_URL}/users`, {
      method: 'POST',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Nie udało się utworzyć użytkownika');
    return data;
  }

  static async updateUserRoleRemote(id, role) {
    const res = await fetch(`${CONFIG.API_BASE_URL}/users/${Number(id)}`, {
      method: 'PUT',
      headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'same-origin',
      body: JSON.stringify({ role: Number(role) })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Nie udało się zmienić roli');
    return data;
  }

  static async deleteUserRemote(id) {
    const res = await fetch(`${CONFIG.API_BASE_URL}/users/${Number(id)}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
      credentials: 'same-origin'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Nie udało się usunąć użytkownika');
    return data;
  }
}
