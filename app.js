// BlondiNews - V0.04
const APP_VERSION = 'V0.04';

// Utilitaires d'affichage (double sécurité attribut HTML hidden + classe CSS .hidden)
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
  toastTimer = setTimeout(() => hideEl(toast), 2800);
}

// 1. Enregistrement du Service Worker
let swRegistration = null;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js?v=0.04').then((reg) => {
    swRegistration = reg;
    updatePushUI();
  });
}

// 2. Configuration locale (notifications à 07:00 par défaut)
const DEFAULT_CONFIG = {
  title: 'BlondiNews',
  city: 'Orléans',
  lat: 47.9029,
  lon: 1.9093,
  notifEnabled: true,
  notifTime: '07:00',
  vapidPublicKey: ''
};

function isValidTimeFormat(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '');
}

function getConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem('blondinews_config') || '{}');
    const merged = { ...DEFAULT_CONFIG, ...saved };
    if (!isValidTimeFormat(merged.notifTime)) merged.notifTime = DEFAULT_CONFIG.notifTime;
    return merged;
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(partial) {
  const current = getConfig();
  const next = { ...current, ...partial };
  const sanitized = {
    title: (next.title || '').trim() || DEFAULT_CONFIG.title,
    city: (next.city || '').trim() || DEFAULT_CONFIG.city,
    lat: Number.isFinite(parseFloat(next.lat)) ? parseFloat(next.lat) : DEFAULT_CONFIG.lat,
    lon: Number.isFinite(parseFloat(next.lon)) ? parseFloat(next.lon) : DEFAULT_CONFIG.lon,
    notifEnabled: Boolean(next.notifEnabled),
    notifTime: isValidTimeFormat(next.notifTime) ? next.notifTime : DEFAULT_CONFIG.notifTime,
    vapidPublicKey: (next.vapidPublicKey || '').trim()
  };
  localStorage.setItem('blondinews_config', JSON.stringify(sanitized));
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

  // Notifications
  document.getElementById('edit-notif-enabled').checked = cfg.notifEnabled;
  document.getElementById('edit-notif-time').value = cfg.notifTime;
  document.getElementById('edit-vapid-key').value = cfg.vapidPublicKey;

  const pill = document.getElementById('notif-pill');
  if (cfg.notifEnabled) {
    pill.textContent = `🔔 ${cfg.notifTime}`;
    showEl(pill);
  } else {
    hideEl(pill);
  }

  // Aperçu de la config serveur (data/config.json)
  const preview = document.getElementById('server-config-preview');
  if (preview) {
    preview.textContent = JSON.stringify({
      notifTime: cfg.notifTime,
      city: cfg.city,
      lat: cfg.lat,
      lon: cfg.lon,
      timezone: 'Europe/Paris'
    }, null, 2);
  }

  updateNotificationPermissionBadge();
}

// 3. Bouton d'installation PWA (1 clic natif + fallback guidé)
let deferredPrompt = null;
const installBtn = document.getElementById('install-btn');
const installModal = document.getElementById('install-modal');

function isStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

if (isStandaloneMode()) {
  hideEl(installBtn);
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (!isStandaloneMode()) showEl(installBtn);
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

document.getElementById('close-install-modal').addEventListener('click', () => hideEl(installModal));

window.addEventListener('appinstalled', () => {
  hideEl(installBtn);
  showToast('BlondiNews installée ✓');
});

// 4. Mode Gestion (Pop-in mot de passe "admin")
let isAdmin = false;
const configBtn = document.getElementById('config-btn');
const adminPanel = document.getElementById('admin-panel');
const adminDot = document.getElementById('admin-dot');
const authModal = document.getElementById('auth-modal');
const passwordInput = document.getElementById('admin-password');
const authError = document.getElementById('auth-error');

function verifyAdminPassword(pwd) {
  return pwd === 'admin';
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

document.getElementById('cancel-auth').addEventListener('click', () => hideEl(authModal));

function checkPassword() {
  if (verifyAdminPassword(passwordInput.value)) {
    isAdmin = true;
    hideEl(authModal);
    showEl(adminPanel);
    showEl(adminDot);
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
  isAdmin = false;
  hideEl(adminPanel);
  hideEl(adminDot);
  showToast('Retour en mode Consultation');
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

// 5. Note du jour (Gestion -> Lecture seule horodatée en Consultation)
function getSavedNote() {
  try {
    return JSON.parse(localStorage.getItem('blondinews_note') || 'null');
  } catch {
    return null;
  }
}

function renderNote() {
  const noteCard = document.getElementById('note-card');
  const noteDisplay = document.getElementById('note-display');
  const noteTs = document.getElementById('note-timestamp');
  const noteInput = document.getElementById('edit-note');
  const saved = getSavedNote();

  if (saved && saved.text) {
    noteDisplay.textContent = saved.text;
    noteTs.textContent = `🕒 ${saved.timestamp}`;
    noteInput.value = saved.text;
    showEl(noteCard);
  } else {
    noteDisplay.textContent = '';
    noteTs.textContent = '';
    noteInput.value = '';
    hideEl(noteCard);
  }
}

document.getElementById('save-note-btn').addEventListener('click', () => {
  const text = document.getElementById('edit-note').value.trim();
  if (!text) {
    localStorage.removeItem('blondinews_note');
    renderNote();
    showToast('Note du jour effacée');
    return;
  }
  const timestamp = new Date().toLocaleString('fr-FR', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
  localStorage.setItem('blondinews_note', JSON.stringify({ text, timestamp }));
  renderNote();
  showToast('Note du jour publiée ✓');
});

document.getElementById('clear-note-btn').addEventListener('click', () => {
  localStorage.removeItem('blondinews_note');
  renderNote();
  showToast('Note effacée');
});

// 6. Notifications matinales (07:00 par défaut, modifiables en Mode Gestion)
let latestWeatherSummary = '';
let latestPsgSummary = '';
let currentSubscriptionJson = '';

function updateNotificationPermissionBadge() {
  const badge = document.getElementById('notif-perm-badge');
  if (!badge) return;
  if (!('Notification' in window)) {
    badge.textContent = 'Non supportées';
    badge.className = 'perm-badge denied';
    return;
  }
  if (Notification.permission === 'granted') {
    badge.textContent = '✅ Autorisées';
    badge.className = 'perm-badge granted';
  } else if (Notification.permission === 'denied') {
    badge.textContent = '🚫 Bloquées';
    badge.className = 'perm-badge denied';
  } else {
    badge.textContent = '⏳ À autoriser';
    badge.className = 'perm-badge';
  }
}

async function ensureNotificationPermission() {
  if (!('Notification' in window)) {
    showToast('Notifications non supportées sur ce navigateur');
    return false;
  }
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') {
    updateNotificationPermissionBadge();
    showToast('Notifications bloquées dans les paramètres Android');
    return false;
  }
  const result = await Notification.requestPermission();
  updateNotificationPermissionBadge();
  return result === 'granted';
}

function buildMorningBriefBody() {
  const parts = [];
  if (latestWeatherSummary) parts.push(latestWeatherSummary);
  if (latestPsgSummary) parts.push(latestPsgSummary);
  const note = getSavedNote();
  if (note && note.text) {
    const shortNote = note.text.length > 70 ? note.text.slice(0, 67) + '...' : note.text;
    parts.push(`📝 ${shortNote}`);
  }
  return parts.length > 0 ? parts.join(' • ') : 'Ouvrez BlondiNews pour consulter votre brief du jour.';
}

async function sendLocalMorningNotification(isTest = false) {
  const allowed = await ensureNotificationPermission();
  if (!allowed) return false;

  const cfg = getConfig();
  const title = isTest ? `${cfg.title} • Test brief (${cfg.notifTime})` : `${cfg.title} • Brief du matin`;
  const body = buildMorningBriefBody();
  const options = {
    body,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: isTest ? 'blondinews-test' : 'blondinews-morning',
    renotify: true,
    vibrate: [120, 60, 120],
    data: { url: './' }
  };

  try {
    const reg = swRegistration || (navigator.serviceWorker && await navigator.serviceWorker.ready);
    if (reg && reg.showNotification) {
      await reg.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
    return true;
  } catch {
    showToast("Erreur lors de l'envoi de la notification");
    return false;
  }
}

document.getElementById('edit-notif-enabled').addEventListener('change', async (e) => {
  const enabled = e.target.checked;
  if (enabled) {
    await ensureNotificationPermission();
  }
  saveConfig({ notifEnabled: enabled });
  applyConfig();
  showToast(enabled ? 'Notifications activées ✓' : 'Notifications désactivées');
});

document.getElementById('save-notif-btn').addEventListener('click', async () => {
  const timeVal = document.getElementById('edit-notif-time').value;
  if (!isValidTimeFormat(timeVal)) {
    showToast('Heure invalide (format HH:MM)');
    return;
  }
  const enabled = document.getElementById('edit-notif-enabled').checked;
  if (enabled) {
    await ensureNotificationPermission();
  }
  saveConfig({ notifTime: timeVal, notifEnabled: enabled });
  applyConfig();
  showToast(`Notification réglée sur ${timeVal} ✓`);
});

document.getElementById('test-notif-btn').addEventListener('click', async () => {
  const ok = await sendLocalMorningNotification(true);
  if (ok) showToast('Notification de test envoyée ✓');
});

// Vérification locale périodique (rattrapage si l'app est ouverte à/après l'heure prévue)
function checkLocalMorningSchedule() {
  const cfg = getConfig();
  if (!cfg.notifEnabled || !('Notification' in window) || Notification.permission !== 'granted') return;

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  if (localStorage.getItem('blondinews_last_notif') === todayKey) return;

  const [targetH, targetM] = cfg.notifTime.split(':').map(Number);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = targetH * 60 + targetM;

  // Déclenche dans une fenêtre de 90 min après l'heure choisie si non encore envoyée aujourd'hui
  if (nowMinutes >= targetMinutes && nowMinutes <= targetMinutes + 90) {
    localStorage.setItem('blondinews_last_notif', todayKey);
    sendLocalMorningNotification(false);
  }
}

// Abonnement Web Push (pour GitHub Actions téléphone verrouillé)
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

async function updatePushUI() {
  const statusEl = document.getElementById('push-status-text');
  const copyBtn = document.getElementById('copy-sub-btn');
  if (!swRegistration || !('PushManager' in window)) {
    if (statusEl) statusEl.textContent = 'Web Push non disponible sur ce navigateur.';
    return;
  }
  const existing = await swRegistration.pushManager.getSubscription();
  if (existing) {
    currentSubscriptionJson = JSON.stringify(existing);
    if (statusEl) statusEl.textContent = '✅ Abonnement Push actif sur cet appareil.';
    showEl(copyBtn);
  } else {
    if (statusEl) statusEl.textContent = 'Aucun abonnement Push actif.';
    hideEl(copyBtn);
  }
}

document.getElementById('subscribe-push-btn').addEventListener('click', async () => {
  const vapidKey = document.getElementById('edit-vapid-key').value.trim();
  if (!vapidKey) {
    showToast('Collez d’abord votre clé publique VAPID');
    return;
  }
  const allowed = await ensureNotificationPermission();
  if (!allowed) return;

  try {
    const reg = swRegistration || await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey)
    });
    saveConfig({ vapidPublicKey: vapidKey });
    currentSubscriptionJson = JSON.stringify(sub);
    await updatePushUI();
    showToast('Push arrière-plan activé ✓');
  } catch {
    showToast('Clé VAPID invalide ou Push refusé');
  }
});

document.getElementById('copy-sub-btn').addEventListener('click', async () => {
  if (!currentSubscriptionJson) return;
  try {
    await navigator.clipboard.writeText(currentSubscriptionJson);
    showToast('Abonnement JSON copié ✓');
  } catch {
    showToast('Copie impossible automatiquement');
  }
});

// 7. Date du jour
document.getElementById('current-date').textContent = new Date().toLocaleDateString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long'
});

// 8. Météo via Open-Meteo
const WEATHER_CODES = {
  0: ['☀️', 'Ensoleillé'], 1: ['🌤️', 'Peu nuageux'], 2: ['⛅', 'Nuageux'],
  3: ['☁️', 'Couvert'], 45: ['🌫️', 'Brouillard'], 48: ['🌫️', 'Brouillard'],
  51: ['🌦️', 'Bruine'], 61: ['🌧️', 'Pluie faible'], 63: ['🌧️', 'Pluie'],
  65: ['🌧️', 'Forte pluie'], 71: ['❄️', 'Neige'], 80: ['🌦️', 'Averses'],
  95: ['⛈️', 'Orage']
};

async function loadWeather() {
  const { lat, lon, city } = getConfig();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=Europe%2FParis&forecast_days=2`;
  const container = document.getElementById('weather-content');

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error();
    const { daily } = await res.json();
    const labels = ["Aujourd'hui", "Demain"];

    const [todayIcon, todayDesc] = WEATHER_CODES[daily.weathercode[0]] || ['🌡️', 'Variable'];
    latestWeatherSummary = `${todayIcon} ${city}: ${Math.round(daily.temperature_2m_min[0])}°/${Math.round(daily.temperature_2m_max[0])}° (${todayDesc})`;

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

// 9. Calendrier PSG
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

    const nextMatch = data.matches[0];
    const nextDate = new Date(nextMatch.utcDate).toLocaleString('fr-FR', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
    latestPsgSummary = `⚽ ${nextMatch.homeTeam.shortName} vs ${nextMatch.awayTeam.shortName} (${nextDate})`;

    container.innerHTML = data.matches.slice(0, 4).map((m) => {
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

// Initialisation garantie en mode Consultation
hideEl(adminPanel);
hideEl(adminDot);
hideEl(authModal);
hideEl(authError);
hideEl(installModal);

applyConfig();
renderNote();
Promise.all([loadWeather(), loadPSG()]).then(() => {
  checkLocalMorningSchedule();
});
setInterval(checkLocalMorningSchedule, 60000);
