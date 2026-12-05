// 1. Enregistrement du Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 2. Configuration locale (valeurs par défaut)
const DEFAULT_CONFIG = {
  title: 'Mon Brief',
  city: 'Orléans',
  lat: 47.9029,
  lon: 1.9093
};

function getConfig() {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(localStorage.getItem('brief_config') || '{}') };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function applyConfig() {
  const cfg = getConfig();
  document.getElementById('app-title').textContent = cfg.title;
  document.getElementById('weather-city').textContent = cfg.city;
  document.getElementById('edit-title').value = cfg.title;
  document.getElementById('edit-city').value = cfg.city;
  document.getElementById('edit-lat').value = cfg.lat;
  document.getElementById('edit-lon').value = cfg.lon;
}

// 3. Bouton d'installation PWA en un clic
let deferredPrompt = null;
const installBtn = document.getElementById('install-btn');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.classList.remove('hidden');
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') {
    installBtn.classList.add('hidden');
  }
  deferredPrompt = null;
});

window.addEventListener('appinstalled', () => {
  installBtn.classList.add('hidden');
});

// 4. Mode Gestion (Pop-in mot de passe "admin")
let isAdmin = false;
const configBtn = document.getElementById('config-btn');
const adminPanel = document.getElementById('admin-panel');
const authModal = document.getElementById('auth-modal');
const passwordInput = document.getElementById('admin-password');
const authError = document.getElementById('auth-error');

configBtn.addEventListener('click', () => {
  if (isAdmin) {
    adminPanel.classList.toggle('hidden');
  } else {
    passwordInput.value = '';
    authError.classList.add('hidden');
    authModal.classList.remove('hidden');
    passwordInput.focus();
  }
});

document.getElementById('cancel-auth').addEventListener('click', () => {
  authModal.classList.add('hidden');
});

function checkPassword() {
  if (passwordInput.value === 'admin') {
    isAdmin = true;
    authModal.classList.add('hidden');
    adminPanel.classList.remove('hidden');
  } else {
    authError.classList.remove('hidden');
    passwordInput.select();
  }
}

document.getElementById('confirm-auth').addEventListener('click', checkPassword);
passwordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkPassword();
});

document.getElementById('logout-btn').addEventListener('click', () => {
  isAdmin = false;
  adminPanel.classList.add('hidden');
});

document.getElementById('save-config-btn').addEventListener('click', () => {
  const newConfig = {
    title: document.getElementById('edit-title').value.trim() || DEFAULT_CONFIG.title,
    city: document.getElementById('edit-city').value.trim() || DEFAULT_CONFIG.city,
    lat: parseFloat(document.getElementById('edit-lat').value) || DEFAULT_CONFIG.lat,
    lon: parseFloat(document.getElementById('edit-lon').value) || DEFAULT_CONFIG.lon
  };
  localStorage.setItem('brief_config', JSON.stringify(newConfig));
  applyConfig();
  loadWeather();
  adminPanel.classList.add('hidden');
});

// 5. Date du jour
document.getElementById('current-date').textContent = new Date().toLocaleDateString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long'
});

// 6. Météo via Open-Meteo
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
    const { daily } = await res.json();
    const labels = ["Aujourd'hui", "Demain"];

    container.innerHTML = `<div class="weather-grid">` + labels.map((label, i) => {
      const [icon, desc] = WEATHER_CODES[daily.weathercode[i]] || ['🌡️', 'Variable'];
      const min = Math.round(daily.temperature_2m_min[i]);
      const max = Math.round(daily.temperature_2m_max[i]);
      return `
        <div class="weather-day">
          <div class="muted">${label}</div>
          <div class="weather-icon">${icon}</div>
          <div class="weather-temps">${min}° / ${max}°</div>
          <div class="muted">${desc}</div>
        </div>`;
    }).join('') + `</div>`;
  } catch {
    container.textContent = 'Impossible de charger la météo.';
  }
}

// 7. Calendrier PSG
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
          <div class="match-date">${date}</div>
          <div class="match-teams">${m.homeTeam.shortName} vs ${m.awayTeam.shortName}</div>
          <span class="match-comp">${m.competition.name}</span>
        </div>`;
    }).join('');
  } catch {
    container.innerHTML = '<span class="muted">En attente de la première synchronisation GitHub Actions.</span>';
  }
}

applyConfig();
loadWeather();
loadPSG();
