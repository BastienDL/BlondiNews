// BlondiNews - V0.03
const APP_VERSION = 'V0.03';
const CONFIG_STORAGE_KEY = 'blondinews_config';
const NOTE_STORAGE_KEY = 'blondinews_daily_note';

// Utilitaires d'affichage (synchronise l'attribut HTML hidden ET la classe CSS .hidden)
function showEl(el) {
  if (!el) return;
  el.hidden = false;
  el.classList.remove('hidden');
}

function hideEl(el) {
  if (!el) return;
  el.hidden = true;
  el.classList.add('hidden');
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  showEl(toast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hideEl(toast), 2400);
}

// 1. Enregistrement du Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js?v=0.03');
}

// 2. Configuration locale (valeurs par défaut)
const DEFAULT_CONFIG = {
  title: 'BlondiNews',
  city: 'Orléans',
  lat: 47.9029,
  lon: 1.9093
};

function getConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '{}');
    return { ...DEFAULT_CONFIG, ...saved };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(newConfig) {
  const sanitized = {
    title: (newConfig.title || '').trim() || DEFAULT_CONFIG.title,
    city: (newConfig.city || '').trim() || DEFAULT_CONFIG.city,
    lat: Number.isFinite(parseFloat(newConfig.lat)) ? parseFloat(newConfig.lat) : DEFAULT_CONFIG.lat,
    lon: Number.isFinite(parseFloat(newConfig.lon)) ? parseFloat(newConfig.lon) : DEFAULT_CONFIG.lon
  };
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
}

function applyConfig() {
  const cfg = getConfig();
  document.title = cfg.title;
  document.getElementById('app-title').textContent = cfg.title;
  document.getElementById('weather-city').textContent = cfg.city;
  document.getElementById('edit-title').value = cfg.title;
  document.getElementById('edit-city').value = cfg.city;
  document.getElementById('edit-lat').value = cfg.lat;
  document.getElementById('edit-lon').value = cfg.lon;
}

// 3. Note du jour (éditable uniquement en Mode Gestion, lecture seule + horodatée en Consultation)
function getDailyNote() {
  try {
    const raw = localStorage.getItem(NOTE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function formatNoteTimestamp(isoDate) {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function saveDailyNote(text) {
  const cleaned = (text || '').trim();
  if (!cleaned) {
    localStorage.removeItem(NOTE_STORAGE_KEY);
    return null;
  }
  const payload = {
    text: cleaned,
    updatedAt: new Date().toISOString()
  };
  localStorage.setItem(NOTE_STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

function renderDailyNote() {
  const note = getDailyNote();
  const display = document.getElementById('note-display');
  const tsBadge = document.getElementById('note-timestamp');
  const input = document.getElementById('note-input');

  if (note) {
    // textContent garantit la protection XSS et la lecture seule stricte
    display.textContent = note.text;
    display.classList.remove('muted');
    tsBadge.textContent = '🕒 ' + formatNoteTimestamp(note.updatedAt);
    showEl(tsBadge);
    input.value = note.text;
  } else {
    display.textContent = 'Aucune note publiée pour le moment.';
    display.classList.add('muted');
    tsBadge.textContent = '';
    hideEl(tsBadge);
    input.value = '';
  }
}

// 4. Bouton d'installation PWA (toujours visible hors mode standalone + 1-clic natif ou guide)
let deferredPrompt = null;
const installBtn = document.getElementById('install-btn');
const installModal = document.getElementById('install-modal');

function isStandalonePWA() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

if (isStandalonePWA()) {
  hideEl(installBtn);
} else {
  showEl(installBtn);
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  showEl(installBtn);
});

installBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      hideEl(installBtn);
      showToast('Installation lancée ✓');
    }
    deferredPrompt = null;
  } else {
    showEl(installModal);
  }
});

document.getElementById('close-install-modal').addEventListener('click', () => {
  hideEl(installModal);
});

installModal.addEventListener('click', (e) => {
  if (e.target === installModal) hideEl(installModal);
});

window.addEventListener('appinstalled', () => {
  hideEl(installBtn);
  hideEl(installModal);
  showToast('BlondiNews installée ✓');
});

// 5. Mode Gestion (Pop-in mot de passe "admin")
let isAdmin = false;
const configBtn = document.getElementById('config-btn');
const adminPanel = document.getElementById('admin-panel');
const authModal = document.getElementById('auth-modal');
const passwordInput = document.getElementById('admin-password');
const authError = document.getElementById('auth-error');

function verifyAdminPassword(pwd) {
  return pwd === 'admin';
}

function setAdminMode(active) {
  isAdmin = active;
  if (active) {
    showEl(adminPanel);
    configBtn.classList.add('active-admin');
  } else {
    hideEl(adminPanel);
    configBtn.classList.remove('active-admin');
  }
}

configBtn.addEventListener('click', () => {
  if (isAdmin) {
    if (adminPanel.hidden) showEl(adminPanel);
    else hideEl(adminPanel);
  } else {
    passwordInput.value = '';
    hideEl(authError);
    showEl(authModal);
    passwordInput.focus();
  }
});

document.getElementById('cancel-auth').addEventListener('click', () => {
  hideEl(authModal);
});

authModal.addEventListener('click', (e) => {
  if (e.target === authModal) hideEl(authModal);
});

function checkPassword() {
  if (verifyAdminPassword(passwordInput.value)) {
    hideEl(authModal);
    setAdminMode(true);
    showToast('Mode Gestion activé');
  } else {
    showEl(authError);
    passwordInput.select();
  }
}

document.getElementById('confirm-auth').addEventListener('click', checkPassword);
passwordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkPassword();
});

document.getElementById('logout-btn').addEventListener('click', () => {
  setAdminMode(false);
  showToast('Retour en mode Consultation');
});

document.getElementById('save-note-btn').addEventListener('click', () => {
  const text = document.getElementById('note-input').value;
  const saved = saveDailyNote(text);
  renderDailyNote();
  showToast(saved ? 'Note du jour publiée ✓' : 'Note effacée');
});

document.getElementById('clear-note-btn').addEventListener('click', () => {
  saveDailyNote('');
  renderDailyNote();
  showToast('Note effacée');
});

document.getElementById('save-config-btn').addEventListener('click', () => {
  saveConfig({
    title: document.getElementById('edit-title').value,
    city: document.getElementById('edit-city').value,
    lat: document.getElementById('edit-lat').value,
    lon: document.getElementById('edit-lon').value
  });
  applyConfig();
  loadWeather();
  showToast('Paramètres enregistrés ✓');
});

// 6. Date du jour
document.getElementById('current-date').textContent = new Date().toLocaleDateString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long'
});

// 7. Météo via Open-Meteo
const WEATHER_CODES = {
  0: ['☀️', 'Ensoleillé'], 1: ['🌤️', 'Peu nuageux'], 2: ['⛅', 'Nuageux'],
  3: ['☁️', 'Couvert'], 45: ['🌫️', 'Brouillard'], 48: ['🌫️', 'Brouillard'],
  51: ['🌦️', 'Bruine'], 61: ['🌧️', 'Pluie faible'], 63: ['🌧️', 'Pluie'],
  65: ['🌧️', 'Forte pluie'], 71: ['❄️', 'Neige'], 80: ['🌦️', 'Averses'],
  95: ['⛈️', 'Orage']
};

async function loadWeather() {
  const { lat, lon } = getConfig();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=Europe%2FParis&forecast_days=2`;
  const container = document.getElementById('weather-content');

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error();
    const { daily } = await res.json();
    const labels = ["Aujourd'hui", "Demain"];

    container.innerHTML = `<div class="weather-grid">` + labels.map((label, i) => {
      const [icon, desc] = WEATHER_CODES[daily.weathercode[i]] || ['🌡️', 'Variable'];
      const min = Math.round(daily.temperature_2m_min[i]);
      const max = Math.round(daily.temperature_2m_max[i]);
      return `
        <div class="weather-day">
          <div class="weather-label">${label}</div>
          <div class="weather-icon">${icon}</div>
          <div class="weather-temps"><span class="temp-min">${min}°</span> / ${max}°</div>
          <div class="weather-desc">${desc}</div>
        </div>`;
    }).join('') + `</div>`;
  } catch {
    container.textContent = 'Impossible de charger la météo.';
  }
}

// 8. Calendrier PSG
async function loadPSG() {
  const container = document.getElementById('psg-content');
  try {
    const res = await fetch('./data/psg.json?t=' + Date.now());
    if (!res.ok) throw new Error();
    const data = await res.json();

    if (!data.matches || data.matches.length === 0) {
      container.textContent = 'Aucun match programmé prochainement.';
      return;
    }

    container.innerHTML = data.matches.slice(0, 4).map(m => {
      const date = new Date(m.utcDate).toLocaleString('fr-FR', {
        weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      return `
        <div class="match-item">
          <div class="match-top">
            <span class="match-date">${date}</span>
            <span class="match-comp">${m.competition.name}</span>
          </div>
          <div class="match-teams">${m.homeTeam.shortName} vs ${m.awayTeam.shortName}</div>
        </div>`;
    }).join('');
  } catch {
    container.innerHTML = '<span class="muted">En attente de la première synchronisation GitHub Actions.</span>';
  }
}

// Initialisation garantie en mode Consultation
setAdminMode(false);
hideEl(authModal);
hideEl(authError);
hideEl(installModal);

applyConfig();
renderDailyNote();
loadWeather();
loadPSG();
