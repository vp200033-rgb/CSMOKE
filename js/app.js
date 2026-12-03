/**
 * GŁÓWNY KONTROLER APLIKACJI CS2 LINEUPS
 * Zgodny z diagramem UML (Lineup, Mapa, User, Lineup_Manager, TrowType, Status, Role)
 */

import { Lineup, BLACK_PLACEHOLDER } from './models/Lineup.js?v=20261119_02';
import { Mapa } from './models/Mapa.js?v=20261119_02';
import { User } from './models/User.js?v=20261119_02';
import { Lineup_Manager } from './models/LineupManager.js?v=20261119_02';
import { 
  TrowType, 
  Status, 
  Role, 
  ThrowTypeLabels, 
  StatusLabels, 
  RoleLabels 
} from './models/enums.js?v=20261119_02';
import { StorageService } from './services/storageService.js?v=20261119_02';
import { sound } from './services/audioService.js?v=20261119_02';
import { CoordService } from './services/coordService.js?v=20261203_01';

// Słownik grafik logo map (zgodnie z plikami _logo w folderze mapy)
export const MAP_LOGOS = Object.freeze({
  'de_mirage': 'mapy/mirage_logo.png',
  'de_dust2': 'mapy/dust2_logo.png',
  'de_ancient': 'mapy/ancient_logo.png',
  'de_anubis': 'mapy/anubis_logo.png',
  'de_nuke': 'mapy/nuke_logo.png',
  'de_overpass': 'mapy/overpass_logo.png',
  'de_cache': 'mapy/cache_logo.png',
  1: 'mapy/mirage_logo.png',
  2: 'mapy/dust2_logo.png',
  3: 'mapy/ancient_logo.png',
  4: 'mapy/anubis_logo.png',
  5: 'mapy/nuke_logo.png',
  6: 'mapy/overpass_logo.png',
  7: 'mapy/cache_logo.png'
});

export function getMapLogo(mapItem) {
  if (mapItem) {
    const rawName = (mapItem.name || '').toLowerCase();
    if (MAP_LOGOS[rawName]) return MAP_LOGOS[rawName];
    if (mapItem.id && MAP_LOGOS[mapItem.id]) return MAP_LOGOS[mapItem.id];
    if (mapItem.logoImageUrl) return mapItem.logoImageUrl;
    if (rawName) {
      const cleanName = rawName.replace('de_', '');
      return `mapy/${cleanName}_logo.png`;
    }
  }
  return 'mapy/dust2_logo.png';
}

// Zabezpieczenie przed wstrzyknięciem HTML (XSS) - treści wpisane przez użytkowników
export function esc(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

class CS2LineupApp {
  constructor() {
    this.maps = [];
    this.lineupManager = new Lineup_Manager();
    this.currentUser = null;
    this.currentMap = null;
    this.activeLineup = null;
    this.currentScreenTab = 'crosshair'; // 'crosshair' | 'landing'

    // Filtry radaru
    this.filters = {
      side: 'ALL',
      site: 'ALL',
      throwType: 'ALL'
    };

    // Stan przybliżenia radaru (Zoom & Pan)
    this.zoomState = {
      scale: 1,
      translateX: 0,
      translateY: 0,
      isPanning: false,
      startX: 0,
      startY: 0
    };

    // Stan interaktywnego wskazywania punktów na radarze
    this.pickingState = {
      active: false,
      step: 0, // 0: nieaktywny, 1: wybór pozycji startowej, 2: wybór lądowania
      startX: null,
      startY: null,
      endX: null,
      endY: null,
      startW: null, // współrzędne świata z getpos {x,y,z,pitch,yaw}
      endW: null,
      source: null  // 'getpos' | 'click' - skąd pochodzą procenty na radarze
    };

    // Stan kalibracji mapy (panel dla admina)
    this.calib = { active: false, points: [], pendingWorld: null, result: null };
  }

  async init() {
    // 0. Wykrycie backendu (baza SQL) i przywrócenie sesji z tokenu
    const conn = await StorageService.init();

    // 1. Inicjalizacja aktywnego użytkownika (null = Gość)
    this.currentUser = StorageService.getCurrentUser();
    this.renderUserAuthPanel();
    this.renderDbStatusBadge(conn);

    // 2. Pobranie map i lineupów
    this.maps = StorageService.getMaps();
    const loadedLineups = await StorageService.loadLineups();
    this.lineupManager = new Lineup_Manager(loadedLineups);

    // 3. Renderowanie widoku głównego CS2
    this.renderMapsGrid();
    this.populateAddLineupMapSelect();

    // 4. Podpięcie zdarzeń nawigacji i interakcji
    this.setupEventListeners();
    this.setupAuthModal();
    this.setupCoordTools();
    this.setupUsersPanel();

    console.log('CS2 Lineups zainicjalizowane pomyślnie. Załadowano map:', this.maps.length, 'lineupów:', loadedLineups.length);
  }

  // =========================================================================
  // NAWIGACJA & PRZEŁĄCZANIE WIDOKÓW
  // =========================================================================
  setupEventListeners() {
    // Nawigacja górnego paska
    const navButtons = document.querySelectorAll('.nav-tab-btn');
    navButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        sound.playSelect();
        const targetViewId = btn.getAttribute('data-target-view');
        this.switchView(targetViewId);
      });
      btn.addEventListener('mouseenter', () => sound.playHover());
    });

    // Logo powrót do strony głównej
    document.getElementById('navBrandLogo').addEventListener('click', () => {
      sound.playBack();
      this.switchView('main-menu-view');
    });

    // Przycisk powrotu z radaru do menu
    document.getElementById('backToMenuBtn').addEventListener('click', () => {
      sound.playBack();
      this.switchView('main-menu-view');
    });

    // Dźwięk interfejsu (Mute / Unmute)
    const audioBtn = document.getElementById('audioToggleBtn');
    const audioIcon = document.getElementById('audioIcon');
    audioBtn.addEventListener('click', () => {
      const isMuted = sound.toggleMute();
      audioIcon.textContent = isMuted ? '🔇' : '🔊';
      audioBtn.style.opacity = isMuted ? '0.6' : '1';
    });

    // Wyszukiwarka globalna w menu głównym
    const searchInput = document.getElementById('globalSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.handleGlobalSearch(e.target.value);
      });
    }

    // Filtry radaru
    this.setupFilterButtons('sideFilterGroup', 'data-side', (val) => {
      this.filters.side = val;
      this.renderRadarMarkers();
      this.renderSidebarList();
    });

    this.setupFilterButtons('siteFilterGroup', 'data-site', (val) => {
      this.filters.site = val;
      this.renderRadarMarkers();
      this.renderSidebarList();
    });

    this.setupFilterButtons('throwTypeFilterGroup', 'data-throw', (val) => {
      this.filters.throwType = val;
      this.renderRadarMarkers();
      this.renderSidebarList();
    });

    // Kontrolki powiększenia radaru
    document.getElementById('zoomInBtn').addEventListener('click', () => this.adjustZoom(0.2));
    document.getElementById('zoomOutBtn').addEventListener('click', () => this.adjustZoom(-0.2));
    document.getElementById('zoomResetBtn').addEventListener('click', () => this.resetZoom());

    // Obsługa przesuwania myszą radaru (Pan)
    const viewport = document.getElementById('radarViewport');
    viewport.addEventListener('mousedown', (e) => {
      if (e.target.closest('.radar-pin')) return;
      this.zoomState.isPanning = true;
      this.zoomState.startX = e.clientX - this.zoomState.translateX;
      this.zoomState.startY = e.clientY - this.zoomState.translateY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.zoomState.isPanning) return;
      this.zoomState.translateX = e.clientX - this.zoomState.startX;
      this.zoomState.translateY = e.clientY - this.zoomState.startY;
      this.updateRadarTransform();
    });

    window.addEventListener('mouseup', () => {
      this.zoomState.isPanning = false;
    });

    viewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      this.adjustZoom(delta);
    }, { passive: false });

    // Obsługa zamykania modali
    document.getElementById('closeDetailModalBtn').addEventListener('click', () => this.closeLineupModal());
    document.getElementById('closeAddModalBtn').addEventListener('click', () => this.closeAddLineupModal());
    document.getElementById('cancelAddLineupBtn').addEventListener('click', () => this.closeAddLineupModal());

    // Przycisk "Dodaj lineup" - weryfikuje czy użytkownik jest zalogowany
    document.getElementById('openAddLineupModalBtn').addEventListener('click', () => {
      sound.playSelect();
      if (!this.currentUser || this.currentUser.role === Role.GUEST) {
        this.openAuthModal('login', 'Musisz być zalogowany, aby dodać nowy lineup smoke\'a. Zaloguj się lub utwórz konto!');
        return;
      }
      this.openAddLineupModal();
    });

    // Kopiowanie bindu jumpthrow
    document.getElementById('copyBindBtn').addEventListener('click', () => {
      const code = document.getElementById('modalBindCode').innerText;
      navigator.clipboard.writeText(code).then(() => {
        const btn = document.getElementById('copyBindBtn');
        btn.innerText = 'SKOPIOWANO!';
        setTimeout(() => { btn.innerText = 'KOPIUJ'; }, 1500);
      });
    });

    // Obsługa zakładek zdjęć w modalu (1. Jak wycelować -> 2. Gdzie spada smoke)
    const screenTabs = document.querySelectorAll('.screen-tab-btn[data-screen-type]');
    screenTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        sound.playHover();
        const tabType = tab.getAttribute('data-screen-type');
        this.setScreenTab(tabType);
      });
    });

    // Przyciski Poprzedni / Następny krok w oknie zrzutów
    const stepOrder = ['crosshair', 'landing'];
    document.getElementById('prevStepBtn').addEventListener('click', () => {
      sound.playHover();
      const currentIdx = stepOrder.indexOf(this.currentScreenTab);
      if (currentIdx > 0) {
        this.setScreenTab(stepOrder[currentIdx - 1]);
      }
    });

    document.getElementById('nextStepBtn').addEventListener('click', () => {
      sound.playHover();
      const currentIdx = stepOrder.indexOf(this.currentScreenTab);
      if (currentIdx < stepOrder.length - 1) {
        this.setScreenTab(stepOrder[currentIdx + 1]);
      }
    });

    // Obsługa uploadu własnego zrzutu ekranu
    const dropzone = document.getElementById('uploadDropzone');
    const fileInput = document.getElementById('screenshotFileInput');
    dropzone.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        this.handleScreenshotUpload(e.target.files[0]);
      }
    });

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'var(--cs2-gold)';
    });

    dropzone.addEventListener('dragleave', () => {
      dropzone.style.borderColor = 'var(--cs2-border-light)';
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.style.borderColor = 'var(--cs2-border-light)';
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        this.handleScreenshotUpload(e.dataTransfer.files[0]);
      }
    });

    // Przyciski akcji Moderacji w modalu
    document.getElementById('modalApproveBtn').addEventListener('click', async () => {
      if (this.activeLineup && await this.changeLineupStatus(this.activeLineup, Status.APPROVED)) {
        sound.playSelect();
        this.renderLineupModal(this.activeLineup);
      }
    });

    document.getElementById('modalRejectBtn').addEventListener('click', async () => {
      if (this.activeLineup && await this.changeLineupStatus(this.activeLineup, Status.REJECTED)) {
        sound.playBack();
        this.renderLineupModal(this.activeLineup);
      }
    });

    // Przycisk usuwania lineupu w oknie szczegółów
    document.getElementById('modalDeleteBtn').addEventListener('click', async () => {
      if (!this.activeLineup) return;
      const title = this.activeLineup.title;
      const id = this.activeLineup.id;

      if (confirm(`Czy na pewno chcesz bezpowrotnie usunąć lineup:\n"${title}"?`)) {
        if (await this.removeLineup(id)) {
          sound.playBack();
          this.closeLineupModal();
          alert(`Lineup "${title}" został pomyślnie usunięty.`);
        }
      }
    });

    // Przycisk "Otwórz mapę i wskaż pozycje"
    const pickBtn = document.getElementById('pickCoordsOnRadarBtn');
    if (pickBtn) {
      pickBtn.addEventListener('click', () => {
        sound.playSelect();
        const mapSelect = document.getElementById('newLineupMapSelect');
        const selectedMapId = Number(mapSelect.value);
        const mapObj = this.maps.find(m => m.id === selectedMapId);
        
        if (mapObj && (!this.currentMap || this.currentMap.id !== mapObj.id)) {
          this.openMapRadar(mapObj);
        } else if (!this.currentMap) {
          if (this.maps.length > 0) this.openMapRadar(this.maps[0]);
        }

        // Ukryj modal i włącz tryb wskazywania
        document.getElementById('addLineupModal').classList.remove('active');
        this.pickingState.active = true;
        this.pickingState.step = 1;
        this.pickingState.startX = null;
        this.pickingState.startY = null;
        this.pickingState.endX = null;
        this.pickingState.endY = null;
        this.pickingState.source = null;

        const banner = document.getElementById('radarPickingBanner');
        const text = document.getElementById('radarPickingText');
        if (banner && text) {
          text.textContent = 'KROK 1/2: Kliknij gdzie gracz STOI przy rzucie (pozycja startowa)';
          banner.style.display = 'flex';
        }
      });
    }

    // Przycisk Anuluj wskazywanie
    const cancelPickBtn = document.getElementById('cancelPickingBtn');
    if (cancelPickBtn) {
      cancelPickBtn.addEventListener('click', () => {
        this.pickingState.active = false;
        this.pickingState.step = 0;
        const banner = document.getElementById('radarPickingBanner');
        if (banner) banner.style.display = 'none';
        document.getElementById('addLineupModal').classList.add('active');
        this.updateGetposPreview(); // przywraca pozycje policzone z getpos, jeśli były wklejone
      });
    }

    // Kliknięcie w radarStage podczas trybu wskazywania punktów rzutu
    const stage = document.getElementById('radarStage');
    if (stage) {
      stage.addEventListener('click', (e) => {
        if (!this.pickingState.active) return;
        e.stopPropagation();

        const rect = stage.getBoundingClientRect();
        const x = Math.min(Math.max(0, ((e.clientX - rect.left) / rect.width) * 100), 100);
        const y = Math.min(Math.max(0, ((e.clientY - rect.top) / rect.height) * 100), 100);
        const roundedX = Math.round(x * 10) / 10;
        const roundedY = Math.round(y * 10) / 10;

        if (this.pickingState.step === 1) {
          this.pickingState.startX = roundedX;
          this.pickingState.startY = roundedY;
          this.pickingState.step = 2;
          sound.playSelect();

          const text = document.getElementById('radarPickingText');
          if (text) {
            text.textContent = `✅ START: (${roundedX}%, ${roundedY}%) | KROK 2/2: Kliknij gdzie LĄDUJE smoke (cel)`;
          }
        } else if (this.pickingState.step === 2) {
          this.pickingState.endX = roundedX;
          this.pickingState.endY = roundedY;
          this.pickingState.source = 'click';
          this.pickingState.active = false;
          this.pickingState.step = 0;
          sound.playSmokeClick();

          const banner = document.getElementById('radarPickingBanner');
          if (banner) banner.style.display = 'none';

          // Zaktualizuj podgląd statusu współrzędnych w formularzu
          const statusText = document.getElementById('coordsStatusText');
          if (statusText) {
            statusText.innerHTML = `<span style="color:#2ecc71;font-weight:bold;">✅ Pozycje wybrane na mapie:</span><br>START (gracz): ${this.pickingState.startX}%, ${this.pickingState.startY}% &nbsp;|&nbsp; CEL (dym): ${roundedX}%, ${roundedY}%`;
          }

          // Odblokuj przycisk zapisu
          const submitBtn = document.getElementById('submitAddLineupBtn');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            submitBtn.style.cursor = 'pointer';
          }

          // Przywróć modal dodawania
          document.getElementById('addLineupModal').classList.add('active');
        }
      });
    }

    // Formularz dodawania nowego lineupu
    document.getElementById('addLineupForm').addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleAddNewLineup();
    });
  }

  setupFilterButtons(containerId, attrName, callback) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const buttons = container.querySelectorAll('.filter-btn');
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        sound.playSelect();
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const val = btn.getAttribute(attrName);
        callback(val);
      });
      btn.addEventListener('mouseenter', () => sound.playHover());
    });
  }

  // =========================================================================
  // SYSTEM AUTENTYKACJI I ZARZĄDZANIA KONTAMI (USER & ADMIN)
  // =========================================================================
  renderUserAuthPanel() {
    const container = document.getElementById('userAuthContainer');
    if (!container) return;
    container.innerHTML = '';

    if (this.currentUser && this.currentUser.role > Role.GUEST) {
      // Zalogowany gracz lub administrator
      const isAdmin = this.currentUser.isAdmin();
      const badgeText = isAdmin ? '👑 ADMIN (Pełny dostęp)' : '🎖️ GRACZ (USER)';

      const card = document.createElement('div');
      card.className = 'cs2-player-card';
      card.innerHTML = `
        <div class="player-avatar">${isAdmin ? '👑' : '🪖'}</div>
        <div class="player-info">
          <span class="player-nickname">${esc(this.currentUser.nickname)}</span>
          <span class="player-rating-badge">${badgeText}</span>
        </div>
        <button class="auth-logout-btn" id="logoutBtn" title="Wyloguj się">🚪 Wyloguj</button>
      `;

      card.querySelector('#logoutBtn').addEventListener('click', async () => {
        sound.playBack();
        await StorageService.logout();
        this.currentUser = null;
        await this.afterSessionChange();
        alert('Zostałeś wylogowany. Przełączono w tryb Gościa (tylko przeglądanie).');
      });

      container.appendChild(card);
    } else {
      // Gość (niezalogowany)
      const guestBox = document.createElement('div');
      guestBox.style.display = 'flex';
      guestBox.style.alignItems = 'center';
      guestBox.style.gap = '8px';

      guestBox.innerHTML = `
        <span style="font-family: var(--cs2-font-tactical); color: var(--cs2-text-dim); font-size: 11px;">TRYB GOŚCIA</span>
        <button class="auth-header-btn" id="openLoginBtn">🔑 Zaloguj</button>
        <button class="auth-header-btn" id="openRegisterBtn" style="background: transparent; border-color: var(--cs2-border-light); color: #fff;">📝 Rejestracja</button>
      `;

      guestBox.querySelector('#openLoginBtn').addEventListener('click', () => {
        sound.playSelect();
        this.openAuthModal('login');
      });

      guestBox.querySelector('#openRegisterBtn').addEventListener('click', () => {
        sound.playSelect();
        this.openAuthModal('register');
      });

      container.appendChild(guestBox);
    }

    this.updateAdminVisibility();
  }

  setupAuthModal() {
    const authModal = document.getElementById('authModal');
    const closeBtn = document.getElementById('closeAuthModalBtn');
    const tabLogin = document.getElementById('authTabLogin');
    const tabRegister = document.getElementById('authTabRegister');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const alertBox = document.getElementById('authAlertBox');

    closeBtn.addEventListener('click', () => {
      sound.playBack();
      authModal.classList.remove('active');
    });

    tabLogin.addEventListener('click', () => {
      sound.playHover();
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
      loginForm.style.display = 'flex';
      registerForm.style.display = 'none';
      alertBox.style.display = 'none';
      document.getElementById('authModalTitle').innerHTML = 'LOGOWANIE <span>CS2</span>';
    });

    tabRegister.addEventListener('click', () => {
      sound.playHover();
      tabRegister.classList.add('active');
      tabLogin.classList.remove('active');
      loginForm.style.display = 'none';
      registerForm.style.display = 'flex';
      alertBox.style.display = 'none';
      document.getElementById('authModalTitle').innerHTML = 'REJESTRACJA KONTA <span>CS2</span>';
    });

    // Szybkie logowanie kontami demo
    document.getElementById('quickLoginAdminBtn').addEventListener('click', () => {
      document.getElementById('loginEmail').value = 'admin@cs2lineups.local';
      document.getElementById('loginPassword').value = 'admin123';
      sound.playSelect();
    });

    document.getElementById('quickLoginPlayerBtn').addEventListener('click', () => {
      document.getElementById('loginEmail').value = 'player@cs2lineups.local';
      document.getElementById('loginPassword').value = 'player123';
      sound.playSelect();
    });

    // Obsługa logowania
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('loginEmail').value;
      const pass = document.getElementById('loginPassword').value;

      const result = await StorageService.login(email, pass);
      if (result.success) {
        sound.playSelect();
        this.currentUser = result.user;
        authModal.classList.remove('active');
        await this.afterSessionChange();
        alert(`Zalogowano pomyślnie jako: ${result.user.nickname} (${result.user.isAdmin() ? 'Administrator' : 'Użytkownik'})!`);
      } else {
        sound.playBack();
        alertBox.textContent = result.error || 'Błąd logowania.';
        alertBox.style.background = 'rgba(231, 76, 60, 0.2)';
        alertBox.style.border = '1px solid #e74c3c';
        alertBox.style.color = '#ff6b6b';
        alertBox.style.display = 'block';
      }
    });

    // Obsługa rejestracji
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nick = document.getElementById('registerNick').value;
      const email = document.getElementById('registerEmail').value;
      const pass = document.getElementById('registerPassword').value;
      const passConfirm = document.getElementById('registerPasswordConfirm').value;

      if (pass !== passConfirm) {
        sound.playBack();
        alertBox.textContent = 'Hasła nie są identyczne!';
        alertBox.style.background = 'rgba(231, 76, 60, 0.2)';
        alertBox.style.border = '1px solid #e74c3c';
        alertBox.style.color = '#ff6b6b';
        alertBox.style.display = 'block';
        return;
      }

      const result = await StorageService.register({ email, password: pass, nickname: nick });
      if (result.success) {
        sound.playSelect();
        this.currentUser = result.user;
        authModal.classList.remove('active');
        await this.afterSessionChange();
        alert(`Gratulacje ${result.user.nickname}! Twoje konto zostało utworzone i jesteś zalogowany. Możesz teraz dodawać i zarządzać własnymi lineupami!`);
      } else {
        sound.playBack();
        alertBox.textContent = result.error || 'Błąd rejestracji.';
        alertBox.style.background = 'rgba(231, 76, 60, 0.2)';
        alertBox.style.border = '1px solid #e74c3c';
        alertBox.style.color = '#ff6b6b';
        alertBox.style.display = 'block';
      }
    });
  }

  openAuthModal(mode = 'login', notice = '') {
    const authModal = document.getElementById('authModal');
    const tabLogin = document.getElementById('authTabLogin');
    const tabRegister = document.getElementById('authTabRegister');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const alertBox = document.getElementById('authAlertBox');

    if (notice) {
      alertBox.textContent = notice;
      alertBox.style.background = 'rgba(222, 155, 53, 0.15)';
      alertBox.style.border = '1px solid var(--cs2-gold)';
      alertBox.style.color = 'var(--cs2-gold-light)';
      alertBox.style.display = 'block';
    } else {
      alertBox.style.display = 'none';
    }

    if (mode === 'register') {
      tabRegister.click();
    } else {
      tabLogin.click();
    }

    authModal.classList.add('active');
  }

  updateAdminVisibility() {
    const isAdmin = this.currentUser && this.currentUser.isAdmin();
    const adminTab = document.getElementById('tabModeration');
    const pendingCount = this.lineupManager.lineups.filter(l => l.status === Status.PENDING).length;

    if (adminTab) {
      adminTab.innerHTML = `<span>🛡️</span> MODERACJA (ADMIN)${pendingCount > 0 ? `<span class="pending-count-badge">${pendingCount}</span>` : ''}`;
      adminTab.style.display = isAdmin ? 'inline-flex' : 'none';
    }
    const usersTab = document.getElementById('tabUsers');
    if (usersTab) usersTab.style.display = isAdmin ? 'inline-flex' : 'none';
    const calibBtn = document.getElementById('calibToggleBtn');
    if (calibBtn) calibBtn.style.display = isAdmin ? '' : 'none';
    if (!isAdmin && this.calib && this.calib.active) this.closeCalibration();
  }

  switchView(viewId) {
    // Panele administratora dostępne tylko dla zalogowanego Admina
    if ((viewId === 'admin-view' || viewId === 'users-view') && !(this.currentUser && this.currentUser.isAdmin())) {
      viewId = 'main-menu-view';
    }
    const views = document.querySelectorAll('.view-section');
    views.forEach(v => v.classList.remove('active'));

    const targetView = document.getElementById(viewId);
    if (targetView) {
      targetView.classList.add('active');
    }

    const navButtons = document.querySelectorAll('.nav-tab-btn');
    navButtons.forEach(btn => {
      if (btn.getAttribute('data-target-view') === viewId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (viewId === 'admin-view') {
      this.renderAdminTable();
    }
    if (viewId === 'users-view') {
      this.renderUsersTable();
    }
  }

  // =========================================================================
  // WIDOK 1: MENU GŁÓWNE CS2 - KARTY MAP
  // =========================================================================
  renderMapsGrid(filteredLineups = null) {
    const container = document.getElementById('mapsGridContainer');
    container.innerHTML = '';

    this.maps.forEach(mapItem => {
      const mapLineups = this.lineupManager.getLineupsByMap(mapItem.id);
      const logoUrl = getMapLogo(mapItem);
      
      const card = document.createElement('div');
      card.className = 'map-card-cs2';
      card.innerHTML = `
        <div class="map-card-preview" title="Kliknij na logo mapy, aby otworzyć widok z góry i interaktywne lineupy">
          <div class="map-card-bg-blur" style="background-image: url('${logoUrl}')"></div>
          <img src="${logoUrl}" alt="${mapItem.displayName} Logo" class="map-logo-img" onerror="if(!this.dataset.fallback){this.dataset.fallback='1';this.src='mapy/${mapItem.name.replace('de_','')}_logo.png';}">
          <span class="map-card-count">💨 ${mapLineups.length} Smoke'ów</span>
        </div>
        <div class="map-card-content">
          <div class="map-codename">${mapItem.name.toUpperCase()}</div>
          <h3 class="map-card-name">${mapItem.displayName}</h3>
          <p class="map-card-desc">${esc(mapItem.description)}</p>
          <div class="map-card-footer">
            <span style="font-family: var(--cs2-font-tactical); color: var(--cs2-text-dim); font-size: 11px;">RADAR OVERVIEW</span>
            <button class="map-action-btn">INTERAKTYWNA MAPA <span>▶</span></button>
          </div>
        </div>
      `;

      card.addEventListener('mouseenter', () => sound.playHover());
      card.addEventListener('click', () => {
        sound.playSelect();
        this.openMapRadar(mapItem);
      });

      container.appendChild(card);
    });
  }

  handleGlobalSearch(query) {
    if (!query || !query.trim()) {
      this.renderMapsGrid();
      return;
    }
    const results = this.lineupManager.searchLineups(query);
    console.log(`Wyniki wyszukiwania dla "${query}":`, results.length);
  }

  // =========================================================================
  // WIDOK 2: RADAR MAPY Z GÓRY (OVERHEAD VIEW)
  // =========================================================================
  openMapRadar(mapItem) {
    if (this.calib && this.calib.active && (!this.currentMap || this.currentMap.id !== mapItem.id)) this.closeCalibration();
    this.currentMap = mapItem;
    this.resetZoom();

    // Ustaw tytuł i obraz mapy
    document.getElementById('radarCurrentMapTitle').textContent = `${mapItem.name.toUpperCase()} // ${mapItem.displayName.toUpperCase()}`;
    const radarImg = document.getElementById('radarImage');
    radarImg.src = mapItem.radarImageUrl;

    // Przełącz widok
    this.switchView('radar-view');

    // Renderuj znaczniki i listę
    this.renderRadarMarkers();
    this.renderSidebarList();
  }

  renderRadarMarkers() {
    const markersContainer = document.getElementById('radarMarkersContainer');
    const svgOverlay = document.getElementById('radarSvgOverlay');
    markersContainer.innerHTML = '';

    // Zachowaj definicje SVG (defs)
    const defs = svgOverlay.querySelector('defs');
    svgOverlay.innerHTML = '';
    if (defs) svgOverlay.appendChild(defs);

    if (!this.currentMap) return;

    // Pobierz przefiltrowane lineupy dla danej mapy
    const lineups = this.lineupManager.getLineupsByMap(this.currentMap.id, this.filters, this.currentUser);
    document.getElementById('lineupCountBadge').textContent = lineups.length.toString();

    lineups.forEach(lineup => {
      const isPending = lineup.status === Status.PENDING;

      // 1. Ścieżka lotu granatu w SVG (Trajektoria)
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const startX = lineup.startX;
      const startY = lineup.startY;
      const endX = lineup.endX;
      const endY = lineup.endY;

      // Łuk trajektorii z punktem kontrolnym
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2 - 4; // zakrzywienie w górę

      path.setAttribute('d', `M ${startX} ${startY} Q ${midX} ${midY} ${endX} ${endY}`);
      path.setAttribute('class', `trajectory-path ${isPending ? 'is-pending' : ''}`);
      path.setAttribute('stroke', isPending ? '#f39c12' : (lineup.side === 'CT' ? 'url(#trajGradientCT)' : 'url(#trajGradientT)'));
      path.setAttribute('marker-end', lineup.side === 'CT' ? 'url(#arrowCT)' : 'url(#arrowT)');
      path.id = `traj-${lineup.id}`;
      svgOverlay.appendChild(path);

      // 2. Znacznik pozycji rzutu (START)
      const startPin = document.createElement('div');
      startPin.className = `radar-pin pin-thrower ${lineup.side === 'CT' ? 'ct-side' : ''} ${isPending ? 'is-pending' : ''}`;
      startPin.style.left = `${startX}%`;
      startPin.style.top = `${startY}%`;
      startPin.setAttribute('title', `Pozycja stania: ${lineup.title}`);
      
      const statusSuffix = isPending ? '<br><span style="color:#f39c12; font-weight:bold; font-size:10px;">⏳ [OCZEKUJE NA ZATWIERDZENIE ADMINA]</span>' : '';
      const startTooltip = document.createElement('div');
      startTooltip.className = 'pin-tooltip';
      startTooltip.innerHTML = `<strong>${esc(lineup.title)}</strong>${statusSuffix}<br><span style="color:var(--cs2-gold); font-size:10px;">Miejsce rzutu (Stój tutaj)</span>`;
      startPin.appendChild(startTooltip);

      // 3. Znacznik lądowania smoke'a (END)
      const endPin = document.createElement('div');
      endPin.className = `radar-pin pin-smoke ${isPending ? 'is-pending' : ''}`;
      endPin.style.left = `${endX}%`;
      endPin.style.top = `${endY}%`;
      endPin.innerHTML = '💨';

      const endTooltip = document.createElement('div');
      endTooltip.className = 'pin-tooltip';
      endTooltip.innerHTML = `<strong>${esc(lineup.title)}</strong>${statusSuffix}<br><span style="color:#58a6ff; font-size:10px;">Lądowanie dymu (Kliknij aby otworzyć)</span>`;
      endPin.appendChild(endTooltip);

      // Zdarzenia najechania myszą - podświetlanie trajektorii
      const highlight = () => {
        path.classList.add('highlighted');
        startPin.style.transform = 'translate(-50%, -50%) scale(1.4)';
        endPin.style.transform = 'translate(-50%, -50%) scale(1.4)';
      };

      const unhighlight = () => {
        path.classList.remove('highlighted');
        startPin.style.transform = '';
        endPin.style.transform = '';
      };

      startPin.addEventListener('mouseenter', () => { sound.playHover(); highlight(); });
      path.addEventListener('mouseenter', () => { sound.playHover(); highlight(); });
      path.addEventListener('mouseleave', unhighlight);

      // Zdarzenie kliknięcia - Otwarcie zrzutu ekranu z gry
      const openModalHandler = () => {
        sound.playSmokeClick();
        this.openLineupModal(lineup);
      };

      path.addEventListener('click', openModalHandler);
      startPin.addEventListener('click', openModalHandler);
      endPin.addEventListener('click', openModalHandler);

      markersContainer.appendChild(startPin);
      markersContainer.appendChild(endPin);
    });
  }

  renderSidebarList() {
    const listContainer = document.getElementById('sidebarLineupsList');
    listContainer.innerHTML = '';

    if (!this.currentMap) return;

    const lineups = this.lineupManager.getLineupsByMap(this.currentMap.id, this.filters, this.currentUser);

    if (lineups.length === 0) {
      listContainer.innerHTML = `
        <div style="padding: 20px; text-align: center; color: var(--cs2-text-dim);">
          Brak lineupów spełniających wybrane filtry.
        </div>
      `;
      return;
    }

    lineups.forEach(lineup => {
      const throwInfo = ThrowTypeLabels[lineup.throwType] || ThrowTypeLabels[0];
      const isPending = lineup.status === Status.PENDING;
      const item = document.createElement('div');
      item.className = `lineup-sidebar-item ${isPending ? 'item-pending' : ''}`;
      item.innerHTML = `
        <div class="lineup-item-badges">
          <span class="badge-tag ${lineup.side === 'CT' ? 'badge-side-ct' : 'badge-side-t'}">${lineup.side}</span>
          <span class="badge-tag badge-throw">${lineup.site}</span>
          <span class="badge-tag badge-throw">${throwInfo.icon} ${throwInfo.short}</span>
          ${isPending ? '<span class="badge-tag badge-pending" style="background:rgba(243,156,18,0.2);color:#f39c12;border:1px solid #f39c12;font-size:10px;">⏳ OCZEKUJE NA AKCEPTACJĘ</span>' : ''}
        </div>
        <div class="lineup-item-title">${esc(lineup.title)}</div>
        <div class="lineup-item-desc">${esc(lineup.description)}</div>
      `;

      item.addEventListener('mouseenter', () => {
        sound.playHover();
        const path = document.getElementById(`traj-${lineup.id}`);
        if (path) path.classList.add('highlighted');
      });

      item.addEventListener('mouseleave', () => {
        const path = document.getElementById(`traj-${lineup.id}`);
        if (path) path.classList.remove('highlighted');
      });

      item.addEventListener('click', () => {
        sound.playSmokeClick();
        this.openLineupModal(lineup);
      });

      listContainer.appendChild(item);
    });
  }

  // =========================================================================
  // KONTROLA POWIĘKSZENIA I PRZESUWANIA RADARU (ZOOM & PAN)
  // =========================================================================
  adjustZoom(delta) {
    this.zoomState.scale = Math.min(Math.max(0.8, this.zoomState.scale + delta), 3.0);
    this.updateRadarTransform();
  }

  resetZoom() {
    this.zoomState.scale = 1;
    this.zoomState.translateX = 0;
    this.zoomState.translateY = 0;
    this.updateRadarTransform();
  }

  updateRadarTransform() {
    const stage = document.getElementById('radarStage');
    if (stage) {
      stage.style.transform = `translate(${this.zoomState.translateX}px, ${this.zoomState.translateY}px) scale(${this.zoomState.scale})`;
    }
  }

  // =========================================================================
  // MODAL SZCZEGÓŁÓW LINEUPU & SCREEN Z GRY (2 KROKI: AIM + LĄDOWANIE)
  // =========================================================================
  openLineupModal(lineup) {
    this.activeLineup = lineup;
    this.renderLineupModal(lineup);
    this.setScreenTab('crosshair'); // Domyślna zakładka: jak wycelować

    const modal = document.getElementById('lineupDetailModal');
    modal.classList.add('active');
  }

  closeLineupModal() {
    sound.playBack();
    const modal = document.getElementById('lineupDetailModal');
    modal.classList.remove('active');
    this.activeLineup = null;
  }

  setScreenTab(tabType) {
    this.currentScreenTab = tabType;
    const tabs = document.querySelectorAll('.screen-tab-btn[data-screen-type]');
    tabs.forEach(t => {
      if (t.getAttribute('data-screen-type') === tabType) {
        t.classList.add('active');
      } else {
        t.classList.remove('active');
      }
    });

    const stepOrder = ['crosshair', 'landing'];
    const idx = stepOrder.indexOf(tabType);
    const prevBtn = document.getElementById('prevStepBtn');
    const nextBtn = document.getElementById('nextStepBtn');
    if (prevBtn) prevBtn.style.opacity = idx === 0 ? '0.4' : '1';
    if (nextBtn) nextBtn.style.opacity = idx === stepOrder.length - 1 ? '0.4' : '1';

    const stepBadge = document.getElementById('screenStepBadge');
    const stepLabel = document.getElementById('screenCurrentStepLabel');

    if (tabType === 'crosshair') {
      if (stepBadge) stepBadge.textContent = 'KROK 1/2: CELOWNIK I PUNKT RZUTU (JAK WYCELOWAĆ)';
      if (stepLabel) stepLabel.textContent = '1. JAK WYCELOWAĆ';
    } else if (tabType === 'landing') {
      if (stepBadge) stepBadge.textContent = 'KROK 2/2: GDZIE SPADA SMOKE (LĄDOWANIE)';
      if (stepLabel) stepLabel.textContent = '2. GDZIE SPADA SMOKE';
    }

    this.updateModalScreenImage();
  }

  renderLineupModal(lineup) {
    document.getElementById('modalLineupTitle').textContent = lineup.title;

    // Badges nagłówka
    const badgesRow = document.getElementById('modalBadgesRow');
    const throwInfo = ThrowTypeLabels[lineup.throwType] || ThrowTypeLabels[0];
    const statusInfo = StatusLabels[lineup.status] || StatusLabels[0];

    badgesRow.innerHTML = `
      <span class="badge-tag ${lineup.side === 'CT' ? 'badge-side-ct' : 'badge-side-t'}">${lineup.side} SIDE</span>
      <span class="badge-tag badge-throw">BOMBSITE: ${lineup.site}</span>
      <span class="badge-tag badge-throw">${throwInfo.icon} ${throwInfo.short}</span>
      <span class="badge-tag ${statusInfo.badgeClass}">${statusInfo.icon} ${statusInfo.label}</span>
    `;

    // Typ rzutu
    document.getElementById('modalThrowTypeName').textContent = throwInfo.label;
    document.getElementById('modalThrowTypeDesc').textContent = throwInfo.description;
    document.getElementById('modalThrowTypeCard').querySelector('.throwtype-icon').textContent = throwInfo.icon;

    // Kroki rzutu
    const stepsList = document.getElementById('modalStepsList');
    stepsList.innerHTML = '';
    if (lineup.steps && lineup.steps.length > 0) {
      lineup.steps.forEach(step => {
        const li = document.createElement('li');
        li.textContent = step;
        stepsList.appendChild(li);
      });
    } else {
      stepsList.innerHTML = '<li>Podstawowy rzut na pozycję referencyjną ze zrzutu ekranu.</li>';
    }

    // Opis taktyczny
    document.getElementById('modalDescription').textContent = lineup.description || 'Brak dodatkowego opisu taktycznego.';

    // Bind do konsoli
    const setposText = CoordService.buildSetpos(lineup);
    const setposSection = document.getElementById('modalSetposSection');
    if (setposSection) {
      setposSection.style.display = setposText ? '' : 'none';
      document.getElementById('modalSetposCode').textContent = setposText;
    }
    document.getElementById('modalBindCode').textContent = lineup.bindRecommendation || 'bind "c" "+jump; -attack; -attack2"';

    // Panel moderacji Admina (UML: verifyLineup)
    const adminBox = document.getElementById('modalAdminBox');
    const isAdmin = this.currentUser && this.currentUser.isAdmin();
    adminBox.style.display = isAdmin ? 'flex' : 'none';
    document.getElementById('modalStatusBadge').innerHTML = `
      <span class="badge-tag ${statusInfo.badgeClass}">${statusInfo.icon} ${statusInfo.label}</span>
    `;

    // Przycisk usuwania: dostępny dla Administratora LUB Autora tego lineupu
    const canDelete = this.currentUser && (isAdmin || (lineup.userId && lineup.userId === this.currentUser.id));
    const deleteBtn = document.getElementById('modalDeleteBtn');
    if (deleteBtn) {
      deleteBtn.style.display = canDelete ? 'inline-block' : 'none';
    }
  }

  /**
   * Logika renderowania zrzutu ekranu i czarnego zdjęcia zastępczego
   */
  updateModalScreenImage() {
    if (!this.activeLineup) return;

    const imgEl = document.getElementById('modalScreenImg');
    const noticeBox = document.getElementById('placeholderNoticeBox');

    let currentUrl = '';
    let stepTitle = '';
    if (this.currentScreenTab === 'landing') {
      currentUrl = this.activeLineup.landingImageUrl;
      stepTitle = '2. GDZIE SPADA SMOKE (LĄDOWANIE)';
    } else {
      currentUrl = this.activeLineup.crosshairImageUrl;
      stepTitle = '1. JAK WYCELOWAĆ (CELOWNIK / AIM)';
    }

    const isPlaceholder = !currentUrl || currentUrl.includes('black_placeholder') || currentUrl.startsWith('black');

    if (isPlaceholder) {
      // Wyświetlenie czarnego zdjęcia zastępczego
      imgEl.src = 'assets/images/black_placeholder.png';
      noticeBox.style.display = 'flex';
      noticeBox.style.borderColor = 'var(--cs2-gold)';
      noticeBox.style.background = 'rgba(30, 22, 10, 0.85)';
      noticeBox.querySelector('h4').textContent = '⚠️ INFORMACJA O ZRZUCIE EKRANU Z GRY (CS2)';
      noticeBox.querySelector('h4').style.color = 'var(--cs2-gold-light)';
      noticeBox.querySelector('p').innerHTML = `
        Brak autentycznego zrzutu ekranu z gry dla kroku: <strong>${stepTitle}</strong>. 
        Zgodnie z wytycznymi projektu, <em>nie wygenerowano sztucznego obrazu</em>, lecz wstawiono <strong>czarne zdjęcie zastępcze</strong> (<code>assets/images/black_placeholder.png</code>). 
        Możesz wgrać autentyczny screenshot z gry przeciągając plik w pole poniżej.
      `;
    } else {
      // Wyświetlenie wgranego autentycznego zrzutu
      imgEl.src = currentUrl;
      noticeBox.style.display = 'flex';
      noticeBox.style.borderColor = '#27ae60';
      noticeBox.style.background = 'rgba(39, 174, 96, 0.1)';
      noticeBox.querySelector('h4').textContent = '✅ AUTENTYCZNY ZRZUT EKRANU Z GRY ZAŁADOWANY';
      noticeBox.querySelector('h4').style.color = '#2ecc71';
      noticeBox.querySelector('p').textContent = `Wyświetlono zrzut ekranu dla: ${stepTitle}.`;
    }
  }

  handleScreenshotUpload(file) {
    if (!this.activeLineup) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target.result;
      const previous = this.currentScreenTab === 'landing' ? this.activeLineup.landingImageUrl : this.activeLineup.crosshairImageUrl;

      // Zapis w bazie (Admin lub autor lineupu)
      const field = this.currentScreenTab === 'landing' ? 'landingImageUrl' : 'crosshairImageUrl';
      const result = await StorageService.updateLineup(this.activeLineup, { [field]: dataUrl });
      if (!result.success) {
        alert(result.error);
        this.activeLineup[field] = previous;
        return;
      }
      this.activeLineup[field] = dataUrl;
      this.activeLineup.save();
      sound.playSelect();
      this.updateModalScreenImage();
      console.log('Zapisano nowy zrzut ekranu dla lineupu ID:', this.activeLineup.id);
    };
    reader.readAsDataURL(file);
  }


  // =========================================================================
  // WSPÓŁRZĘDNE Z GRY (getpos) + KALIBRACJA MAPY
  // =========================================================================
  setupCoordTools() {
    const $ = (id) => document.getElementById(id);

    // --- formularz dodawania: wklejanie getpos ---
    ['newLineupStartGetpos', 'newLineupEndGetpos'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('input', () => this.updateGetposPreview());
    });
    const mapSel = $('newLineupMapSelect');
    if (mapSel) mapSel.addEventListener('change', () => this.updateGetposPreview());

    const copySetpos = $('copySetposBtn');
    if (copySetpos) {
      copySetpos.addEventListener('click', () => {
        navigator.clipboard.writeText($('modalSetposCode').innerText).then(() => {
          copySetpos.innerText = 'SKOPIOWANO!';
          setTimeout(() => { copySetpos.innerText = 'KOPIUJ'; }, 1500);
        });
      });
    }

    // --- panel kalibracji (admin) ---
    const toggle = $('calibToggleBtn');
    if (toggle) {
      toggle.addEventListener('click', () => {
        if (!this.currentMap || !this.currentUser || !this.currentUser.isAdmin()) return;
        if (this.calib.active) { this.closeCalibration(); return; }
        this.openCalibration();
      });
    }
    const input = $('calibGetposInput');
    if (input) {
      input.addEventListener('input', () => {
        const parsed = CoordService.parseGetpos(input.value);
        this.calib.pendingWorld = parsed;
        const st = $('calibStatus');
        if (!input.value.trim()) st.textContent = '';
        else if (parsed) st.innerHTML = `<span style="color:#2ecc71;">✅ X ${parsed.x}, Y ${parsed.y}.</span> Teraz kliknij to samo miejsce na mapie (przybliż kółkiem myszy dla dokładności).`;
        else st.innerHTML = '<span style="color:#e74c3c;">❌ Nie rozpoznano formatu. Wklej całą linię z getpos.</span>';
      });
    }
    $('calibResetBtn').addEventListener('click', () => { this.calib.points = []; this.refreshCalibration(); });
    $('calibCloseBtn').addEventListener('click', () => this.closeCalibration());
    $('calibSaveBtn').addEventListener('click', () => {
      const r = this.calib.result;
      if (!r || r.error || !this.currentMap) return;
      const ok = CoordService.saveCalibration(this.currentMap.id, { ...r, points: this.calib.points });
      $('calibStatus').innerHTML = ok
        ? '<span style="color:#2ecc71;">✅ Kalibracja zapisana w tej przeglądarce. Skopiuj JSON, żeby przekazać ją do bazy.</span>'
        : '<span style="color:#e74c3c;">❌ Nie udało się zapisać kalibracji.</span>';
    });
    $('calibExportBtn').addEventListener('click', () => {
      const r = this.calib.result;
      const cal = (r && !r.error) ? r : (this.currentMap ? CoordService.getCalibration(this.currentMap.id) : null);
      if (!cal || !this.currentMap) { $('calibStatus').textContent = 'Brak kalibracji do skopiowania.'; return; }
      const json = JSON.stringify({ map_name: this.currentMap.name, map_id: this.currentMap.id, ax: cal.ax, bx: cal.bx, ay: cal.ay, by: cal.by }, null, 2);
      navigator.clipboard.writeText(json).then(() => { $('calibStatus').textContent = 'Skopiowano JSON kalibracji.'; });
    });

    // Kliknięcie na mapie w trakcie kalibracji dodaje punkt (para: getpos + kliknięcie)
    const stage = $('radarStage');
    if (stage) {
      stage.addEventListener('click', (e) => {
        if (!this.calib.active) return;
        e.stopPropagation();
        if (!this.calib.pendingWorld) {
          $('calibStatus').innerHTML = '<span style="color:#f39c12;">Najpierw wklej getpos z gry, potem kliknij miejsce na mapie.</span>';
          return;
        }
        const rect = stage.getBoundingClientRect();
        const px = Math.round(Math.min(Math.max(0, ((e.clientX - rect.left) / rect.width) * 100), 100) * 100) / 100;
        const py = Math.round(Math.min(Math.max(0, ((e.clientY - rect.top) / rect.height) * 100), 100) * 100) / 100;
        const w = this.calib.pendingWorld;
        this.calib.points.push({ wx: w.x, wy: w.y, px, py });
        this.calib.pendingWorld = null;
        $('calibGetposInput').value = '';
        $('calibStatus').textContent = '';
        sound.playSelect();
        this.refreshCalibration();
      }, true);
    }
  }

  openCalibration() {
    const saved = CoordService.getCalibration(this.currentMap.id);
    this.calib = { active: true, points: saved && Array.isArray(saved.points) ? saved.points.slice() : [], pendingWorld: null, result: null };
    document.getElementById('calibMapName').textContent = `(${this.currentMap.displayName})`;
    document.getElementById('calibPanel').style.display = 'block';
    document.getElementById('calibGetposInput').value = '';
    document.getElementById('calibStatus').textContent = saved ? 'Ta mapa ma zapisaną kalibrację. Możesz dodać punkty i zapisać ponownie.' : '';
    this.refreshCalibration();
  }

  closeCalibration() {
    this.calib = { active: false, points: [], pendingWorld: null, result: null };
    const panel = document.getElementById('calibPanel');
    if (panel) panel.style.display = 'none';
    document.querySelectorAll('#radarStage .calib-dot').forEach(el => el.remove());
  }

  refreshCalibration() {
    const list = document.getElementById('calibPointsList');
    const res = document.getElementById('calibResult');
    const saveBtn = document.getElementById('calibSaveBtn');
    list.innerHTML = '';
    this.calib.points.forEach((p, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex; justify-content:space-between; gap:6px; font-size:11px; padding:2px 0; color:#ccc;';
      row.innerHTML = `<span>#${i + 1} gra(${p.wx}, ${p.wy}) → mapa(${p.px}%, ${p.py}%)</span>`;
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '✕';
      del.style.cssText = 'background:none; border:none; color:#e74c3c; cursor:pointer;';
      del.addEventListener('click', () => { this.calib.points.splice(i, 1); this.refreshCalibration(); });
      row.appendChild(del);
      list.appendChild(row);
    });

    // znaczniki kliknięć na mapie
    document.querySelectorAll('#radarStage .calib-dot').forEach(el => el.remove());
    const stage = document.getElementById('radarStage');
    this.calib.points.forEach((p, i) => {
      const dot = document.createElement('div');
      dot.className = 'calib-dot';
      dot.textContent = i + 1;
      dot.style.cssText = `position:absolute; left:${p.px}%; top:${p.py}%; width:16px; height:16px; margin:-8px 0 0 -8px; border-radius:50%; background:#e91e63; color:#fff; font-size:10px; font-weight:bold; display:flex; align-items:center; justify-content:center; border:1px solid #fff; z-index:40; pointer-events:none;`;
      stage.appendChild(dot);
    });

    const r = CoordService.fitCalibration(this.calib.points);
    this.calib.result = r;
    if (this.calib.points.length < 2) {
      res.innerHTML = `<span style="color:var(--cs2-text-dim);">Dodaj jeszcze ${2 - this.calib.points.length} pkt (zalecane 3-4).</span>`;
      saveBtn.disabled = true;
    } else if (r.error) {
      res.innerHTML = `<span style="color:#e74c3c;">${esc(r.error)}</span>`;
      saveBtn.disabled = true;
    } else {
      const units = r.rms / Math.abs(r.ax);
      const good = r.rms <= 0.5;
      const color = good ? '#2ecc71' : (r.rms <= 1.2 ? '#f39c12' : '#e74c3c');
      const advice = this.calib.points.length < 3 ? ' Dodaj 3. punkt, żeby zobaczyć błąd dopasowania.' : (good ? '' : ' Błąd duży - popraw źle kliknięte punkty (usuń je ✕) albo przybliż mapę przy klikaniu.');
      res.innerHTML = `<span style="color:${color};">Średni błąd: ${r.rms.toFixed(2)}% mapy (≈ ${units.toFixed(0)} jedn. gry).${advice}</span>`;
      saveBtn.disabled = false;
    }
  }

  /** Czyta oba pola getpos w formularzu, przelicza na procenty (jeśli mapa skalibrowana) i pokazuje podgląd. */
  updateGetposPreview() {
    const startEl = document.getElementById('newLineupStartGetpos');
    const endEl = document.getElementById('newLineupEndGetpos');
    const status = document.getElementById('getposStatus');
    const wrap = document.getElementById('coordPreviewWrap');
    if (!startEl || !endEl || !status || !wrap) return;

    const ps = this.pickingState;
    const startTxt = startEl.value.trim();
    const endTxt = endEl.value.trim();
    const sw = startTxt ? CoordService.parseGetpos(startTxt) : null;
    const ew = endTxt ? CoordService.parseGetpos(endTxt) : null;
    ps.startW = sw;
    ps.endW = ew;

    const setSubmit = (on) => {
      const b = document.getElementById('submitAddLineupBtn');
      if (!b) return;
      b.disabled = !on;
      b.style.opacity = on ? '1' : '0.5';
      b.style.cursor = on ? 'pointer' : 'not-allowed';
    };
    const clearGetposPercents = () => {
      if (ps.source === 'getpos') {
        ps.startX = ps.startY = ps.endX = ps.endY = null;
        ps.source = null;
        setSubmit(false);
      }
    };

    wrap.style.display = 'none';
    if (!startTxt && !endTxt) { status.textContent = ''; clearGetposPercents(); return; }

    const problems = [];
    if (startTxt && !sw) problems.push('pole „Pozycja stania”');
    if (endTxt && !ew) problems.push('pole „Punkt lądowania”');
    if (problems.length) {
      status.innerHTML = `<span style="color:#e74c3c;">❌ Nie rozpoznano formatu: ${problems.join(', ')}. Wklej całą linię z getpos.</span>`;
      clearGetposPercents();
      return;
    }

    const mapId = Number(document.getElementById('newLineupMapSelect').value);
    const mapObj = this.maps.find(m => m.id === mapId);
    const cal = CoordService.getCalibration(mapId);
    if (!cal) {
      status.innerHTML = '<span style="color:#f39c12;">⚠️ Ta mapa nie ma jeszcze kalibracji, więc pozycji na obrazku nie da się policzyć. Współrzędne z gry zostaną zapisane (przydadzą się do teleportu), ale pozycję na mapie wskaż kliknięciem poniżej albo poproś admina o kalibrację (przycisk 📐 na radarze).</span>';
      clearGetposPercents();
      return;
    }

    const s = sw ? CoordService.worldToPercent(cal, sw.x, sw.y) : null;
    const e = ew ? CoordService.worldToPercent(cal, ew.x, ew.y) : null;
    const outside = [];
    if (s && !CoordService.isInsideMap(s.px, s.py, 2)) outside.push('pozycja stania');
    if (e && !CoordService.isInsideMap(e.px, e.py, 2)) outside.push('lądowanie');

    // podgląd
    if (mapObj) document.getElementById('coordPreviewImg').src = mapObj.radarImageUrl;
    const clamp = (v) => Math.min(100, Math.max(0, v));
    const place = (id, p) => {
      const el = document.getElementById(id);
      el.style.display = p ? '' : 'none';
      if (p) { el.style.left = `${clamp(p.px)}%`; el.style.top = `${clamp(p.py)}%`; }
    };
    place('coordPreviewStart', s);
    place('coordPreviewEnd', e);
    const line = document.getElementById('coordPreviewLine');
    line.style.display = (s && e) ? '' : 'none';
    if (s && e) { line.setAttribute('x1', clamp(s.px)); line.setAttribute('y1', clamp(s.py)); line.setAttribute('x2', clamp(e.px)); line.setAttribute('y2', clamp(e.py)); }
    wrap.style.display = 'block';

    if (outside.length) {
      status.innerHTML = `<span style="color:#e74c3c;">❌ ${outside.join(' i ')} wypada poza mapą. Sprawdź, czy wybrałeś właściwą mapę i czy wkleiłeś właściwy getpos.</span>`;
      clearGetposPercents();
      return;
    }
    if (!s || !e) {
      status.innerHTML = '<span style="color:var(--cs2-text-dim);">Wklej jeszcze drugi getpos (pozycja stania i punkt lądowania są wymagane).</span>';
      clearGetposPercents();
      return;
    }

    const r1 = (v) => Math.round(clamp(v) * 10) / 10;
    ps.startX = r1(s.px); ps.startY = r1(s.py); ps.endX = r1(e.px); ps.endY = r1(e.py);
    ps.source = 'getpos';
    setSubmit(true);
    const angles = (sw.pitch != null && sw.yaw != null) ? ` | kąt: pitch ${sw.pitch}, yaw ${sw.yaw}` : ' | <span style="color:#f39c12;">brak setang - teleport nie ustawi kierunku</span>';
    status.innerHTML = `<span style="color:#2ecc71; font-weight:bold;">✅ Pozycje policzone z getpos.</span> START: ${ps.startX}%, ${ps.startY}% | CEL: ${ps.endX}%, ${ps.endY}%${angles}`;
    const cs = document.getElementById('coordsStatusText');
    if (cs) cs.innerHTML = `<span style="color:#2ecc71;font-weight:bold;">✅ Pozycje z getpos:</span> START ${ps.startX}%, ${ps.startY}% | CEL ${ps.endX}%, ${ps.endY}%`;
  }

  // =========================================================================
  // MODAL DODAWANIA LINEUPU (UML: save())
  // =========================================================================
  populateAddLineupMapSelect() {
    const select = document.getElementById('newLineupMapSelect');
    select.innerHTML = '';
    this.maps.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.displayName} (${m.name})`;
      select.appendChild(opt);
    });
  }

  openAddLineupModal() {
    const modal = document.getElementById('addLineupModal');
    if (this.currentMap) {
      document.getElementById('newLineupMapSelect').value = this.currentMap.id;
    }
    modal.classList.add('active');
  }

  closeAddLineupModal() {
    sound.playBack();
    document.getElementById('addLineupModal').classList.remove('active');
  }

  async handleAddNewLineup() {
    const title = document.getElementById('newLineupTitle').value;
    const mapId = Number(document.getElementById('newLineupMapSelect').value);
    const throwType = Number(document.getElementById('newLineupThrowType').value);
    const side = document.getElementById('newLineupSide').value;
    const site = document.getElementById('newLineupSite').value;
    const startX = this.pickingState.startX != null ? this.pickingState.startX : 25.0;
    const startY = this.pickingState.startY != null ? this.pickingState.startY : 75.0;
    const endX = this.pickingState.endX != null ? this.pickingState.endX : 50.0;
    const endY = this.pickingState.endY != null ? this.pickingState.endY : 50.0;
    const desc = document.getElementById('newLineupDesc').value || '';
    const sw = this.pickingState.startW;
    const ew = this.pickingState.endW;

    // Odczyt 2 opcjonalnych zrzutów ekranu przesłanych przez użytkownika
    const readFile = (fileInput) => {
      return new Promise((resolve) => {
        if (fileInput && fileInput.files && fileInput.files[0]) {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.onerror = () => resolve(BLACK_PLACEHOLDER);
          reader.readAsDataURL(fileInput.files[0]);
        } else {
          resolve(BLACK_PLACEHOLDER);
        }
      });
    };

    const crosshairImg = await readFile(document.getElementById('newLineupCrosshairFile'));
    const landingImg = await readFile(document.getElementById('newLineupLandingFile'));

    if (!this.currentUser || this.currentUser.isGuest()) {
      this.closeAddLineupModal();
      this.openAuthModal('login', 'Musisz być zalogowany, aby dodać nowy lineup smoke\'a.');
      return;
    }
    const isUserAdmin = this.currentUser.isAdmin();
    const initialStatus = isUserAdmin ? Status.APPROVED : Status.PENDING;
    const authorId = this.currentUser.id;

    const newLineup = new Lineup({
      id: Date.now(),
      mapId,
      userId: authorId,
      title,
      startX,
      startY,
      endX,
      endY,
      crosshairImageUrl: crosshairImg,
      standingImageUrl: crosshairImg,
      landingImageUrl: landingImg,
      throwType,
      description: desc,
      status: initialStatus,
      side,
      site,
      steps: [
        '1. Ustaw się na pozycji startowej wskazanej na mapie.',
        '2. Wyceluj w wybrany punkt referencyjny ze zrzutu ekranu.',
        `3. Wykonaj ${ThrowTypeLabels[throwType]?.short || 'rzut'}.`
      ],
      bindRecommendation: 'bind "c" "+jump; -attack; -attack2"',
      startWx: sw ? sw.x : null,
      startWy: sw ? sw.y : null,
      startWz: sw ? sw.z : null,
      startPitch: sw ? sw.pitch : null,
      startYaw: sw ? sw.yaw : null,
      endWx: ew ? ew.x : null,
      endWy: ew ? ew.y : null,
      endWz: ew ? ew.z : null
    });

    // Zapis w bazie danych (serwer ustala autora i status; w trybie lokalnym zapis w localStorage)
    const saved = await StorageService.createLineup(newLineup);
    if (!saved.success) {
      sound.playBack();
      if (saved.sessionExpired) {
        this.currentUser = null;
        await this.afterSessionChange();
        this.closeAddLineupModal();
        this.openAuthModal('login', saved.error);
      } else {
        alert(`Nie udało się dodać lineupu:\n${saved.error}`);
      }
      return;
    }
    this.lineupManager.addLineup(saved.lineup);
    sound.playSelect();

    // Reset stanu wskazywania dla następnego lineupu
    this.pickingState.startX = null;
    this.pickingState.startY = null;
    this.pickingState.endX = null;
    this.pickingState.endY = null;
    this.pickingState.startW = null;
    this.pickingState.endW = null;
    this.pickingState.source = null;
    ['newLineupStartGetpos', 'newLineupEndGetpos'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    this.updateGetposPreview();

    // Reset submit button
    const sb = document.getElementById('submitAddLineupBtn');
    if (sb) { sb.disabled = true; sb.style.opacity = '0.5'; sb.style.cursor = 'not-allowed'; }
    const st = document.getElementById('coordsStatusText');
    if (st) st.textContent = 'Kliknij przycisk poniżej, aby otworzyć mapę i wskazać punkt rzutu oraz lądowania smoke\'a.';
    document.getElementById('newLineupTitle').value = '';
    document.getElementById('newLineupDesc').value = '';

    this.closeAddLineupModal();

    if (this.currentMap && this.currentMap.id === mapId) {
      this.renderRadarMarkers();
      this.renderSidebarList();
    }
    this.renderAdminTable();
    this.updateAdminVisibility();

    if (saved.lineup.status === Status.APPROVED) {
      alert(`Lineup "${title}" został pomyślnie dodany i ZATWIERDZONY jako Administrator!`);
    } else {
      alert(`Lineup "${title}" został pomyślnie zgłoszony!\n\nStatus: OCZEKUJE NA WERYFIKACJĘ (PENDING).\nJako autor widzisz go na radarze ze statusem "PENDING". Gdy Administrator zatwierdzi go w panelu moderacji, rzut stanie się publicznie widoczny dla wszystkich.`);
    }
  }

  // =========================================================================
  // WSPÓLNE OPERACJE NA LINEUPACH I SESJI (zapis w bazie -> dopiero potem zmiana w UI)
  // =========================================================================
  refreshAllViews() {
    this.updateAdminVisibility();
    this.renderAdminTable();
    this.renderMapsGrid();
    if (this.currentMap) {
      this.renderRadarMarkers();
      this.renderSidebarList();
    }
  }

  /** Pobiera lineupy z bazy ponownie (widoczność zależy od zalogowanego użytkownika) */
  async reloadLineups() {
    const loaded = await StorageService.loadLineups();
    this.lineupManager = new Lineup_Manager(loaded);
  }

  /** Wywoływane po zalogowaniu / rejestracji / wylogowaniu */
  async afterSessionChange() {
    this.renderUserAuthPanel();
    await this.reloadLineups();
    const active = document.querySelector('.view-section.active');
    if (active && (active.id === 'admin-view' || active.id === 'users-view') && !(this.currentUser && this.currentUser.isAdmin())) {
      this.switchView('main-menu-view');
    }
    if (this.activeLineup) this.closeLineupModal();
    this.refreshAllViews();
    if (document.getElementById('users-view')?.classList.contains('active')) this.renderUsersTable();
  }

  /** Zmiana statusu moderacji (verifyLineup). Zwraca true przy sukcesie. */
  async changeLineupStatus(lineup, newStatus) {
    const result = await StorageService.setLineupStatus(lineup, newStatus);
    if (!result.success) {
      alert(result.error);
      if (result.sessionExpired) { this.currentUser = null; await this.afterSessionChange(); }
      return false;
    }
    this.lineupManager.verifyLineup(lineup.id, newStatus, this.currentUser);
    this.refreshAllViews();
    return true;
  }

  /** Usunięcie lineupu z bazy i z widoku. Zwraca true przy sukcesie. */
  async removeLineup(id) {
    const result = await StorageService.deleteLineup(id);
    if (!result.success) {
      alert(result.error);
      return false;
    }
    this.lineupManager.deleteLineup(id);
    this.refreshAllViews();
    return true;
  }

  renderDbStatusBadge(conn) {
    const host = document.querySelector('.user-panel-section');
    if (!host) return;
    let badge = document.getElementById('dbStatusBadge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'dbStatusBadge';
      badge.style.cssText = 'font-family: var(--cs2-font-tactical); font-size: 10px; padding: 4px 8px; border-radius: 3px; border: 1px solid; white-space: nowrap;';
      host.insertBefore(badge, host.firstChild);
    }
    if (conn && conn.remote) {
      badge.textContent = `● BAZA: ${conn.dbType || 'SQL'}`;
      badge.style.color = '#4cd137'; badge.style.borderColor = '#4cd137';
      badge.title = 'Połączono z bazą danych przez backend.';
    } else {
      badge.textContent = '● TRYB LOKALNY';
      badge.style.color = '#f39c12'; badge.style.borderColor = '#f39c12';
      badge.title = 'Backend niedostępny - dane zapisywane tylko w tej przeglądarce. Uruchom start_server.bat.';
    }
  }

  // =========================================================================
  // WIDOK 4: ZARZĄDZANIE UŻYTKOWNIKAMI (ADMIN)
  // =========================================================================
  async renderUsersTable() {
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    if (!(this.currentUser && this.currentUser.isAdmin())) { tbody.innerHTML = ''; return; }

    const result = await StorageService.listUsers();
    if (!result.success) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:20px; color:#ff6b6b;">${esc(result.error)}</td></tr>`;
      return;
    }

    tbody.innerHTML = '';
    result.users.forEach(u => {
      const isSelf = this.currentUser && u.id === this.currentUser.id;
      const created = u.createdAt ? String(u.createdAt).slice(0, 10) : '—';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-family: monospace; color: var(--cs2-gold);">${u.id}</td>
        <td><strong>${esc(u.nickname)}</strong>${isSelf ? ' <span class="badge-tag badge-throw">TY</span>' : ''}</td>
        <td>${esc(u.email)}</td>
        <td>
          <select class="user-role-select" data-action="role" ${isSelf ? 'disabled title="Nie możesz zmienić własnej roli"' : ''}>
            <option value="1" ${u.role === Role.USER ? 'selected' : ''}>🎖️ USER</option>
            <option value="2" ${u.role === Role.ADMIN ? 'selected' : ''}>👑 ADMIN</option>
          </select>
        </td>
        <td>${u.lineupsCount ?? 0} <span style="color:var(--cs2-text-dim); font-size:11px;">(od ${esc(created)})</span></td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn-approve" data-action="password">🔑 Nowe hasło</button>
            <button class="btn-delete" data-action="delete" ${isSelf ? 'disabled style="opacity:.4;cursor:not-allowed;"' : ''}>🗑️ Usuń</button>
          </div>
        </td>
      `;

      tr.querySelector('[data-action="role"]').addEventListener('change', async (e) => {
        const newRole = Number(e.target.value);
        const res = await StorageService.updateUser(u.id, { role: newRole });
        if (!res.success) alert(res.error);
        else sound.playSelect();
        this.renderUsersTable();
      });

      tr.querySelector('[data-action="password"]').addEventListener('click', async () => {
        const pw = prompt(`Nowe hasło dla ${u.nickname} (min. 4 znaki):`);
        if (pw === null) return;
        const res = await StorageService.updateUser(u.id, { password: pw });
        if (!res.success) alert(res.error);
        else { sound.playSelect(); alert('Hasło zostało zmienione.'); }
      });

      tr.querySelector('[data-action="delete"]').addEventListener('click', async () => {
        if (isSelf) return;
        if (!confirm(`Usunąć konto ${u.nickname} (${u.email})?\nJego lineupy pozostaną w bazie bez przypisanego autora.`)) return;
        const res = await StorageService.deleteUser(u.id);
        if (!res.success) alert(res.error);
        else { sound.playBack(); await this.reloadLineups(); this.refreshAllViews(); }
        this.renderUsersTable();
      });

      tbody.appendChild(tr);
    });
  }

  setupUsersPanel() {
    const form = document.getElementById('addUserForm');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        nickname: document.getElementById('newUserNick').value,
        email: document.getElementById('newUserEmail').value,
        password: document.getElementById('newUserPassword').value,
        role: Number(document.getElementById('newUserRole').value)
      };
      const res = await StorageService.createUser(payload);
      if (!res.success) { sound.playBack(); alert(res.error); return; }
      sound.playSelect();
      form.reset();
      this.renderUsersTable();
    });
  }

  // =========================================================================
  // WIDOK 3: PANEL MODERACJI & WERYFIKACJI (ADMIN)
  // =========================================================================
  renderAdminTable() {
    const tbody = document.getElementById('adminTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const allLineups = this.lineupManager.lineups;

    if (allLineups.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 20px; color: var(--cs2-text-dim);">Brak zarejestrowanych lineupów w bazie danych.</td></tr>';
      return;
    }

    allLineups.forEach(l => {
      const mapItem = this.maps.find(m => m.id === l.mapId);
      const throwInfo = ThrowTypeLabels[l.throwType] || ThrowTypeLabels[0];
      const statusInfo = StatusLabels[l.status] || StatusLabels[0];

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="font-family: monospace; color: var(--cs2-gold);">${l.id}</td>
        <td><strong>${esc(l.title)}</strong></td>
        <td>${mapItem ? mapItem.displayName : l.mapId}</td>
        <td>${throwInfo.icon} ${throwInfo.short}</td>
        <td><span class="badge-tag ${l.side === 'CT' ? 'badge-side-ct' : 'badge-side-t'}">${l.side}</span> ${l.site}</td>
        <td><span class="badge-tag ${statusInfo.badgeClass}">${statusInfo.icon} ${statusInfo.label}</span></td>
        <td>
          <div style="display: flex; gap: 6px;">
            <button class="btn-approve" data-action="approve" data-id="${l.id}">✓ Zatwierdź</button>
            <button class="btn-reject" data-action="reject" data-id="${l.id}">✕ Odrzuć</button>
            <button class="btn-delete" data-action="delete" data-id="${l.id}">🗑️ Usuń</button>
          </div>
        </td>
      `;

      tr.querySelector('[data-action="approve"]').addEventListener('click', async () => {
        if (await this.changeLineupStatus(l, Status.APPROVED)) sound.playSelect();
      });

      tr.querySelector('[data-action="reject"]').addEventListener('click', async () => {
        if (await this.changeLineupStatus(l, Status.REJECTED)) sound.playBack();
      });

      tr.querySelector('[data-action="delete"]').addEventListener('click', async () => {
        if (confirm(`Czy na pewno chcesz usunąć lineup ID ${l.id} ("${l.title}") z bazy danych?`)) {
          if (await this.removeLineup(l.id)) sound.playBack();
        }
      });

      tbody.appendChild(tr);
    });
  }
}

// Inicjalizacja aplikacji po załadowaniu drzewa DOM
window.addEventListener('DOMContentLoaded', () => {
  const app = new CS2LineupApp();
  app.init();
});
