// BlondiNews - V1.5.1
const APP_VERSION = 'V1.5.1';
const NOTE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours
const GIST_FILENAME = 'notes.json';
const GIST_STATUS_FILENAME = 'status.json';
const GIST_BRIEFS_FILENAME = 'briefs.json';
const GIST_POSTCARDS_FILENAME = 'postcards.json';
const GIST_SETTINGS_FILENAME = 'settings.json';
const POSTCARDS_STATE_KEY = 'blondinews_postcards_v150';
const POSTCARD_PHOTO_TTL_MS = 24 * 60 * 60 * 1000; // 24h glissantes
const MEDIA_CACHE_NAME = 'blondinews-media-v150';
const GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const GCAL_TOKEN_KEY = 'blondinews_gcal_token';
const GCAL_CACHE_KEY = 'blondinews_gcal_cache';
const BLONDI_STATUS_KEY = 'blondinews_blondi_status';
const BRIEFS_STATE_KEY = 'blondinews_briefs_v110';

const STATUS_PRESETS = [
  '🏢 Au boulot',
  '💻 En télétravail',
  '⚽ Au soccer',
  '🏋🏼 À la muscu',
  '🚗 En déplacement',
  '🔴🔵 Mode PSG',
  '🏠 Sur le chemin du retour',
  '❤️ Dispo pour toi',
  '🛏️ Je dors'
];

// Utilitaires d'affichage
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
let toastActionHandler = null;
function showToast(message, actionLabel = null, onAction = null) {
  const toast = document.getElementById('toast');
  const msgEl = document.getElementById('toast-message');
  const actBtn = document.getElementById('toast-action');
  if (!toast || !msgEl) return;

  msgEl.textContent = message;
  toastActionHandler = onAction;
  if (actionLabel && onAction) {
    actBtn.textContent = actionLabel;
    showEl(actBtn);
  } else {
    hideEl(actBtn);
  }

  showEl(toast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    hideEl(toast);
    toastActionHandler = null;
  }, actionLabel ? 4200 : 2800);
}

document.getElementById('toast-action').addEventListener('click', () => {
  if (typeof toastActionHandler === 'function') {
    toastActionHandler();
  }
  hideEl(document.getElementById('toast'));
  toastActionHandler = null;
});

function getDateKeyForDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTodayDateKey() {
  return getDateKeyForDate(new Date());
}

function getTomorrowDate(baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + 1);
  return d;
}

// 0. Cockpit HUD : toujours initialisé déplié au lancement
let cockpitCollapsed = false;

function formatCountdownShort(diffMs) {
  const totalMin = Math.max(1, Math.round(diffMs / 60000));
  if (totalMin < 60) return `Dans ${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `Dans ${h}h${String(m).padStart(2, '0')}` : `Dans ${h}h`;
}

function updateHudNextEvent() {
  const evEl = document.getElementById('hud-next-event');
  if (!evEl) return;
  const now = new Date();
  const nowMs = now.getTime();

  const nextToday = (latestTodayCalendarEvents || []).find((ev) => {
    if (!ev.start || !ev.start.dateTime) return false;
    const t = new Date(ev.start.dateTime).getTime();
    return t > nowMs;
  });

  if (nextToday) {
    const diffMs = new Date(nextToday.start.dateTime).getTime() - nowMs;
    const title = (nextToday.summary || 'RDV').slice(0, 26);
    evEl.textContent = `⏳ ${formatCountdownShort(diffMs)} : ${title}`;
    showEl(evEl);
    return;
  }

  if (now.getHours() >= 20 && latestTomorrowCalendarEvents && latestTomorrowCalendarEvents.length > 0) {
    const firstTmrw = latestTomorrowCalendarEvents[0];
    const info = formatEventTimeRange(firstTmrw);
    const title = (firstTmrw.summary || 'RDV').slice(0, 22);
    evEl.textContent = info.isAllDay
      ? `🌙 Demain : ${title}`
      : `🌙 Demain ${info.shortTime} : ${title}`;
    showEl(evEl);
    return;
  }

  evEl.textContent = '';
  hideEl(evEl);
}

function updateHudClock() {
  const clockEl = document.getElementById('hud-clock');
  if (!clockEl) return;
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  updateHudNextEvent();
}

function updateNextMilestoneCountdown() {
  const el = document.getElementById('hud-next-milestone');
  if (!el) return;
  const now = new Date();
  const milestones = [
    { label: '🎂 Anniversaire Ma princesse', month: 1, day: 30 },
    { label: '☕ 1ère rencontre', month: 2, day: 2 },
    { label: '🍣 Anniversaire couple', month: 2, day: 5 },
    { label: '🎉 Anniversaire Blondi', month: 2, day: 12 },
    { label: '💍 PACS bord de Loire', month: 6, day: 1 },
    { label: '🎄 Noël ensemble', month: 12, day: 25 }
  ];
  let best = null;
  milestones.forEach((m) => {
    const diff = dayDiffFromTarget(now, m.month, m.day);
    if (!best || diff < best.diff) {
      best = { ...m, diff };
    }
  });
  if (best) {
    el.textContent = best.diff === 0 ? `${best.label} • Aujourd'hui !` : `${best.label} • J-${best.diff}`;
  }
}

function applyCockpitState() {
  const bodyEl = document.getElementById('cockpit-body');
  const btnEl = document.getElementById('toggle-cockpit-btn');
  if (cockpitCollapsed) {
    hideEl(bodyEl);
    if (btnEl) btnEl.textContent = 'Afficher';
  } else {
    showEl(bodyEl);
    if (btnEl) btnEl.textContent = 'Masquer';
  }
}

document.getElementById('toggle-cockpit-btn').addEventListener('click', () => {
  cockpitCollapsed = !cockpitCollapsed;
  applyCockpitState();
});

// 0b. Statut rapide « Où est Blondi ? » (inclut 🛏️ Je dors en auto la nuit)
function getDefaultRoutineStatus(nowDate = new Date()) {
  const day = nowDate.getDay();
  const hour = nowDate.getHours();
  if (hour >= 23 || hour < 7) return '🛏️ Je dors';
  if (day === 2 && hour >= 11 && hour <= 14) return '⚽ Au soccer';
  if (day === 3 || day === 5) return '💻 En télétravail';
  if (day === 0 || day === 6) return '❤️ Dispo pour toi';
  return '🏢 Au boulot';
}

let blondiStatus = {
  label: getDefaultRoutineStatus(),
  updatedAt: null
};

function loadLocalStatus() {
  try {
    const saved = JSON.parse(localStorage.getItem(BLONDI_STATUS_KEY) || 'null');
    if (saved && saved.label) return saved;
  } catch {}
  return { label: getDefaultRoutineStatus(), updatedAt: null };
}

function saveLocalStatus() {
  localStorage.setItem(BLONDI_STATUS_KEY, JSON.stringify(blondiStatus));
}

function renderBlondiStatus() {
  const pill = document.getElementById('blondi-status-pill');
  const updatedEl = document.getElementById('blondi-status-updated');
  const suggestionEl = document.getElementById('status-suggestion-chip');
  const grid = document.getElementById('status-presets-grid');

  if (pill) pill.textContent = blondiStatus.label || getDefaultRoutineStatus();
  if (updatedEl) {
    if (blondiStatus.updatedAt) {
      const t = new Date(blondiStatus.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      updatedEl.textContent = `Mis à jour à ${t}`;
    } else {
      updatedEl.textContent = 'Statut auto du jour';
    }
  }
  if (suggestionEl) {
    suggestionEl.textContent = `Suggéré : ${getDefaultRoutineStatus()}`;
  }

  if (grid) {
    grid.innerHTML = '';
    STATUS_PRESETS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `status-chip-btn${blondiStatus.label === preset ? ' active' : ''}`;
      btn.textContent = preset;
      btn.addEventListener('click', async () => {
        blondiStatus = { label: preset, updatedAt: Date.now() };
        saveLocalStatus();
        renderBlondiStatus();
        showToast(`Statut : ${preset}`);
        await pushGistState();
      });
      grid.appendChild(btn);
    });
  }
}


// 0c. Système de thèmes (HUD Néon / Sakura) + Canvas animé d'arrière-plan
const THEME_STORAGE_KEY = 'blondinews_theme_v120';
let currentTheme = 'hud';

function getSavedTheme() {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t === 'sakura' || t === 'hud') return t;
  } catch {}
  return 'hud';
}

function applyTheme(themeName, silent = true) {
  currentTheme = themeName === 'sakura' ? 'sakura' : 'hud';
  document.documentElement.setAttribute('data-theme', currentTheme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
  } catch {}

  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', currentTheme === 'sakura' ? '#fff5f8' : '#0b1120');
  }

  const toggleBtn = document.getElementById('theme-toggle-btn');
  if (toggleBtn) {
    toggleBtn.textContent = currentTheme === 'sakura' ? '⚡' : '🌸';
    toggleBtn.title = currentTheme === 'sakura' ? 'Passer au thème HUD Néon' : 'Passer au thème Sakura';
    toggleBtn.setAttribute('aria-label', toggleBtn.title);
  }

  const cockpitImg = document.getElementById('cockpit-img');
  if (cockpitImg) {
    cockpitImg.src = currentTheme === 'sakura'
      ? 'icons/cockpit-sakura.jpg?v=1.5.1'
      : 'icons/cockpit-hud.jpg?v=1.5.1';
    cockpitImg.alt = currentTheme === 'sakura'
      ? 'Cockpit Sakura rosé BlondiNews'
      : 'Cockpit holographique BlondiNews';
  }

  resetCanvasParticles();
  if (!silent) {
    showToast(currentTheme === 'sakura' ? 'Thème Sakura activé 🌸' : 'Thème HUD Néon activé ⚡');
  }
}

document.getElementById('theme-toggle-btn').addEventListener('click', () => {
  applyTheme(currentTheme === 'sakura' ? 'hud' : 'sakura', false);
});

// Moteur Canvas arrière-plan (Sakura : pétales/feuilles de cerisier | HUD : Bitcoin + logos PSG)
const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
let bgParticles = [];
let bgRafId = null;
let bgWidth = window.innerWidth;
let bgHeight = window.innerHeight;

const psgCanvasImg = new Image();
let psgCanvasImgLoaded = false;
psgCanvasImg.onload = () => { psgCanvasImgLoaded = true; };
psgCanvasImg.src = 'https://crests.football-data.org/524.png';

function resizeBgCanvas() {
  if (!bgCanvas || !bgCtx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgWidth = window.innerWidth;
  bgHeight = window.innerHeight;
  bgCanvas.width = Math.floor(bgWidth * dpr);
  bgCanvas.height = Math.floor(bgHeight * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function createBgParticle(randomY = false) {
  if (currentTheme === 'sakura') {
    const r = Math.random();
    const kind = r < 0.24 ? 'blossom' : (r < 0.42 ? 'leaf' : 'petal');
    return {
      kind,
      x: Math.random() * bgWidth,
      y: randomY ? Math.random() * bgHeight : -28 - Math.random() * 70,
      size: kind === 'blossom' ? (15 + Math.random() * 9) : (kind === 'leaf' ? (12 + Math.random() * 7) : (13 + Math.random() * 10)),
      speedY: 0.55 + Math.random() * 0.85,
      swayAmp: 0.45 + Math.random() * 0.95,
      swayFreq: 0.009 + Math.random() * 0.013,
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.026,
      alpha: 0.45 + Math.random() * 0.33
    };
  }
  const isBtc = Math.random() < 0.52;
  return {
    kind: isBtc ? 'btc' : 'psg',
    x: Math.random() * bgWidth,
    y: randomY ? Math.random() * bgHeight : -40 - Math.random() * 90,
    size: isBtc ? (19 + Math.random() * 11) : (22 + Math.random() * 14),
    speedY: 0.55 + Math.random() * 0.85,
    swayAmp: 0.28 + Math.random() * 0.55,
    swayFreq: 0.006 + Math.random() * 0.01,
    phase: Math.random() * Math.PI * 2,
    angle: (Math.random() - 0.5) * 0.45,
    spin: (Math.random() - 0.5) * 0.014,
    alpha: isBtc ? (0.16 + Math.random() * 0.12) : (0.30 + Math.random() * 0.22)
  };
}

function resetCanvasParticles() {
  if (!bgCanvas || !bgCtx) return;
  const count = currentTheme === 'sakura' ? 32 : 24;
  bgParticles = [];
  for (let i = 0; i < count; i++) {
    bgParticles.push(createBgParticle(true));
  }
}

function drawSakuraPetal(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = p.alpha;
  ctx.shadowColor = 'rgba(236, 72, 153, 0.28)';
  ctx.shadowBlur = 4;
  const s = p.size;

  if (p.kind === 'leaf') {
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.72, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(22, 163, 74, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, 0);
    ctx.lineTo(s * 0.55, 0);
    ctx.stroke();
  } else if (p.kind === 'blossom') {
    for (let k = 0; k < 5; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI * 2) / 5);
      const grad = ctx.createRadialGradient(0, -s * 0.25, s * 0.05, 0, -s * 0.35, s * 0.55);
      grad.addColorStop(0, '#fff1f5');
      grad.addColorStop(0.55, '#f9a8d4');
      grad.addColorStop(1, '#ec4899');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.36, s * 0.22, s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const grad = ctx.createRadialGradient(0, -s * 0.2, s * 0.08, 0, 0, s);
    grad.addColorStop(0, '#fff1f5');
    grad.addColorStop(0.5, '#f9a8d4');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.68);
    ctx.bezierCurveTo(s * 0.7, -s * 0.55, s * 0.62, s * 0.48, 0, s * 0.76);
    ctx.bezierCurveTo(-s * 0.62, s * 0.48, -s * 0.7, -s * 0.55, 0, -s * 0.68);
    ctx.fill();
  }
  ctx.restore();
}

function drawBitcoinCoin(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = p.alpha;
  ctx.shadowColor = 'rgba(180, 130, 50, 0.18)';
  ctx.shadowBlur = 2;
  const r = p.size * 0.5;
  ctx.fillStyle = 'rgba(180, 130, 50, 0.12)';
  ctx.strokeStyle = 'rgba(217, 169, 84, 0.72)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e5c07b';
  ctx.font = `600 ${Math.round(r * 1.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₿', 0, 1);
  ctx.restore();
}

function drawPsgEmblem(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = p.alpha;
  ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
  ctx.shadowBlur = 6;
  const s = p.size;
  if (psgCanvasImgLoaded && psgCanvasImg.complete && psgCanvasImg.naturalWidth > 0) {
    ctx.drawImage(psgCanvasImg, -s * 0.5, -s * 0.5, s, s);
  } else {
    const r = s * 0.5;
    ctx.fillStyle = '#004170';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#da291c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(-r * 0.42, r * 0.5);
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.42, r * 0.5);
    ctx.moveTo(-r * 0.25, r * 0.12);
    ctx.lineTo(r * 0.25, r * 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

function animateBgCanvas() {
  if (!bgCanvas || !bgCtx || document.hidden) {
    bgRafId = null;
    return;
  }
  bgCtx.clearRect(0, 0, bgWidth, bgHeight);

  for (let i = 0; i < bgParticles.length; i++) {
    const p = bgParticles[i];
    p.y += p.speedY;
    p.phase += p.swayFreq;
    p.x += Math.sin(p.phase) * p.swayAmp;
    p.angle += p.spin;

    if (p.y > bgHeight + 36) {
      bgParticles[i] = createBgParticle(false);
      continue;
    }
    if (p.x < -36) p.x = bgWidth + 24;
    if (p.x > bgWidth + 36) p.x = -24;

    if (currentTheme === 'sakura') {
      drawSakuraPetal(bgCtx, p);
    } else if (p.kind === 'btc') {
      drawBitcoinCoin(bgCtx, p);
    } else {
      drawPsgEmblem(bgCtx, p);
    }
  }

  bgRafId = requestAnimationFrame(animateBgCanvas);
}

function startBgCanvas() {
  if (!bgCanvas || !bgCtx) return;
  resizeBgCanvas();
  if (bgParticles.length === 0) resetCanvasParticles();
  if (!bgRafId && !document.hidden) {
    bgRafId = requestAnimationFrame(animateBgCanvas);
  }
}

window.addEventListener('resize', resizeBgCanvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && bgRafId) {
    cancelAnimationFrame(bgRafId);
    bgRafId = null;
  } else if (!document.hidden && !bgRafId) {
    startBgCanvas();
  }
});

// 1. Enregistrement du Service Worker
let swRegistration = null;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js?v=1.5.1').then((reg) => {
    swRegistration = reg;
    updatePushUI();
  });
}

// 2. Configuration locale
const DEFAULT_CONFIG = {
  title: 'BlondiNews',
  city: 'Orléans',
  lat: 47.9029,
  lon: 1.9093,
  notifEnabled: true,
  notifTime: '07:00',
  vapidPublicKey: '',
  gistToken: '',
  gistId: '',
  gcalClientId: '',
  customDockLabel: 'Actions',
  customDockUrl: 'https://github.com/BastienDL/BlondiNews/actions',
  sharedSettingsUpdatedAt: 0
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
    vapidPublicKey: (next.vapidPublicKey || '').trim(),
    gistToken: (next.gistToken || '').trim(),
    gistId: (next.gistId || '').trim(),
    gcalClientId: (next.gcalClientId || '').trim(),
    customDockLabel: (next.customDockLabel || '').trim() || DEFAULT_CONFIG.customDockLabel,
    customDockUrl: /^https?:\/\//i.test((next.customDockUrl || '').trim())
      ? next.customDockUrl.trim()
      : DEFAULT_CONFIG.customDockUrl,
    sharedSettingsUpdatedAt: Number.isFinite(Number(next.sharedSettingsUpdatedAt))
      ? Number(next.sharedSettingsUpdatedAt)
      : 0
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

  document.getElementById('edit-custom-dock-label').value = cfg.customDockLabel;
  document.getElementById('edit-custom-dock-url').value = cfg.customDockUrl;
  const dockCustomLink = document.getElementById('dock-custom-link');
  const dockCustomLabel = document.getElementById('dock-custom-label');
  if (dockCustomLink) dockCustomLink.href = cfg.customDockUrl;
  if (dockCustomLabel) dockCustomLabel.textContent = cfg.customDockLabel;

  document.getElementById('edit-notif-enabled').checked = cfg.notifEnabled;
  document.getElementById('edit-notif-time').value = cfg.notifTime;
  document.getElementById('edit-vapid-key').value = cfg.vapidPublicKey;

  document.getElementById('edit-gist-token').value = cfg.gistToken;
  document.getElementById('edit-gist-id').value = cfg.gistId;
  const disconnectGistBtn = document.getElementById('disconnect-gist-btn');
  const syncNowBtn = document.getElementById('sync-now-btn');
  const pairingLinkBox = document.getElementById('pairing-link-box');
  if (cfg.gistToken && cfg.gistId) {
    showEl(disconnectGistBtn);
    showEl(syncNowBtn);
    showEl(pairingLinkBox);
  } else {
    hideEl(disconnectGistBtn);
    hideEl(syncNowBtn);
    hideEl(pairingLinkBox);
  }

  document.getElementById('edit-gcal-client-id').value = cfg.gcalClientId;
  updateGoogleCalendarStatusUI();

  const pill = document.getElementById('notif-pill');
  if (cfg.notifEnabled) {
    pill.textContent = `🔔 ${cfg.notifTime}`;
    showEl(pill);
  } else {
    hideEl(pill);
  }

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
  updateGistStatusUI();
  renderBriefEditors();
}

// 3. Bouton d'installation PWA
let deferredPrompt = null;
const installBtn = document.getElementById('install-btn');
const installModal = document.getElementById('install-modal');

function isStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

if (isStandaloneMode()) hideEl(installBtn);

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

// 4. Mode Gestion (Pop-in mot de passe "admin" + 3 onglets)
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

function switchAdminTab(tabName) {
  ['notes', 'postcard', 'notifs', 'app'].forEach((name) => {
    const btn = document.getElementById(`tab-btn-${name}`);
    const panel = document.getElementById(`tab-panel-${name}`);
    const isActive = name === tabName;
    if (btn) {
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }
    if (panel) {
      if (isActive) showEl(panel);
      else hideEl(panel);
    }
  });
  if (tabName === 'notifs') renderBriefEditors();
}

['notes', 'postcard', 'notifs', 'app'].forEach((name) => {
  document.getElementById(`tab-btn-${name}`).addEventListener('click', () => switchAdminTab(name));
});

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
    switchAdminTab('notes');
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
  resetNoteForm();
  showToast('Retour en mode Consultation');
});

document.getElementById('save-config-btn').addEventListener('click', async () => {
  saveConfig({
    title: document.getElementById('edit-title').value,
    city: document.getElementById('edit-city').value,
    lat: document.getElementById('edit-lat').value,
    lon: document.getElementById('edit-lon').value,
    customDockLabel: document.getElementById('edit-custom-dock-label').value,
    customDockUrl: document.getElementById('edit-custom-dock-url').value,
    sharedSettingsUpdatedAt: Date.now()
  });
  applyConfig();
  loadWeather();
  showToast('Paramètres enregistrés ✓');
  await pushGistState();
});

// 5. Système de Gestion des Notes + Synchro Gist privé (notes.json + status.json + briefs.json)
let notes = [];
let editingNoteId = null;

function isNoteExpired(note, now = Date.now()) {
  if (note.keep) return false;
  return now - note.createdAt >= NOTE_TTL_MS;
}

function getRemainingDays(note, now = Date.now()) {
  const remainingMs = Math.max(0, NOTE_TTL_MS - (now - note.createdAt));
  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

function sortNotes(list) {
  return [...list].sort((a, b) => {
    if (a.keep !== b.keep) return a.keep ? -1 : 1;
    return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
  });
}

function purgeExpiredNotes(list) {
  const now = Date.now();
  const active = list.filter((n) => !isNoteExpired(n, now));
  return { active, purgedCount: list.length - active.length };
}

function loadLocalNotes() {
  try {
    const raw = localStorage.getItem('blondinews_notes');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function saveLocalNotes() {
  localStorage.setItem('blondinews_notes', JSON.stringify(notes));
  renderBriefEditors();
  if (typeof renderTodayLoveCard === 'function' && lovePhrasesPool.length > 0) {
    renderTodayLoveCard();
    renderPostcardAdminUI();
  }
}

function updateGistStatusUI(customLabel = null) {
  const statusEl = document.getElementById('gist-sync-status');
  if (!statusEl) return;
  if (customLabel) {
    statusEl.textContent = customLabel;
    return;
  }
  const cfg = getConfig();
  statusEl.textContent = (cfg.gistToken && cfg.gistId) ? '☁️ Gist privé connecté' : '📱 Stockage local';
}

let isGistSyncInFlight = false;
let lastGistSyncAt = 0;

function encodeBase64UrlUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64UrlUtf8(b64url) {
  const base64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const bin = atob(base64 + pad);
  const bytes = Uint8Array.from([...bin].map((c) => c.charCodeAt(0)));
  return new TextDecoder().decode(bytes);
}

function buildPairingLink() {
  const cfg = getConfig();
  if (!cfg.gistToken || !cfg.gistId) return '';
  const payload = {
    t: cfg.gistToken,
    g: cfg.gistId,
    c: cfg.gcalClientId || ''
  };
  const encoded = encodeBase64UrlUtf8(JSON.stringify(payload));
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}#pair=${encoded}`;
}

function consumePairingLinkFromHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#pair=')) return false;
  const rawCode = hash.slice('#pair='.length).trim();
  try {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch {}
  if (!rawCode) return false;
  try {
    const parsed = JSON.parse(decodeBase64UrlUtf8(rawCode));
    if (parsed && parsed.t && parsed.g) {
      const patch = { gistToken: String(parsed.t).trim(), gistId: String(parsed.g).trim() };
      if (parsed.c) patch.gcalClientId = String(parsed.c).trim();
      saveConfig(patch);
      return true;
    }
  } catch {}
  return false;
}

function buildSharedSettingsPayload() {
  const cfg = getConfig();
  return {
    title: cfg.title,
    city: cfg.city,
    lat: cfg.lat,
    lon: cfg.lon,
    notifEnabled: cfg.notifEnabled,
    notifTime: cfg.notifTime,
    customDockLabel: cfg.customDockLabel,
    customDockUrl: cfg.customDockUrl,
    updatedAt: cfg.sharedSettingsUpdatedAt || Date.now()
  };
}

// Correctif anti-troncature Gist (> 1 Mo) : lit le flux brut complet via raw_url quand truncated === true
async function readGistFileContent(fileObj) {
  if (!fileObj) return null;
  if (fileObj.truncated && fileObj.raw_url) {
    const rawRes = await fetch(fileObj.raw_url, { cache: 'no-store' });
    if (rawRes.ok) {
      return await rawRes.text();
    }
  }
  return typeof fileObj.content === 'string' ? fileObj.content : null;
}

function setSyncButtonSpinning(spinning) {
  const btn = document.getElementById('sync-now-btn');
  if (!btn) return;
  btn.classList.toggle('is-syncing', Boolean(spinning));
}

async function syncFromGist(silent = true) {
  const cfg = getConfig();
  if (!cfg.gistToken || !cfg.gistId) return false;
  if (isGistSyncInFlight) return false;
  isGistSyncInFlight = true;
  setSyncButtonSpinning(true);
  updateGistStatusUI('🔄 Synchronisation Gist...');
  try {
    const res = await fetch(`https://api.github.com/gists/${cfg.gistId}`, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${cfg.gistToken}`,
        Accept: 'application/vnd.github+json'
      }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const gFiles = data.files || {};

    let shouldReloadWeather = false;

    const settingsRaw = await readGistFileContent(gFiles[GIST_SETTINGS_FILENAME]);
    if (settingsRaw) {
      try {
        const remoteSettings = JSON.parse(settingsRaw);
        const remoteTs = Number(remoteSettings && remoteSettings.updatedAt || 0);
        const localTs = Number(cfg.sharedSettingsUpdatedAt || 0);
        if (remoteSettings && typeof remoteSettings === 'object' && remoteTs > localTs) {
          const prevCity = cfg.city;
          const prevLat = cfg.lat;
          const prevLon = cfg.lon;
          saveConfig({
            title: remoteSettings.title || cfg.title,
            city: remoteSettings.city || cfg.city,
            lat: remoteSettings.lat !== undefined ? remoteSettings.lat : cfg.lat,
            lon: remoteSettings.lon !== undefined ? remoteSettings.lon : cfg.lon,
            notifEnabled: remoteSettings.notifEnabled !== undefined ? Boolean(remoteSettings.notifEnabled) : cfg.notifEnabled,
            notifTime: isValidTimeFormat(remoteSettings.notifTime) ? remoteSettings.notifTime : cfg.notifTime,
            customDockLabel: remoteSettings.customDockLabel || cfg.customDockLabel,
            customDockUrl: remoteSettings.customDockUrl || cfg.customDockUrl,
            sharedSettingsUpdatedAt: remoteTs
          });
          applyConfig();
          const updatedCfg = getConfig();
          if (updatedCfg.city !== prevCity || updatedCfg.lat !== prevLat || updatedCfg.lon !== prevLon) {
            shouldReloadWeather = true;
          }
        }
      } catch {}
    }

    const notesRaw = await readGistFileContent(gFiles[GIST_FILENAME]);
    if (notesRaw) {
      try {
        const remoteNotes = JSON.parse(notesRaw);
        if (Array.isArray(remoteNotes)) {
          const { active, purgedCount } = purgeExpiredNotes(remoteNotes);
          notes = sortNotes(active);
          saveLocalNotes();
          renderNotes();
          if (purgedCount > 0) await pushGistState();
        }
      } catch {}
    }

    const statusRaw = await readGistFileContent(gFiles[GIST_STATUS_FILENAME]);
    if (statusRaw) {
      try {
        const remoteStatus = JSON.parse(statusRaw);
        if (remoteStatus && remoteStatus.label) {
          blondiStatus = remoteStatus;
          saveLocalStatus();
          renderBlondiStatus();
        }
      } catch {}
    }

    const briefsRaw = await readGistFileContent(gFiles[GIST_BRIEFS_FILENAME]);
    if (briefsRaw) {
      try {
        const remoteBriefs = JSON.parse(briefsRaw);
        if (remoteBriefs && typeof remoteBriefs === 'object') {
          briefsState = { ...briefsState, ...remoteBriefs };
          pruneOldBriefsState();
          saveBriefsState();
          renderBriefEditors();
        }
      } catch {}
    }

    const postcardsRaw = await readGistFileContent(gFiles[GIST_POSTCARDS_FILENAME]);
    if (postcardsRaw) {
      try {
        const remotePc = JSON.parse(postcardsRaw);
        if (remotePc && typeof remotePc === 'object') {
          mergeRemotePostcardsState(remotePc);
          saveLocalPostcardsState();
          renderTodayLoveCard();
          renderPostcardAdminUI();
          renderSouvenirsGallery();
        }
      } catch {}
    } else if (lovePhrasesPool.length > 0) {
      renderTodayLoveCard();
    }

    if (shouldReloadWeather) {
      loadWeather();
    }

    lastGistSyncAt = Date.now();
    updateGistStatusUI('☁️ Synchronisé avec Gist');
    if (!silent) showToast('Données synchronisées ✓');
    return true;
  } catch {
    updateGistStatusUI('⚠️ Erreur synchro Gist (mode local)');
    if (!silent) showToast('Erreur de synchronisation Gist');
    return false;
  } finally {
    isGistSyncInFlight = false;
    setSyncButtonSpinning(false);
  }
}

function triggerAutoResyncIfNeeded() {
  if (document.hidden) return;
  const cfg = getConfig();
  if (!cfg.gistToken || !cfg.gistId) return;
  if (Date.now() - lastGistSyncAt < 12000) return;
  syncFromGist(true);
}

async function pushGistState() {
  const cfg = getConfig();
  if (!cfg.gistToken) return false;

  const payload = {
    description: 'BlondiNews - Sauvegarde privée (notes + postcards + status + briefs + settings)',
    public: false,
    files: {
      [GIST_FILENAME]: { content: JSON.stringify(notes, null, 2) },
      [GIST_POSTCARDS_FILENAME]: { content: JSON.stringify(postcardsState, null, 2) },
      [GIST_STATUS_FILENAME]: { content: JSON.stringify(blondiStatus, null, 2) },
      [GIST_BRIEFS_FILENAME]: { content: JSON.stringify(briefsState, null, 2) },
      [GIST_SETTINGS_FILENAME]: { content: JSON.stringify(buildSharedSettingsPayload(), null, 2) }
    }
  };

  try {
    updateGistStatusUI('☁️ Enregistrement Gist...');
    const isCreate = !cfg.gistId;
    const url = isCreate ? 'https://api.github.com/gists' : `https://api.github.com/gists/${cfg.gistId}`;
    const res = await fetch(url, {
      method: isCreate ? 'POST' : 'PATCH',
      headers: {
        Authorization: `Bearer ${cfg.gistToken}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (isCreate && data.id) {
      saveConfig({ gistId: data.id });
      applyConfig();
    }
    lastGistSyncAt = Date.now();
    updateGistStatusUI('☁️ Synchronisé avec Gist');
    return true;
  } catch {
    updateGistStatusUI('⚠️ Échec envoi Gist (sauvé en local)');
    return false;
  }
}

function resetNoteForm() {
  editingNoteId = null;
  document.getElementById('note-input').value = '';
  document.getElementById('note-keep-toggle').checked = false;
  document.getElementById('note-form-title').textContent = 'Nouvelle note';
  document.getElementById('save-note-btn').textContent = 'Ajouter la note';
  hideEl(document.getElementById('cancel-edit-note-btn'));
}

function formatNoteDate(ts) {
  return new Date(ts).toLocaleString('fr-FR', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

function createBadgeEl(note) {
  const badge = document.createElement('span');
  if (note.keep) {
    badge.className = 'note-badge keep';
    badge.textContent = '📌 À conserver';
  } else {
    const days = getRemainingDays(note);
    badge.className = days <= 1 ? 'note-badge ttl-warn' : 'note-badge ttl';
    badge.textContent = `⏳ J-${days}`;
  }
  return badge;
}

function renderNotes() {
  const sorted = sortNotes(notes);
  const notesCard = document.getElementById('notes-card');
  const displayList = document.getElementById('notes-display-list');
  const countBadge = document.getElementById('notes-count-badge');
  const adminList = document.getElementById('admin-notes-list');

  displayList.innerHTML = '';
  if (sorted.length === 0) {
    hideEl(notesCard);
  } else {
    countBadge.textContent = `${sorted.length} active${sorted.length > 1 ? 's' : ''}`;
    sorted.forEach((note) => {
      const item = document.createElement('article');
      item.className = `note-item${note.keep ? ' kept' : ''}`;

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const dateSpan = document.createElement('span');
      dateSpan.className = 'note-date';
      dateSpan.textContent = `🕒 ${formatNoteDate(note.updatedAt || note.createdAt)}`;
      meta.appendChild(dateSpan);
      meta.appendChild(createBadgeEl(note));

      const body = document.createElement('p');
      body.className = 'note-text';
      body.textContent = note.text;

      item.appendChild(meta);
      item.appendChild(body);
      displayList.appendChild(item);
    });
    showEl(notesCard);
  }

  adminList.innerHTML = '';
  if (sorted.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted small-text';
    empty.textContent = 'Aucune note active pour le moment.';
    adminList.appendChild(empty);
    return;
  }

  sorted.forEach((note) => {
    const row = document.createElement('div');
    row.className = 'admin-note-row';

    const preview = document.createElement('div');
    preview.className = 'admin-note-preview';
    preview.textContent = note.text;

    const actions = document.createElement('div');
    actions.className = 'admin-note-actions';
    actions.appendChild(createBadgeEl(note));

    const btns = document.createElement('div');
    btns.className = 'admin-note-btns';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-mini';
    editBtn.textContent = '✏️ Modifier';
    editBtn.addEventListener('click', () => startEditNote(note.id));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-mini danger';
    delBtn.textContent = '🗑️';
    delBtn.setAttribute('aria-label', 'Supprimer la note');
    delBtn.addEventListener('click', () => deleteNote(note.id));

    btns.appendChild(editBtn);
    btns.appendChild(delBtn);
    actions.appendChild(btns);

    row.appendChild(preview);
    row.appendChild(actions);
    adminList.appendChild(row);
  });
}

function startEditNote(id) {
  const note = notes.find((n) => n.id === id);
  if (!note) return;
  editingNoteId = id;
  document.getElementById('note-input').value = note.text;
  document.getElementById('note-keep-toggle').checked = Boolean(note.keep);
  document.getElementById('note-form-title').textContent = 'Modifier la note';
  document.getElementById('save-note-btn').textContent = 'Enregistrer la modification';
  showEl(document.getElementById('cancel-edit-note-btn'));
  document.getElementById('note-input').focus();
}

async function deleteNote(id) {
  const index = notes.findIndex((n) => n.id === id);
  if (index === -1) return;
  const [removed] = notes.splice(index, 1);
  if (editingNoteId === id) resetNoteForm();
  saveLocalNotes();
  renderNotes();
  pushGistState();

  showToast('Note supprimée', 'Annuler', () => {
    notes.splice(index, 0, removed);
    saveLocalNotes();
    renderNotes();
    pushGistState();
    showToast('Note restaurée ✓');
  });
}

document.getElementById('cancel-edit-note-btn').addEventListener('click', resetNoteForm);

document.getElementById('save-note-btn').addEventListener('click', async () => {
  const text = document.getElementById('note-input').value.trim();
  const keep = document.getElementById('note-keep-toggle').checked;
  if (!text) {
    showToast('Écrivez un texte avant de valider');
    return;
  }

  const now = Date.now();
  if (editingNoteId) {
    const target = notes.find((n) => n.id === editingNoteId);
    if (target) {
      target.text = text;
      target.keep = keep;
      target.updatedAt = now;
    }
    resetNoteForm();
    showToast('Note modifiée ✓');
  } else {
    notes.unshift({
      id: 'note_' + now + '_' + Math.random().toString(36).slice(2, 6),
      text,
      keep,
      createdAt: now,
      updatedAt: now
    });
    resetNoteForm();
    showToast(keep ? 'Note ajoutée (📌 conservée) ✓' : 'Note ajoutée (7 jours) ✓');
  }

  saveLocalNotes();
  renderNotes();
  await pushGistState();
});

document.getElementById('connect-gist-btn').addEventListener('click', async () => {
  const token = document.getElementById('edit-gist-token').value.trim();
  const gistId = document.getElementById('edit-gist-id').value.trim();
  if (!token) {
    showToast('Collez votre token GitHub (scope gist)');
    return;
  }
  saveConfig({ gistToken: token, gistId });
  applyConfig();

  const ok = gistId ? await syncFromGist() : await pushGistState();
  showToast(ok ? 'Gist privé synchronisé ✓' : 'Erreur : vérifiez le token ou l’ID Gist');
});

document.getElementById('disconnect-gist-btn').addEventListener('click', () => {
  saveConfig({ gistToken: '', gistId: '' });
  applyConfig();
  showToast('Gist déconnecté (données gardées en local)');
});

document.getElementById('sync-now-btn').addEventListener('click', async () => {
  await Promise.all([syncFromGist(false), loadWeather(), loadPSG()]);
  updateHudClock();
});

document.getElementById('copy-pairing-link-btn').addEventListener('click', async () => {
  const link = buildPairingLink();
  if (!link) {
    showToast('Connectez d’abord votre Gist privé');
    return;
  }
  try {
    await navigator.clipboard.writeText(link);
    showToast('Lien d’appairage copié 🔗 Envoyez-le au 2e téléphone');
  } catch {
    window.prompt('Copiez ce lien d’appairage privé :', link);
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) triggerAutoResyncIfNeeded();
});
window.addEventListener('focus', triggerAutoResyncIfNeeded);
window.addEventListener('online', triggerAutoResyncIfNeeded);

// 6. Google Agenda (OAuth 2.0 GIS + Google Calendar API v3)
let gcalTokenClient = null;
let latestCalendarLines = [];
let latestTodayCalendarEvents = [];
let latestTomorrowCalendarEvents = [];

function getStoredGcalToken() {
  try {
    const raw = JSON.parse(localStorage.getItem(GCAL_TOKEN_KEY) || 'null');
    if (raw && raw.accessToken && raw.expiresAt > Date.now() + 60000) {
      return raw.accessToken;
    }
  } catch {}
  return null;
}

function saveGcalToken(accessToken, expiresInSec) {
  const expiresAt = Date.now() + (Number(expiresInSec || 3500) * 1000);
  localStorage.setItem(GCAL_TOKEN_KEY, JSON.stringify({ accessToken, expiresAt }));
}

function clearGcalSession() {
  localStorage.removeItem(GCAL_TOKEN_KEY);
  localStorage.removeItem(GCAL_CACHE_KEY);
  latestCalendarLines = [];
}

function getCachedTodayEvents() {
  try {
    const cached = JSON.parse(localStorage.getItem(GCAL_CACHE_KEY) || 'null');
    if (cached && cached.dateKey === getTodayDateKey() && Array.isArray(cached.events)) {
      return cached;
    }
  } catch {}
  return null;
}

function saveCachedTodayEvents(events) {
  localStorage.setItem(GCAL_CACHE_KEY, JSON.stringify({
    dateKey: getTodayDateKey(),
    updatedAt: Date.now(),
    events
  }));
}

function updateGoogleCalendarStatusUI() {
  const cfg = getConfig();
  const badge = document.getElementById('gcal-status-badge');
  const disconnectBtn = document.getElementById('disconnect-gcal-btn');
  const refreshBtn = document.getElementById('gcal-refresh-btn');
  const hasToken = Boolean(getStoredGcalToken());

  if (!cfg.gcalClientId) {
    if (badge) {
      badge.textContent = '⏳ Non configuré';
      badge.className = 'perm-badge';
    }
    hideEl(disconnectBtn);
    hideEl(refreshBtn);
    return;
  }

  showEl(disconnectBtn);
  showEl(refreshBtn);
  if (badge) {
    if (hasToken) {
      badge.textContent = '✅ Connecté';
      badge.className = 'perm-badge granted';
    } else {
      badge.textContent = '🔑 Session à actualiser';
      badge.className = 'perm-badge';
    }
  }
}

function formatEventTimeRange(ev) {
  if (ev.start && ev.start.date && !ev.start.dateTime) {
    return { label: 'Journée entière', shortTime: 'Journée', isAllDay: true, isPast: false };
  }
  const start = new Date(ev.start.dateTime);
  const end = ev.end && ev.end.dateTime ? new Date(ev.end.dateTime) : null;
  const fmt = (d) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const shortTime = fmt(start);
  const label = end ? `${fmt(start)} – ${fmt(end)}` : shortTime;
  const isPast = end ? end.getTime() < Date.now() : start.getTime() < Date.now();
  return { label, shortTime, isAllDay: false, isPast };
}

function buildCalendarNotificationLines(events) {
  if (!events || events.length === 0) {
    return ["📅 Aujourd'hui : Aucun RDV"];
  }
  return events.slice(0, 4).map((ev) => {
    const info = formatEventTimeRange(ev);
    const title = ev.summary || '(Sans titre)';
    return info.isAllDay
      ? `📅 Aujourd'hui : Journée • ${title}`
      : `📅 Aujourd'hui : ${info.shortTime} • ${title}`;
  });
}

function splitEventsTodayTomorrow(allEvents) {
  const now = new Date();
  const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0).getTime();
  const tomorrowKey = `${new Date(startOfTomorrow).getFullYear()}-${String(new Date(startOfTomorrow).getMonth() + 1).padStart(2, '0')}-${String(new Date(startOfTomorrow).getDate()).padStart(2, '0')}`;
  const todayList = [];
  const tomorrowList = [];

  (allEvents || []).forEach((ev) => {
    if (ev.start && ev.start.date && !ev.start.dateTime) {
      if (ev.start.date === tomorrowKey) tomorrowList.push(ev);
      else todayList.push(ev);
    } else if (ev.start && ev.start.dateTime) {
      const t = new Date(ev.start.dateTime).getTime();
      if (t >= startOfTomorrow) tomorrowList.push(ev);
      else todayList.push(ev);
    }
  });
  return { todayList, tomorrowList };
}

function getTomorrowPsgMatchReminder() {
  if (!Array.isArray(cachedPsgMatches) || cachedPsgMatches.length === 0) return '';
  const tmrw = new Date();
  tmrw.setDate(tmrw.getDate() + 1);
  const match = cachedPsgMatches.find((m) => {
    const d = new Date(m.utcDate);
    return d.getFullYear() === tmrw.getFullYear() &&
           d.getMonth() === tmrw.getMonth() &&
           d.getDate() === tmrw.getDate();
  });
  if (!match) return '';
  const heure = new Date(match.utcDate).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const home = (match.homeTeam && (match.homeTeam.shortName || match.homeTeam.name)) || 'PSG';
  const away = (match.awayTeam && (match.awayTeam.shortName || match.awayTeam.name)) || 'Adversaire';
  return `⚽ Rappel PSG demain à ${heure} : ${home} vs ${away}`;
}

function renderCalendarEvents(todayEvents, fromCache = false, cachedAt = null, tomorrowEvents = null) {
  const container = document.getElementById('calendar-content');
  const titleEl = document.getElementById('calendar-title');
  const eveningPill = document.getElementById('calendar-evening-pill');
  container.innerHTML = '';

  latestTodayCalendarEvents = Array.isArray(todayEvents) ? todayEvents : [];
  if (Array.isArray(tomorrowEvents)) {
    latestTomorrowCalendarEvents = tomorrowEvents;
  }

  latestCalendarLines = buildCalendarNotificationLines(latestTodayCalendarEvents);
  renderBriefEditors();
  updateHudNextEvent();

  const isEveningMode = new Date().getHours() >= 20;
  const displayedEvents = isEveningMode ? latestTomorrowCalendarEvents : latestTodayCalendarEvents;

  if (titleEl) {
    titleEl.textContent = isEveningMode ? 'Agenda de demain' : 'Agenda du jour';
  }
  if (eveningPill) {
    if (isEveningMode) showEl(eveningPill);
    else hideEl(eveningPill);
  }

  if (!displayedEvents || displayedEvents.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = isEveningMode
      ? 'Aucun rendez-vous prévu demain ✨'
      : "Aucun rendez-vous prévu aujourd'hui ✨";
    container.appendChild(empty);
  } else {
    const list = document.createElement('div');
    list.className = 'cal-events-list';

    displayedEvents.forEach((ev) => {
      const info = formatEventTimeRange(ev);
      const item = document.createElement('article');
      item.className = `cal-event-item${info.isAllDay ? ' all-day' : ''}${(!isEveningMode && info.isPast) ? ' past' : ''}`;

      const timeEl = document.createElement('div');
      timeEl.className = 'cal-event-time';
      timeEl.textContent = info.label;

      const evTitleEl = document.createElement('div');
      evTitleEl.className = 'cal-event-title';
      evTitleEl.textContent = ev.summary || '(Sans titre)';

      item.appendChild(timeEl);
      item.appendChild(evTitleEl);

      if (ev.location) {
        const locEl = document.createElement('div');
        locEl.className = 'cal-event-loc';
        locEl.textContent = `📍 ${ev.location}`;
        item.appendChild(locEl);
      }
      list.appendChild(item);
    });
    container.appendChild(list);
  }

  if (isEveningMode) {
    const psgRem = getTomorrowPsgMatchReminder();
    if (psgRem) {
      const remEl = document.createElement('div');
      remEl.className = 'cal-psg-reminder';
      remEl.textContent = psgRem;
      container.appendChild(remEl);
    }
  }

  if (fromCache) {
    const box = document.createElement('div');
    box.className = 'cal-reconnect-box';
    if (cachedAt) {
      const note = document.createElement('span');
      note.className = 'cal-cache-note';
      note.textContent = `Dernière synchro : ${new Date(cachedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
      box.appendChild(note);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secondary';
    btn.textContent = '🔑 Actualiser Google Agenda';
    btn.addEventListener('click', () => connectGoogleCalendar(''));
    box.appendChild(btn);
    container.appendChild(box);
  }
}

async function fetchGoogleCalendarToday(accessToken) {
  const container = document.getElementById('calendar-content');
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfTomorrow = new Date();
  endOfTomorrow.setDate(endOfTomorrow.getDate() + 1);
  endOfTomorrow.setHours(23, 59, 59, 999);

  const params = new URLSearchParams({
    timeMin: startOfDay.toISOString(),
    timeMax: endOfTomorrow.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '25'
  });

  try {
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (res.status === 401) {
      localStorage.removeItem(GCAL_TOKEN_KEY);
      updateGoogleCalendarStatusUI();
      loadGoogleCalendar();
      return false;
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const allEvents = Array.isArray(data.items) ? data.items : [];
    const { todayList, tomorrowList } = splitEventsTodayTomorrow(allEvents);
    localStorage.setItem(GCAL_CACHE_KEY, JSON.stringify({
      dateKey: getTodayDateKey(),
      updatedAt: Date.now(),
      events: todayList,
      tomorrowEvents: tomorrowList
    }));
    renderCalendarEvents(todayList, false, null, tomorrowList);
    updateGoogleCalendarStatusUI();
    return true;
  } catch {
    const cached = getCachedTodayEvents();
    if (cached) {
      renderCalendarEvents(cached.events, true, cached.updatedAt, cached.tomorrowEvents || []);
    } else {
      container.textContent = 'Impossible de charger Google Agenda.';
    }
    return false;
  }
}

function connectGoogleCalendar(promptType = 'consent') {
  const cfg = getConfig();
  if (!cfg.gcalClientId) {
    showToast('Renseignez d’abord votre ID Client Google');
    return;
  }
  if (!window.google || !google.accounts || !google.accounts.oauth2) {
    showToast('Service Google en cours de chargement, réessayez dans 2s');
    return;
  }

  gcalTokenClient = google.accounts.oauth2.initTokenClient({
    client_id: cfg.gcalClientId,
    scope: GCAL_SCOPE,
    callback: async (tokenResponse) => {
      if (tokenResponse.error) {
        showToast('Connexion Google annulée ou refusée');
        return;
      }
      saveGcalToken(tokenResponse.access_token, tokenResponse.expires_in);
      updateGoogleCalendarStatusUI();
      const ok = await fetchGoogleCalendarToday(tokenResponse.access_token);
      if (ok) showToast('Google Agenda synchronisé ✓');
    }
  });

  gcalTokenClient.requestAccessToken({ prompt: promptType });
}

async function loadGoogleCalendar() {
  const cfg = getConfig();
  const container = document.getElementById('calendar-content');
  updateGoogleCalendarStatusUI();

  if (!cfg.gcalClientId) {
    container.innerHTML = '<span class="muted">Configurez votre ID Client Google dans Mode Gestion → ⚙️ App.</span>';
    return;
  }

  const token = getStoredGcalToken();
  if (token) {
    container.innerHTML = '<span class="loading">Chargement de votre agenda...</span>';
    await fetchGoogleCalendarToday(token);
    return;
  }

  const cached = getCachedTodayEvents();
  if (cached) {
    renderCalendarEvents(cached.events, true, cached.updatedAt, cached.tomorrowEvents || []);
  } else {
    container.innerHTML = '';
    const msg = document.createElement('p');
    msg.className = 'muted';
    msg.textContent = 'Connectez votre compte Google pour afficher vos rendez-vous du jour.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-primary';
    btn.style.marginTop = '0.75rem';
    btn.textContent = '📅 Connecter Google Agenda';
    btn.addEventListener('click', () => connectGoogleCalendar('consent'));
    container.appendChild(msg);
    container.appendChild(btn);
  }
}

document.getElementById('connect-gcal-btn').addEventListener('click', () => {
  const clientId = document.getElementById('edit-gcal-client-id').value.trim();
  if (!clientId) {
    showToast('Collez votre ID Client OAuth Google');
    return;
  }
  saveConfig({ gcalClientId: clientId });
  applyConfig();
  connectGoogleCalendar('consent');
});

document.getElementById('disconnect-gcal-btn').addEventListener('click', () => {
  clearGcalSession();
  saveConfig({ gcalClientId: '' });
  applyConfig();
  loadGoogleCalendar();
  showToast('Google Agenda déconnecté');
});

document.getElementById('gcal-refresh-btn').addEventListener('click', () => {
  const token = getStoredGcalToken();
  if (token) {
    fetchGoogleCalendarToday(token).then((ok) => {
      if (ok) showToast('Agenda actualisé ✓');
    });
  } else {
    connectGoogleCalendar('');
  }
});

// 6b. Mot doux quotidien & gestion unitaire des briefs (Aujourd'hui & Demain)
// Correctif V1.5.1 : les phrases à date/fête fixe ne sortent JAMAIS en dehors de leur fenêtre !
const LOVE_CYCLE_KEY = 'blondinews_love_cycle_v110';
let lovePhrasesPool = [];
let briefsState = {}; // { 'YYYY-MM-DD': { includeLove: true, phraseId: number, customText: string|null } }
let latestWeatherLines = ['', '']; // [0]=Aujourd'hui, [1]=Demain
let isRainyByDay = [false, false];
let cachedPsgMatches = [];

function loadBriefsState() {
  try {
    const raw = JSON.parse(localStorage.getItem(BRIEFS_STATE_KEY) || '{}');
    if (raw && typeof raw === 'object') return raw;
  } catch {}
  return {};
}

function pruneOldBriefsState() {
  const todayKey = getTodayDateKey();
  const tomorrowKey = getDateKeyForDate(getTomorrowDate());
  const keep = new Set([todayKey, tomorrowKey]);
  Object.keys(briefsState).forEach((k) => {
    if (!keep.has(k)) delete briefsState[k];
  });
}

function saveBriefsState() {
  pruneOldBriefsState();
  localStorage.setItem(BRIEFS_STATE_KEY, JSON.stringify(briefsState));
}

function getEasterMonthDay(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

function dayDiffFromTarget(nowDate, targetMonth, targetDay) {
  const startToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  let target = new Date(nowDate.getFullYear(), targetMonth - 1, targetDay);
  if (target < startToday) {
    target = new Date(nowDate.getFullYear() + 1, targetMonth - 1, targetDay);
  }
  return Math.round((target - startToday) / (24 * 60 * 60 * 1000));
}

function isDateReservedPhrase(phrase) {
  const t = phrase && phrase.trigger && phrase.trigger.type;
  return t === 'date' || t === 'holiday';
}

function doesPhraseMatchDate(phrase, targetDate = new Date()) {
  const trig = phrase && phrase.trigger;
  if (!trig || typeof trig !== 'object') return false;
  const win = Number.isFinite(Number(trig.windowDaysBefore)) ? Number(trig.windowDaysBefore) : 0;

  if (trig.type === 'date' && trig.month && trig.day) {
    const diff = dayDiffFromTarget(targetDate, Number(trig.month), Number(trig.day));
    return diff >= 0 && diff <= win;
  }
  if (trig.type === 'holiday' && trig.name === 'paques') {
    const easter = getEasterMonthDay(targetDate.getFullYear());
    const diff = dayDiffFromTarget(targetDate, easter.month, easter.day);
    return diff >= 0 && diff <= win;
  }
  return false;
}

function getActiveContextsForDay(dayIndex, targetDate = new Date()) {
  const ctx = [];
  const psgLine = computePsgLineForDate(targetDate);
  if (psgLine) ctx.push('psg_match');
  if (isRainyByDay[dayIndex]) ctx.push('rain');
  const day = targetDate.getDay();
  if (day === 2) ctx.push('soccer_tuesday');
  if (day === 3 || day === 5) ctx.push('teletravail');
  if (dayIndex === 0 && blondiStatus && blondiStatus.label && blondiStatus.label.includes('muscu')) {
    ctx.push('muscu');
  }
  return ctx;
}

function computeAgeOnDate(birthYear, birthMonth, birthDay, nowDate = new Date()) {
  let age = nowDate.getFullYear() - birthYear;
  const monthDiff = nowDate.getMonth() + 1 - birthMonth;
  if (monthDiff < 0 || (monthDiff === 0 && nowDate.getDate() < birthDay)) {
    age -= 1;
  }
  return Math.max(0, age);
}

function resolveAdaptivePhraseText(rawText, nowDate = new Date()) {
  if (!rawText) return '';
  const angeliqueAge = computeAgeOnDate(1997, 1, 30, nowDate);
  const blondiAge = computeAgeOnDate(1992, 2, 12, nowDate);
  const lounaAge = computeAgeOnDate(2015, 6, 1, nowDate);
  const coupleYears = computeAgeOnDate(2020, 2, 5, nowDate);
  return String(rawText)
    .replace(/\{angelique_age\}/g, String(angeliqueAge))
    .replace(/\{blondi_age\}/g, String(blondiAge))
    .replace(/\{louna_age\}/g, String(lounaAge))
    .replace(/\{couple_years\}/g, String(coupleYears));
}

function pickRandomFromCycle(phrases, excludeId = null) {
  // Exclut STRICTEMENT les phrases réservées aux dates/fêtes clés du tirage aléatoire !
  const eligible = phrases.filter((p) => !isDateReservedPhrase(p) && p.trigger && p.trigger.type === 'random');
  if (eligible.length === 0) return phrases[0] || null;

  let remainingIds = [];
  try {
    const cycleState = JSON.parse(localStorage.getItem(LOVE_CYCLE_KEY) || 'null');
    if (cycleState && Array.isArray(cycleState.remainingIds)) {
      remainingIds = cycleState.remainingIds.filter((id) => eligible.some((p) => p.id === id));
    }
  } catch {}

  if (remainingIds.length === 0) {
    remainingIds = eligible.map((p) => p.id);
  }

  let candidates = remainingIds.filter((id) => id !== excludeId);
  if (candidates.length === 0) candidates = remainingIds;

  const pickedId = candidates[Math.floor(Math.random() * candidates.length)];
  const nextRemaining = remainingIds.filter((id) => id !== pickedId);
  localStorage.setItem(LOVE_CYCLE_KEY, JSON.stringify({ remainingIds: nextRemaining }));

  return eligible.find((p) => p.id === pickedId) || eligible[0];
}

function ensureBriefEntryForDay(dayIndex, forceNewPhrase = false) {
  const baseDate = dayIndex === 0 ? new Date() : getTomorrowDate();
  const dateKey = getDateKeyForDate(baseDate);
  const existing = briefsState[dateKey] || { includeLove: true, phraseId: null, customText: null };

  if (lovePhrasesPool.length > 0 && (forceNewPhrase || !existing.phraseId || !lovePhrasesPool.some((p) => p.id === existing.phraseId))) {
    let chosen = null;
    if (!forceNewPhrase) {
      const dateMatches = lovePhrasesPool.filter((p) => doesPhraseMatchDate(p, baseDate));
      const activeCtx = getActiveContextsForDay(dayIndex, baseDate);
      const ctxMatches = lovePhrasesPool.filter((p) => p.trigger && p.trigger.type === 'context' && activeCtx.includes(p.trigger.context));
      if (dateMatches.length > 0) {
        chosen = dateMatches[Math.floor(Math.random() * dateMatches.length)];
      } else if (ctxMatches.length > 0 && Math.random() < 0.45) {
        chosen = ctxMatches[Math.floor(Math.random() * ctxMatches.length)];
      }
    }
    if (!chosen) {
      chosen = pickRandomFromCycle(lovePhrasesPool, existing.phraseId);
    }
    if (chosen) existing.phraseId = chosen.id;
  }

  briefsState[dateKey] = existing;
  saveBriefsState();
  return { dateKey, targetDate: baseDate, entry: existing };
}

function getPhraseById(id) {
  return lovePhrasesPool.find((p) => p.id === id) || null;
}

// 6c. Cartes Postales Souvenirs (texte sur photo, 24h glissantes, notes incluses, favoris & Pile 3D)
let postcardsState = {
  daily: null, // { dateKey, photoDataUrl, photoPublishedAt, photoExpiresAt, caption, includeNotes, updatedAt }
  archives: [], // [{ id, dateKey, dateLabel, stampLabel, text, photoDataUrl, includedNotes, favorite, archivedAt, restoredAt }]
  deletedMap: {} // { [id]: deletedAtMs } pour propager proprement les suppressions entre les 2 téléphones
};
let pendingAdminPhotoDataUrl = null; // null = inchangé, '' = retirée, 'data:...' = nouvelle photo
let selectedDetailPostcardId = null;
let galleryFilterMode = 'all'; // 'all' | 'fav'
let galleryViewMode = 'deck';  // 'deck' | 'grid'
let deckActiveIndex = 0;

function isDailyPhotoActive(daily, nowMs = Date.now()) {
  if (!daily || !daily.photoDataUrl) return false;
  const expiresAt = Number(daily.photoExpiresAt || 0);
  if (expiresAt > 0) return nowMs < expiresAt;
  const publishedAt = Number(daily.photoPublishedAt || daily.updatedAt || 0);
  if (publishedAt > 0) return (nowMs - publishedAt) < POSTCARD_PHOTO_TTL_MS;
  return daily.dateKey === getTodayDateKey();
}

function getDailyPhotoRemainingLabel(daily, nowMs = Date.now()) {
  if (!isDailyPhotoActive(daily, nowMs)) return '';
  const expiresAt = Number(daily.photoExpiresAt || ((daily.photoPublishedAt || daily.updatedAt || nowMs) + POSTCARD_PHOTO_TTL_MS));
  const remMs = Math.max(0, expiresAt - nowMs);
  const remHours = Math.floor(remMs / 3600000);
  if (remHours >= 1) return `⏳ ${remHours}h restante${remHours > 1 ? 's' : ''}`;
  const remMin = Math.max(1, Math.ceil(remMs / 60000));
  return `⏳ ${remMin} min`;
}

function pruneExpiredDailyPostcard() {
  if (!postcardsState.daily) return false;
  const nowMs = Date.now();
  let changed = false;

  if (postcardsState.daily.photoDataUrl && !isDailyPhotoActive(postcardsState.daily, nowMs)) {
    postcardsState.daily.photoDataUrl = null;
    postcardsState.daily.photoPublishedAt = null;
    postcardsState.daily.photoExpiresAt = null;
    changed = true;
  }

  // Si aucune photo active et que la date est passée, on remet à zéro la carte quotidienne
  if (!postcardsState.daily.photoDataUrl && postcardsState.daily.dateKey && postcardsState.daily.dateKey !== getTodayDateKey()) {
    postcardsState.daily = null;
    changed = true;
  }

  if (changed) {
    saveLocalPostcardsState();
    syncDailyPhotoNotificationCache();
  }
  return changed;
}

function loadLocalPostcardsState() {
  try {
    const raw = JSON.parse(localStorage.getItem(POSTCARDS_STATE_KEY) || localStorage.getItem('blondinews_postcards_v140') || 'null');
    if (raw && typeof raw === 'object') {
      const state = {
        daily: raw.daily || null,
        archives: Array.isArray(raw.archives) ? raw.archives.map((a) => ({
          ...a,
          favorite: Boolean(a.favorite),
          includedNotes: Array.isArray(a.includedNotes) ? a.includedNotes : []
        })) : [],
        deletedMap: (raw.deletedMap && typeof raw.deletedMap === 'object') ? raw.deletedMap : {}
      };
      if (state.daily && state.daily.photoDataUrl && !isDailyPhotoActive(state.daily)) {
        state.daily.photoDataUrl = null;
        state.daily.photoPublishedAt = null;
        state.daily.photoExpiresAt = null;
      }
      if (state.daily && !state.daily.photoDataUrl && state.daily.dateKey !== getTodayDateKey()) {
        state.daily = null;
      }
      return state;
    }
  } catch {}
  return { daily: null, archives: [], deletedMap: {} };
}

function saveLocalPostcardsState() {
  localStorage.setItem(POSTCARDS_STATE_KEY, JSON.stringify(postcardsState));
}

function mergeRemotePostcardsState(remotePc) {
  const remoteDaily = remotePc.daily || null;
  const localDaily = postcardsState.daily || null;

  if (remoteDaily && localDaily) {
    postcardsState.daily = (remoteDaily.updatedAt || 0) >= (localDaily.updatedAt || 0) ? remoteDaily : localDaily;
  } else {
    postcardsState.daily = remoteDaily || localDaily || null;
  }

  // Fusion des suppressions (deletedMap) pour éviter qu'un souvenir supprimé réapparaisse
  const mergedDeleted = { ...(postcardsState.deletedMap || {}) };
  if (remotePc.deletedMap && typeof remotePc.deletedMap === 'object') {
    Object.entries(remotePc.deletedMap).forEach(([id, ts]) => {
      const numTs = Number(ts || 0);
      if (!mergedDeleted[id] || numTs > mergedDeleted[id]) {
        mergedDeleted[id] = numTs;
      }
    });
  }
  if (Array.isArray(remotePc.deletedIds)) {
    remotePc.deletedIds.forEach((id) => {
      if (id && !mergedDeleted[id]) mergedDeleted[id] = Date.now();
    });
  }

  const byId = new Map();
  (postcardsState.archives || []).forEach((item) => {
    if (item && item.id) {
      byId.set(item.id, {
        ...item,
        favorite: Boolean(item.favorite),
        includedNotes: Array.isArray(item.includedNotes) ? item.includedNotes : []
      });
    }
  });
  (Array.isArray(remotePc.archives) ? remotePc.archives : []).forEach((item) => {
    if (item && item.id) {
      const prev = byId.get(item.id);
      const fav = prev && (prev.updatedAt || 0) > (item.updatedAt || 0) ? Boolean(prev.favorite) : Boolean(item.favorite);
      const restoredAt = Math.max(Number(prev && prev.restoredAt || 0), Number(item.restoredAt || 0));
      byId.set(item.id, {
        ...item,
        favorite: fav,
        restoredAt,
        includedNotes: Array.isArray(item.includedNotes) ? item.includedNotes : []
      });
    }
  });

  // Exclut toute carte supprimée (sauf si restaurée explicitement après la date de suppression)
  const surviving = [];
  byId.forEach((item, id) => {
    const delTs = Number(mergedDeleted[id] || 0);
    const resTs = Number(item.restoredAt || 0);
    if (delTs > 0 && resTs <= delTs) {
      return;
    }
    if (resTs > delTs) {
      delete mergedDeleted[id];
    }
    surviving.push(item);
  });

  postcardsState.deletedMap = mergedDeleted;
  postcardsState.archives = surviving.sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
  pruneExpiredDailyPostcard();
  syncDailyPhotoNotificationCache();
}

async function syncDailyPhotoNotificationCache() {
  if (!('caches' in window)) return;
  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const daily = postcardsState.daily;
    if (daily && isDailyPhotoActive(daily)) {
      const res = await fetch(daily.photoDataUrl);
      const blob = await res.blob();
      const expiresAt = Number(daily.photoExpiresAt || ((daily.photoPublishedAt || daily.updatedAt || Date.now()) + POSTCARD_PHOTO_TTL_MS));
      const cachedResp = new Response(blob, {
        headers: {
          'Content-Type': 'image/jpeg',
          'X-Expires-At': String(expiresAt)
        }
      });
      await cache.put('./daily-postcard.jpg', cachedResp);
    } else {
      await cache.delete('./daily-postcard.jpg');
    }
  } catch {}
}

function compressImageFileToJpegDataUrl(file, maxSide = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Erreur lecture image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non supporté'));
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 240000) {
          const scale = 0.8;
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function getActiveNotesTextsForPostcard() {
  const { active } = purgeExpiredNotes(notes || []);
  return sortNotes(active).map((n) => n.text.trim()).filter(Boolean);
}

function getTodayPostcardSnapshot() {
  pruneExpiredDailyPostcard();
  const todayKey = getTodayDateKey();
  const { targetDate, entry } = ensureBriefEntryForDay(0, false);
  const phrase = getPhraseById(entry.phraseId);
  const defaultQuote = phrase && phrase.text
    ? resolveAdaptivePhraseText(phrase.text, targetDate)
    : 'Où que je sois aujourd’hui, ma chérie, tu restes ma plus belle pensée.';

  const daily = postcardsState.daily;
  const hasPhoto = isDailyPhotoActive(daily);
  const captionActive = daily && (hasPhoto || daily.dateKey === todayKey) && daily.caption && daily.caption.trim();
  const text = captionActive ? daily.caption.trim() : defaultQuote;
  const photoDataUrl = hasPhoto ? daily.photoDataUrl : null;
  const includeNotes = Boolean(daily && (hasPhoto || daily.dateKey === todayKey) && daily.includeNotes);
  const includedNotes = includeNotes ? getActiveNotesTextsForPostcard() : [];

  const dateLabel = targetDate.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  const stampLabel = targetDate.toLocaleDateString('fr-FR', {
    day: '2-digit', month: 'short', year: 'numeric'
  }).toUpperCase();

  return {
    dateKey: todayKey,
    dateLabel,
    stampLabel,
    text,
    photoDataUrl,
    includeNotes,
    includedNotes,
    entry,
    phrase
  };
}

function renderNotesIntoBox(boxEl, noteLines, lineClass) {
  if (!boxEl) return;
  boxEl.innerHTML = '';
  if (!Array.isArray(noteLines) || noteLines.length === 0) {
    hideEl(boxEl);
    return;
  }
  noteLines.forEach((line) => {
    const row = document.createElement('div');
    row.className = lineClass;
    row.textContent = `📝 ${line}`;
    boxEl.appendChild(row);
  });
  showEl(boxEl);
}

function isTodayPostcardAlreadyArchived(snap) {
  const notesSig = JSON.stringify(snap.includedNotes || []);
  return (postcardsState.archives || []).some(
    (a) =>
      a.dateKey === snap.dateKey &&
      a.text === snap.text &&
      (a.photoDataUrl || null) === (snap.photoDataUrl || null) &&
      JSON.stringify(a.includedNotes || []) === notesSig
  );
}

function renderTodayLoveCard() {
  const snap = getTodayPostcardSnapshot();
  const titleEl = document.getElementById('love-card-title');
  const badgeEl = document.getElementById('love-badge');
  const photoFrame = document.getElementById('postcard-photo-frame');
  const photoImg = document.getElementById('postcard-photo-img');
  const stampEl = document.getElementById('postcard-stamp-date');
  const overlayQuote = document.getElementById('postcard-overlay-quote');
  const overlayNotes = document.getElementById('postcard-overlay-notes');
  const textOnlyBox = document.getElementById('postcard-text-only-box');
  const textEl = document.getElementById('love-quote-text');
  const textNotesBox = document.getElementById('love-card-notes-box');
  const archiveBtn = document.getElementById('archive-postcard-btn');
  const galleryCountBadge = document.getElementById('gallery-count-badge');

  if (snap.photoDataUrl && photoFrame && photoImg) {
    photoImg.src = snap.photoDataUrl;
    if (stampEl) stampEl.textContent = snap.stampLabel;
    if (overlayQuote) overlayQuote.textContent = `« ${snap.text} »`;
    renderNotesIntoBox(overlayNotes, snap.includedNotes, 'postcard-overlay-note-line');
    showEl(photoFrame);
    hideEl(textOnlyBox);
    if (titleEl) titleEl.textContent = '📮 Carte postale du jour';
  } else {
    hideEl(photoFrame);
    showEl(textOnlyBox);
    if (textEl) textEl.textContent = `« ${snap.text} »`;
    renderNotesIntoBox(textNotesBox, snap.includedNotes, 'love-card-note-line');
    if (titleEl) titleEl.textContent = snap.includedNotes.length > 0 ? '📮 Carte du jour' : '💙 Mot doux du jour';
  }

  if (badgeEl && snap.phrase) {
    const isSpecial = isDateReservedPhrase(snap.phrase);
    const isContext = snap.phrase.trigger && snap.phrase.trigger.type === 'context';
    const notifFlag = snap.entry.includeLove === false ? ' • Off notif' : '';
    const baseTag = snap.photoDataUrl ? '📸 Carte postale' : (isSpecial ? '✨ Moment clé' : (isContext ? '⚡ Contextuel' : '💌 Mot doux'));
    badgeEl.textContent = baseTag + notifFlag;
  }

  const alreadyArchived = isTodayPostcardAlreadyArchived(snap);
  if (archiveBtn) {
    archiveBtn.textContent = alreadyArchived ? '✅ Archivée' : '💖 Archiver';
    archiveBtn.classList.toggle('archived', alreadyArchived);
  }

  const totalArchives = (postcardsState.archives || []).length;
  if (galleryCountBadge) galleryCountBadge.textContent = String(totalArchives);
}

function renderPostcardAdminUI() {
  pruneExpiredDailyPostcard();
  const daily = postcardsState.daily;
  const hasSavedPhoto = isDailyPhotoActive(daily);
  const activePhoto = pendingAdminPhotoDataUrl !== null
    ? pendingAdminPhotoDataUrl
    : (hasSavedPhoto ? daily.photoDataUrl : '');

  const previewBox = document.getElementById('postcard-admin-preview-box');
  const previewImg = document.getElementById('postcard-admin-preview-img');
  const previewText = document.getElementById('postcard-admin-preview-text');
  const previewNotes = document.getElementById('postcard-admin-preview-notes');
  const removeBtn = document.getElementById('postcard-remove-photo-btn');
  const statusBadge = document.getElementById('postcard-admin-status');
  const captionInput = document.getElementById('postcard-caption-input');
  const includeNotesToggle = document.getElementById('postcard-include-notes-toggle');
  const countAdmin = document.getElementById('postcard-archive-count-admin');

  const snap = getTodayPostcardSnapshot();
  const draftCaption = captionInput ? captionInput.value.trim() : '';
  const previewQuote = draftCaption || snap.text;
  const willIncludeNotes = includeNotesToggle ? includeNotesToggle.checked : Boolean(daily && daily.includeNotes);

  if (activePhoto && previewBox && previewImg) {
    previewImg.src = activePhoto;
    if (previewText) previewText.textContent = `« ${previewQuote} »`;
    renderNotesIntoBox(
      previewNotes,
      willIncludeNotes ? getActiveNotesTextsForPostcard() : [],
      'postcard-overlay-note-line'
    );
    showEl(previewBox);
    showEl(removeBtn);
    if (statusBadge) {
      if (pendingAdminPhotoDataUrl) {
        statusBadge.textContent = '📸 Prête (24h dès publication)';
      } else {
        const rem = getDailyPhotoRemainingLabel(daily);
        statusBadge.textContent = rem ? `📸 ${rem}` : '📸 Photo active';
      }
      statusBadge.className = 'perm-badge granted';
    }
  } else {
    if (previewBox) hideEl(previewBox);
    if (removeBtn) hideEl(removeBtn);
    if (statusBadge) {
      statusBadge.textContent = 'Texte seul';
      statusBadge.className = 'perm-badge';
    }
  }

  if (captionInput && document.activeElement !== captionInput) {
    captionInput.value = (daily && daily.caption) ? daily.caption : '';
  }
  if (includeNotesToggle && document.activeElement !== includeNotesToggle) {
    includeNotesToggle.checked = Boolean(daily && daily.includeNotes);
  }

  const count = (postcardsState.archives || []).length;
  const favCount = (postcardsState.archives || []).filter((a) => a.favorite).length;
  if (countAdmin) {
    countAdmin.textContent = `${count} souvenir${count > 1 ? 's' : ''} (${favCount} ⭐)`;
  }
}

async function archiveTodayPostcard() {
  const snap = getTodayPostcardSnapshot();
  if (isTodayPostcardAlreadyArchived(snap)) {
    showToast('Cette carte est déjà dans vos Souvenirs 💖');
    return;
  }
  const item = {
    id: 'pc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    dateKey: snap.dateKey,
    dateLabel: snap.dateLabel,
    stampLabel: snap.stampLabel,
    text: snap.text,
    photoDataUrl: snap.photoDataUrl || null,
    includedNotes: snap.includedNotes || [],
    favorite: false,
    archivedAt: Date.now(),
    updatedAt: Date.now()
  };
  postcardsState.archives = [item, ...(postcardsState.archives || [])];
  saveLocalPostcardsState();
  renderTodayLoveCard();
  renderPostcardAdminUI();
  renderSouvenirsGallery();
  showToast('Carte postale archivée dans Souvenirs 💖');
  await pushGistState();
}

async function togglePostcardFavorite(id) {
  const item = (postcardsState.archives || []).find((a) => a.id === id);
  if (!item) return;
  item.favorite = !item.favorite;
  item.updatedAt = Date.now();
  saveLocalPostcardsState();
  renderPostcardAdminUI();
  renderSouvenirsGallery();
  if (selectedDetailPostcardId === id) {
    updateDetailFavButton(item);
  }
  showToast(item.favorite ? 'Ajouté aux Favoris ⭐' : 'Retiré des Favoris');
  await pushGistState();
}

function getFilteredArchives() {
  const all = postcardsState.archives || [];
  return galleryFilterMode === 'fav' ? all.filter((a) => a.favorite) : all;
}

function getDeckPositionClass(offset) {
  if (offset === 0) return 'pos-center';
  if (offset === -1) return 'pos-left-1';
  if (offset === 1) return 'pos-right-1';
  if (offset === -2) return 'pos-left-2';
  if (offset === 2) return 'pos-right-2';
  return 'pos-hidden';
}

function attach3DCardInteraction(cardEl, index, totalCount) {
  const glareEl = cardEl.querySelector('.deck-card-glare');
  let startX = 0;
  let startY = 0;
  let lastDx = 0;
  let isPointerDown = false;
  let isSwiping = false;
  let moved = false;

  const resetTransform = () => {
    cardEl.classList.remove('is-dragging');
    cardEl.style.transform = '';
    if (glareEl) glareEl.style.opacity = '0';
  };

  cardEl.addEventListener('pointerdown', (e) => {
    if (index !== deckActiveIndex) return;
    if (e.target.closest('button')) return;
    isPointerDown = true;
    isSwiping = false;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    lastDx = 0;
    cardEl.classList.add('is-dragging');
    if (cardEl.setPointerCapture) {
      try { cardEl.setPointerCapture(e.pointerId); } catch {}
    }
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (!isPointerDown || index !== deckActiveIndex) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    lastDx = dx;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;

    const rect = cardEl.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      isSwiping = true;
      const clampedDx = Math.max(-150, Math.min(150, dx));
      const rotZ = clampedDx * 0.08;
      const rotY = -clampedDx * 0.1;
      cardEl.style.transform = `translate3d(${clampedDx}px, ${Math.abs(clampedDx) * 0.06}px, 0) rotateZ(${rotZ}deg) rotateY(${rotY}deg)`;
    } else {
      // Effet 3D manipulable + reflet brillant
      const tiltY = (relX - 0.5) * 26;
      const tiltX = (0.5 - relY) * 22;
      cardEl.style.transform = `translate3d(0, 0, 18px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(1.02)`;
    }

    if (glareEl) {
      glareEl.style.opacity = '1';
      glareEl.style.background = `radial-gradient(circle at ${Math.round(relX * 100)}% ${Math.round(relY * 100)}%, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.08) 38%, transparent 72%)`;
    }
  });

  const finishInteraction = () => {
    if (!isPointerDown) return;
    isPointerDown = false;
    resetTransform();

    if (isSwiping && Math.abs(lastDx) > 45 && totalCount > 1) {
      if (lastDx < 0 && deckActiveIndex < totalCount - 1) {
        deckActiveIndex += 1;
        renderSouvenirsGallery();
      } else if (lastDx > 0 && deckActiveIndex > 0) {
        deckActiveIndex -= 1;
        renderSouvenirsGallery();
      }
      return;
    }

    if (!moved && index === deckActiveIndex) {
      const list = getFilteredArchives();
      if (list[index]) openPostcardDetailModal(list[index].id);
    }
  };

  cardEl.addEventListener('pointerup', finishInteraction);
  cardEl.addEventListener('pointercancel', () => {
    isPointerDown = false;
    resetTransform();
  });
}

function renderSouvenirsGallery() {
  const all = postcardsState.archives || [];
  const favs = all.filter((a) => a.favorite);
  const list = getFilteredArchives();

  const subtitle = document.getElementById('gallery-subtitle');
  const allCountEl = document.getElementById('gallery-all-count');
  const favCountEl = document.getElementById('gallery-fav-count');
  const filterAllBtn = document.getElementById('gallery-filter-all-btn');
  const filterFavBtn = document.getElementById('gallery-filter-fav-btn');
  const viewDeckBtn = document.getElementById('gallery-view-deck-btn');
  const viewGridBtn = document.getElementById('gallery-view-grid-btn');
  const deckWrap = document.getElementById('gallery-deck-wrap');
  const deckStage = document.getElementById('gallery-deck-stage');
  const deckControls = document.getElementById('gallery-deck-controls');
  const deckCounter = document.getElementById('deck-counter');
  const deckHint = document.getElementById('deck-hint');
  const grid = document.getElementById('gallery-grid');

  if (allCountEl) allCountEl.textContent = String(all.length);
  if (favCountEl) favCountEl.textContent = String(favs.length);
  if (filterAllBtn) filterAllBtn.classList.toggle('active', galleryFilterMode === 'all');
  if (filterFavBtn) filterFavBtn.classList.toggle('active', galleryFilterMode === 'fav');
  if (viewDeckBtn) viewDeckBtn.classList.toggle('active', galleryViewMode === 'deck');
  if (viewGridBtn) viewGridBtn.classList.toggle('active', galleryViewMode === 'grid');

  if (subtitle) {
    subtitle.textContent = all.length > 0
      ? `${all.length} souvenir${all.length > 1 ? 's' : ''} • ${favs.length} favori${favs.length > 1 ? 's' : ''} ⭐`
      : 'Aucun souvenir archivé pour le moment';
  }

  if (deckActiveIndex >= list.length) deckActiveIndex = Math.max(0, list.length - 1);

  if (galleryViewMode === 'deck') {
    showEl(deckWrap);
    hideEl(grid);
    if (!deckStage) return;
    deckStage.innerHTML = '';

    if (list.length === 0) {
      hideEl(deckControls);
      hideEl(deckHint);
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = galleryFilterMode === 'fav'
        ? 'Aucun souvenir en favori pour le moment. Appuyez sur ☆ sur une carte pour l’ajouter ici !'
        : 'Appuyez sur « 💖 Archiver » sur la carte du jour pour conserver ici vos cartes postales souvenirs.';
      deckStage.appendChild(empty);
      return;
    }

    showEl(deckControls);
    showEl(deckHint);
    if (deckCounter) deckCounter.textContent = `${deckActiveIndex + 1} / ${list.length}`;

    list.forEach((item, idx) => {
      const offset = idx - deckActiveIndex;
      const posClass = getDeckPositionClass(offset);
      const card = document.createElement('article');
      card.className = `deck-card ${posClass}`;

      const inner = document.createElement('div');
      inner.className = 'deck-card-inner';

      if (item.photoDataUrl) {
        const img = document.createElement('img');
        img.className = 'deck-card-photo';
        img.src = item.photoDataUrl;
        img.alt = item.dateLabel || 'Souvenir';
        img.draggable = false;
        inner.appendChild(img);
      }

      const glare = document.createElement('div');
      glare.className = 'deck-card-glare';
      inner.appendChild(glare);

      const topBar = document.createElement('div');
      topBar.className = 'deck-card-top-bar';

      const stamp = document.createElement('span');
      stamp.className = 'deck-card-stamp';
      stamp.textContent = item.stampLabel || item.dateLabel || item.dateKey;
      topBar.appendChild(stamp);

      const topActions = document.createElement('div');
      topActions.className = 'deck-card-top-actions';

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `deck-icon-btn${item.favorite ? ' is-fav' : ''}`;
      favBtn.textContent = item.favorite ? '★' : '☆';
      favBtn.setAttribute('aria-label', item.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris');
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePostcardFavorite(item.id);
      });

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'deck-icon-btn';
      zoomBtn.textContent = '🔍';
      zoomBtn.setAttribute('aria-label', 'Agrandir le souvenir');
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPostcardDetailModal(item.id);
      });

      topActions.appendChild(favBtn);
      topActions.appendChild(zoomBtn);
      topBar.appendChild(topActions);
      inner.appendChild(topBar);

      const overlay = document.createElement('div');
      overlay.className = `deck-card-overlay${item.photoDataUrl ? '' : ' no-photo'}`;

      const quoteEl = document.createElement('p');
      quoteEl.className = 'deck-card-quote';
      quoteEl.textContent = `« ${item.text} »`;
      overlay.appendChild(quoteEl);

      if (Array.isArray(item.includedNotes) && item.includedNotes.length > 0) {
        const notesPill = document.createElement('div');
        notesPill.className = 'deck-card-notes-pill';
        notesPill.textContent = item.includedNotes.map((n) => `📝 ${n}`).join(' • ');
        overlay.appendChild(notesPill);
      }

      inner.appendChild(overlay);
      card.appendChild(inner);

      if (offset !== 0) {
        card.addEventListener('click', () => {
          deckActiveIndex = idx;
          renderSouvenirsGallery();
        });
      } else {
        attach3DCardInteraction(card, idx, list.length);
      }

      deckStage.appendChild(card);
    });
    return;
  }

  // Vue Grille
  hideEl(deckWrap);
  showEl(grid);
  if (!grid) return;
  grid.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'gallery-empty';
    empty.textContent = galleryFilterMode === 'fav'
      ? 'Aucun favori pour le moment ⭐'
      : 'Appuyez sur « 💖 Archiver » sur la carte du jour pour conserver ici vos mots doux et photos souvenirs.';
    grid.appendChild(empty);
    return;
  }

  list.forEach((item) => {
    const cardWrap = document.createElement('div');
    cardWrap.className = 'gallery-polaroid';

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `grid-fav-btn${item.favorite ? ' is-fav' : ''}`;
    favBtn.textContent = item.favorite ? '★' : '☆';
    favBtn.setAttribute('aria-label', 'Favori');
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePostcardFavorite(item.id);
    });
    cardWrap.appendChild(favBtn);

    if (item.photoDataUrl) {
      const img = document.createElement('img');
      img.className = 'gallery-polaroid-thumb';
      img.src = item.photoDataUrl;
      img.alt = item.dateLabel || 'Souvenir';
      img.loading = 'lazy';
      cardWrap.appendChild(img);
    } else {
      const cover = document.createElement('div');
      cover.className = 'gallery-polaroid-quote-cover';
      cover.textContent = '💌';
      cardWrap.appendChild(cover);
    }

    const dEl = document.createElement('div');
    dEl.className = 'gallery-polaroid-date';
    dEl.textContent = item.dateLabel || item.dateKey;

    const tEl = document.createElement('div');
    tEl.className = 'gallery-polaroid-snippet';
    tEl.textContent = item.text;

    cardWrap.appendChild(dEl);
    cardWrap.appendChild(tEl);
    cardWrap.addEventListener('click', () => openPostcardDetailModal(item.id));
    grid.appendChild(cardWrap);
  });
}

function updateDetailFavButton(item) {
  const favBtn = document.getElementById('detail-fav-btn');
  if (!favBtn || !item) return;
  favBtn.textContent = item.favorite ? '⭐ Favori' : '☆ Favori';
  favBtn.classList.toggle('is-fav', Boolean(item.favorite));
}

function openPostcardDetailModal(id) {
  const item = (postcardsState.archives || []).find((a) => a.id === id);
  if (!item) return;
  selectedDetailPostcardId = id;

  const dateEl = document.getElementById('detail-modal-date');
  const photoWrap = document.getElementById('detail-photo-wrap');
  const photoImg = document.getElementById('detail-photo-img');
  const stampEl = document.getElementById('detail-stamp-date');
  const overlayText = document.getElementById('detail-overlay-text');
  const overlayNotes = document.getElementById('detail-overlay-notes');
  const textOnlyWrap = document.getElementById('detail-text-only-wrap');
  const textEl = document.getElementById('detail-modal-text');
  const textNotes = document.getElementById('detail-modal-notes');

  if (dateEl) dateEl.textContent = `📮 ${item.dateLabel || item.dateKey}`;
  updateDetailFavButton(item);

  if (item.photoDataUrl && photoWrap && photoImg) {
    photoImg.src = item.photoDataUrl;
    if (stampEl) stampEl.textContent = item.stampLabel || item.dateKey;
    if (overlayText) overlayText.textContent = `« ${item.text} »`;
    renderNotesIntoBox(overlayNotes, item.includedNotes || [], 'postcard-overlay-note-line');
    showEl(photoWrap);
    hideEl(textOnlyWrap);
  } else {
    hideEl(photoWrap);
    showEl(textOnlyWrap);
    if (textEl) textEl.textContent = `« ${item.text} »`;
    renderNotesIntoBox(textNotes, item.includedNotes || [], 'love-card-note-line');
  }

  showEl(document.getElementById('postcard-detail-modal'));
}

// Event listeners Cartes Postales, Favoris & Galerie 3D
document.getElementById('postcard-photo-input').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    showToast('Compression de la photo...');
    const dataUrl = await compressImageFileToJpegDataUrl(file, 900, 0.78);
    pendingAdminPhotoDataUrl = dataUrl;
    renderPostcardAdminUI();
    showToast('Photo prête (active 24h dès publication) ✓');
  } catch {
    showToast('Impossible de lire cette photo');
  }
});

document.getElementById('postcard-remove-photo-btn').addEventListener('click', () => {
  pendingAdminPhotoDataUrl = '';
  document.getElementById('postcard-photo-input').value = '';
  renderPostcardAdminUI();
  showToast('Photo retirée');
});

document.getElementById('postcard-caption-input').addEventListener('input', () => {
  renderPostcardAdminUI();
});

document.getElementById('postcard-include-notes-toggle').addEventListener('change', () => {
  renderPostcardAdminUI();
});

document.getElementById('postcard-reroll-quote-btn').addEventListener('click', async () => {
  if (!lovePhrasesPool || lovePhrasesPool.length === 0) {
    showToast('Phrases en cours de chargement...');
    return;
  }
  const { dateKey, entry } = ensureBriefEntryForDay(0, true);
  briefsState[dateKey] = entry;
  saveBriefsState();
  renderTodayLoveCard();
  renderPostcardAdminUI();
  renderBriefEditors();
  showToast('Nouveau mot doux tiré 🎲');
  await pushGistState();
});

document.getElementById('save-postcard-btn').addEventListener('click', async () => {
  const nowMs = Date.now();
  const todayKey = getTodayDateKey();
  const existing = postcardsState.daily;
  const existingValidPhoto = isDailyPhotoActive(existing, nowMs);

  let finalPhoto = null;
  let photoPublishedAt = null;
  let photoExpiresAt = null;

  if (pendingAdminPhotoDataUrl === '') {
    finalPhoto = null;
  } else if (pendingAdminPhotoDataUrl) {
    finalPhoto = pendingAdminPhotoDataUrl;
    photoPublishedAt = nowMs;
    photoExpiresAt = nowMs + POSTCARD_PHOTO_TTL_MS;
  } else if (existingValidPhoto) {
    finalPhoto = existing.photoDataUrl;
    photoPublishedAt = existing.photoPublishedAt || existing.updatedAt || nowMs;
    photoExpiresAt = existing.photoExpiresAt || (photoPublishedAt + POSTCARD_PHOTO_TTL_MS);
  }

  const caption = document.getElementById('postcard-caption-input').value.trim();
  const includeNotes = document.getElementById('postcard-include-notes-toggle').checked;

  postcardsState.daily = {
    dateKey: todayKey,
    photoDataUrl: finalPhoto,
    photoPublishedAt,
    photoExpiresAt,
    caption: caption || null,
    includeNotes,
    updatedAt: nowMs
  };
  pendingAdminPhotoDataUrl = null;
  saveLocalPostcardsState();
  await syncDailyPhotoNotificationCache();
  renderTodayLoveCard();
  renderPostcardAdminUI();
  showToast(finalPhoto ? 'Carte postale publiée pour 24h 📮' : 'Carte du jour mise à jour ✓');
  await pushGistState();
});

document.getElementById('admin-archive-now-btn').addEventListener('click', async () => {
  await archiveTodayPostcard();
});

document.getElementById('archive-postcard-btn').addEventListener('click', async () => {
  await archiveTodayPostcard();
});

document.getElementById('open-gallery-btn').addEventListener('click', () => {
  deckActiveIndex = 0;
  renderSouvenirsGallery();
  showEl(document.getElementById('gallery-modal'));
});

document.getElementById('admin-open-gallery-btn').addEventListener('click', () => {
  deckActiveIndex = 0;
  renderSouvenirsGallery();
  showEl(document.getElementById('gallery-modal'));
});

document.getElementById('gallery-filter-all-btn').addEventListener('click', () => {
  galleryFilterMode = 'all';
  deckActiveIndex = 0;
  renderSouvenirsGallery();
});

document.getElementById('gallery-filter-fav-btn').addEventListener('click', () => {
  galleryFilterMode = 'fav';
  deckActiveIndex = 0;
  renderSouvenirsGallery();
});

document.getElementById('gallery-view-deck-btn').addEventListener('click', () => {
  galleryViewMode = 'deck';
  renderSouvenirsGallery();
});

document.getElementById('gallery-view-grid-btn').addEventListener('click', () => {
  galleryViewMode = 'grid';
  renderSouvenirsGallery();
});

document.getElementById('deck-prev-btn').addEventListener('click', () => {
  const total = getFilteredArchives().length;
  if (total <= 1) return;
  deckActiveIndex = deckActiveIndex > 0 ? deckActiveIndex - 1 : total - 1;
  renderSouvenirsGallery();
});

document.getElementById('deck-next-btn').addEventListener('click', () => {
  const total = getFilteredArchives().length;
  if (total <= 1) return;
  deckActiveIndex = deckActiveIndex < total - 1 ? deckActiveIndex + 1 : 0;
  renderSouvenirsGallery();
});

document.getElementById('close-gallery-modal').addEventListener('click', () => {
  hideEl(document.getElementById('gallery-modal'));
});

document.getElementById('gallery-modal').addEventListener('click', (e) => {
  if (e.target.id === 'gallery-modal') hideEl(document.getElementById('gallery-modal'));
});

document.getElementById('detail-fav-btn').addEventListener('click', () => {
  if (selectedDetailPostcardId) togglePostcardFavorite(selectedDetailPostcardId);
});

document.getElementById('close-detail-modal').addEventListener('click', () => {
  hideEl(document.getElementById('postcard-detail-modal'));
});

document.getElementById('done-detail-modal-btn').addEventListener('click', () => {
  hideEl(document.getElementById('postcard-detail-modal'));
});

document.getElementById('postcard-detail-modal').addEventListener('click', (e) => {
  if (e.target.id === 'postcard-detail-modal') hideEl(document.getElementById('postcard-detail-modal'));
});

document.getElementById('delete-archived-postcard-btn').addEventListener('click', async () => {
  if (!selectedDetailPostcardId) return;
  const idx = (postcardsState.archives || []).findIndex((a) => a.id === selectedDetailPostcardId);
  if (idx === -1) return;
  const [removed] = postcardsState.archives.splice(idx, 1);
  if (!postcardsState.deletedMap || typeof postcardsState.deletedMap !== 'object') {
    postcardsState.deletedMap = {};
  }
  postcardsState.deletedMap[removed.id] = Date.now();
  hideEl(document.getElementById('postcard-detail-modal'));
  saveLocalPostcardsState();
  renderTodayLoveCard();
  renderPostcardAdminUI();
  renderSouvenirsGallery();
  pushGistState();

  showToast('Souvenir supprimé', 'Annuler', () => {
    delete postcardsState.deletedMap[removed.id];
    removed.restoredAt = Date.now();
    postcardsState.archives.splice(idx, 0, removed);
    saveLocalPostcardsState();
    renderTodayLoveCard();
    renderPostcardAdminUI();
    renderSouvenirsGallery();
    pushGistState();
    showToast('Souvenir restauré ✓');
  });
});

async function loadDailyLovePhrase() {
  try {
    const res = await fetch('./data/phrases.json?v=1.5.1');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && Array.isArray(data.phrases) && data.phrases.length > 0) {
      lovePhrasesPool = data.phrases;
      ensureBriefEntryForDay(0, false);
      ensureBriefEntryForDay(1, false);
      renderTodayLoveCard();
      renderBriefEditors();
    }
  } catch {
    const textEl = document.getElementById('love-quote-text');
    if (textEl && textEl.textContent === 'Chargement de ton mot doux...') {
      textEl.textContent = '« Où que je sois aujourd’hui, ma chérie, tu restes ma plus belle pensée. »';
    }
  }
}

// 7. Notifications matinales aérées (saut d'une ligne entre chaque bloc)
let currentSubscriptionJson = '';

function isMatchWithin48Hours(utcDateStr, refMs = Date.now()) {
  const matchTime = new Date(utcDateStr).getTime();
  if (Number.isNaN(matchTime)) return false;
  const diffMs = matchTime - refMs;
  const max48hMs = 48 * 60 * 60 * 1000;
  return diffMs > 0 && diffMs <= max48hMs;
}

function getCompetitionShortLabel(comp) {
  const code = (comp && comp.code ? String(comp.code) : '').toUpperCase();
  const name = (comp && comp.name ? String(comp.name) : '').toLowerCase();

  if (code === 'CL' || code === 'UCL' || name.includes('champions league') || name.includes('ligue des champions')) {
    return { label: 'LDC', notifLabel: '𝗟𝗗𝗖', isChampionsLeague: true };
  }
  if (code === 'FL1' || code === 'L1' || name.includes('ligue 1')) {
    return { label: 'L1', notifLabel: 'L1', isChampionsLeague: false };
  }
  if (code === 'DFB' || code === 'CDF' || code === 'CUP' || name.includes('coupe de france')) {
    return { label: 'CDF', notifLabel: 'CDF', isChampionsLeague: false };
  }
  if (code === 'EL' || name.includes('europa league')) {
    return { label: 'LE', notifLabel: 'LE', isChampionsLeague: false };
  }
  const fallback = code || (comp && comp.name) || 'MATCH';
  return { label: fallback, notifLabel: fallback, isChampionsLeague: false };
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderTeamLogoHtml(team) {
  const label = (team && (team.shortName || team.name)) || 'EQ';
  const crestUrl = team && team.crest ? String(team.crest) : '';
  const initials = escapeHtmlAttr(label.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'EQ');
  if (crestUrl && /^https?:\/\//i.test(crestUrl)) {
    const safeUrl = escapeHtmlAttr(crestUrl);
    return `<img class="team-logo" src="${safeUrl}" alt="${escapeHtmlAttr(label)}" loading="lazy" onerror="this.outerHTML='<span class=\'team-logo-fallback\'>${initials}</span>'">`;
  }
  return `<span class="team-logo-fallback">${initials}</span>`;
}

function formatPsgMatchNotificationLine(match, refDate = new Date()) {
  const refMs = refDate.getTime();
  if (!match || !match.utcDate || !isMatchWithin48Hours(match.utcDate, refMs)) {
    return '';
  }
  const matchDate = new Date(match.utcDate);
  const sameDay =
    matchDate.getFullYear() === refDate.getFullYear() &&
    matchDate.getMonth() === refDate.getMonth() &&
    matchDate.getDate() === refDate.getDate();

  const nextDay = new Date(refDate);
  nextDay.setDate(refDate.getDate() + 1);
  const isTomorrow =
    matchDate.getFullYear() === nextDay.getFullYear() &&
    matchDate.getMonth() === nextDay.getMonth() &&
    matchDate.getDate() === nextDay.getDate();

  const dayLabel = sameDay ? "Aujourd'hui" : (isTomorrow ? 'Demain' : matchDate.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }));
  const heureStr = matchDate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const home = (match.homeTeam && (match.homeTeam.shortName || match.homeTeam.name)) || 'PSG';
  const away = (match.awayTeam && (match.awayTeam.shortName || match.awayTeam.name)) || 'Adversaire';
  const compInfo = getCompetitionShortLabel(match.competition);
  const compPart = compInfo.isChampionsLeague ? `⭐ ${compInfo.notifLabel}` : compInfo.notifLabel;

  return `⚽ PSG • ${compPart} (${dayLabel} à ${heureStr}) : ${home} vs ${away}`;
}

function computePsgLineForDate(refDate) {
  if (!cachedPsgMatches || cachedPsgMatches.length === 0) return '';
  const refMs = refDate.getTime();
  const match = cachedPsgMatches.find((m) => isMatchWithin48Hours(m.utcDate, refMs));
  return match ? formatPsgMatchNotificationLine(match, refDate) : '';
}

function buildAutoBriefBodyForDay(dayIndex) {
  const cfg = getConfig();
  const [hh, mm] = (cfg.notifTime || '07:00').split(':').map(Number);
  const { targetDate, entry } = ensureBriefEntryForDay(dayIndex, false);
  const refDate = dayIndex === 0
    ? new Date()
    : new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), hh || 7, mm || 0, 0, 0);

  const blocks = [];

  // 1. Notes actives (si existantes)
  const sortedNotes = sortNotes(notes);
  if (sortedNotes.length > 0) {
    const noteLines = sortedNotes.slice(0, 3).map((n) => {
      const clean = n.text.replace(/\s+/g, ' ').trim();
      const shortText = clean.length > 65 ? clean.slice(0, 62) + '...' : clean;
      return `📝 ${shortText}`;
    });
    if (sortedNotes.length > 3) {
      noteLines.push(`📝 +${sortedNotes.length - 3} autre(s) note(s)`);
    }
    blocks.push(noteLines.join('\n'));
  }

  // 2. Agenda du jour (uniquement pour aujourd'hui, l'API charge le jour J)
  if (dayIndex === 0 && latestCalendarLines && latestCalendarLines.length > 0) {
    blocks.push(latestCalendarLines.join('\n'));
  }

  // 3. PSG (< 48h par rapport au jour du brief)
  const psgLine = computePsgLineForDate(refDate);
  if (psgLine) {
    blocks.push(psgLine);
  }

  // 4. Météo du jour concerné (J pour aujourd'hui, J+1 pour demain)
  const weatherLine = latestWeatherLines[dayIndex] || latestWeatherLines[0];
  if (weatherLine) {
    blocks.push(weatherLine);
  }

  // 5. Mot doux (si switch ON sur ce brief précis)
  if (entry.includeLove !== false && entry.phraseId) {
    const phrase = getPhraseById(entry.phraseId);
    if (phrase && phrase.text) {
      blocks.push(`💌 ${resolveAdaptivePhraseText(phrase.text, targetDate)}`);
    }
  }

  // Saut d'une ligne entre chaque bloc d'information pour une notif aérée
  return blocks.length > 0 ? blocks.join('\n\n') : '☀️ Brief matinal BlondiNews prêt.';
}

function getEffectiveBriefBodyForDay(dayIndex) {
  const { entry } = ensureBriefEntryForDay(dayIndex, false);
  if (entry.customText && entry.customText.trim().length > 0) {
    return entry.customText.trim();
  }
  return buildAutoBriefBodyForDay(dayIndex);
}

function renderBriefEditors() {
  const cfg = getConfig();
  [
    { idx: 0, slot: 'today', labelPrefix: "Aujourd'hui" },
    { idx: 1, slot: 'tomorrow', labelPrefix: 'Demain' }
  ].forEach(({ idx, slot, labelPrefix }) => {
    const { targetDate, entry } = ensureBriefEntryForDay(idx, false);
    const titleEl = document.getElementById(`brief-title-${slot}`);
    const stateEl = document.getElementById(`brief-state-${slot}`);
    const loveToggle = document.getElementById(`brief-love-${slot}`);
    const textArea = document.getElementById(`brief-text-${slot}`);

    if (titleEl) {
      const dayStr = targetDate.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
      titleEl.textContent = `${labelPrefix} (${dayStr}) • ${cfg.notifTime}`;
    }
    if (stateEl) {
      stateEl.textContent = entry.customText ? '✏️ Personnalisé à la main' : '⚡ Généré automatiquement';
    }
    if (loveToggle) {
      loveToggle.checked = entry.includeLove !== false;
    }
    if (textArea && document.activeElement !== textArea) {
      textArea.value = getEffectiveBriefBodyForDay(idx);
    }
  });
}

function bindBriefEditorEvents(dayIndex, slot) {
  const loveToggle = document.getElementById(`brief-love-${slot}`);
  const textArea = document.getElementById(`brief-text-${slot}`);
  const rerollBtn = document.getElementById(`brief-reroll-${slot}`);
  const copyBtn = document.getElementById(`brief-copy-${slot}`);
  const resetBtn = document.getElementById(`brief-reset-${slot}`);
  const saveBtn = document.getElementById(`brief-save-${slot}`);

  loveToggle.addEventListener('change', async (e) => {
    const { dateKey, entry } = ensureBriefEntryForDay(dayIndex, false);
    entry.includeLove = e.target.checked;
    entry.customText = null;
    briefsState[dateKey] = entry;
    saveBriefsState();
    if (dayIndex === 0) renderTodayLoveCard();
    renderBriefEditors();
    showToast(entry.includeLove ? 'Mot doux activé pour ce brief ✓' : 'Mot doux retiré de ce brief');
    await pushGistState();
  });

  rerollBtn.addEventListener('click', async () => {
    if (!lovePhrasesPool || lovePhrasesPool.length === 0) {
      showToast('Phrases en cours de chargement...');
      return;
    }
    const { dateKey, entry } = ensureBriefEntryForDay(dayIndex, true);
    entry.includeLove = true;
    entry.customText = null;
    briefsState[dateKey] = entry;
    saveBriefsState();
    if (dayIndex === 0) renderTodayLoveCard();
    renderBriefEditors();
    showToast('Nouvelle phrase tirée 🎲');
    await pushGistState();
  });

  copyBtn.addEventListener('click', async () => {
    const text = textArea.value.trim() || getEffectiveBriefBodyForDay(dayIndex);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Brief copié ✓');
    } catch {
      showToast('Copie automatique indisponible');
    }
  });

  resetBtn.addEventListener('click', async () => {
    const { dateKey, entry } = ensureBriefEntryForDay(dayIndex, false);
    entry.customText = null;
    briefsState[dateKey] = entry;
    saveBriefsState();
    textArea.value = buildAutoBriefBodyForDay(dayIndex);
    renderBriefEditors();
    showToast('Brief réinitialisé en mode auto ↺');
    await pushGistState();
  });

  saveBtn.addEventListener('click', async () => {
    const { dateKey, entry } = ensureBriefEntryForDay(dayIndex, false);
    const val = textArea.value.trim();
    entry.customText = val.length > 0 ? val : null;
    briefsState[dateKey] = entry;
    saveBriefsState();
    renderBriefEditors();
    showToast('Brief enregistré 💾');
    await pushGistState();
  });
}

bindBriefEditorEvents(0, 'today');
bindBriefEditorEvents(1, 'tomorrow');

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

async function sendLocalMorningNotification(isTest = false) {
  const allowed = await ensureNotificationPermission();
  if (!allowed) return false;

  pruneExpiredDailyPostcard();
  await syncDailyPhotoNotificationCache();

  const cfg = getConfig();
  const title = isTest ? `${cfg.title} • Test brief (${cfg.notifTime})` : `${cfg.title} • Brief du matin`;
  const body = getEffectiveBriefBodyForDay(0);
  const options = {
    body,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: isTest ? 'blondinews-test' : 'blondinews-morning',
    renotify: true,
    vibrate: [120, 60, 120],
    data: { url: './' }
  };

  if (postcardsState.daily && isDailyPhotoActive(postcardsState.daily)) {
    const stamp = postcardsState.daily.photoPublishedAt || postcardsState.daily.updatedAt || Date.now();
    options.image = `./daily-postcard.jpg?t=${stamp}`;
  }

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
  if (enabled) await ensureNotificationPermission();
  saveConfig({ notifEnabled: enabled, sharedSettingsUpdatedAt: Date.now() });
  applyConfig();
  showToast(enabled ? 'Notifications activées ✓' : 'Notifications désactivées');
  await pushGistState();
});

document.getElementById('save-notif-btn').addEventListener('click', async () => {
  const timeVal = document.getElementById('edit-notif-time').value;
  if (!isValidTimeFormat(timeVal)) {
    showToast('Heure invalide (format HH:MM)');
    return;
  }
  const enabled = document.getElementById('edit-notif-enabled').checked;
  if (enabled) await ensureNotificationPermission();
  saveConfig({ notifTime: timeVal, notifEnabled: enabled, sharedSettingsUpdatedAt: Date.now() });
  applyConfig();
  showToast(`Notification réglée sur ${timeVal} ✓`);
  await pushGistState();
});

document.getElementById('test-notif-btn').addEventListener('click', async () => {
  const ok = await sendLocalMorningNotification(true);
  if (ok) showToast('Notification de test envoyée ✓');
});

function checkLocalMorningSchedule() {
  const cfg = getConfig();
  if (!cfg.notifEnabled || !('Notification' in window) || Notification.permission !== 'granted') return;

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  if (localStorage.getItem('blondinews_last_notif') === todayKey) return;

  const [targetH, targetM] = cfg.notifTime.split(':').map(Number);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = targetH * 60 + targetM;

  if (nowMinutes >= targetMinutes && nowMinutes <= targetMinutes + 90) {
    localStorage.setItem('blondinews_last_notif', todayKey);
    sendLocalMorningNotification(false);
  }
}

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

// 8. Date du jour
document.getElementById('current-date').textContent = new Date().toLocaleDateString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long'
});

// 9. Météo via Open-Meteo (stocke J et J+1 séparément pour les 2 briefs)
const WEATHER_CODES = {
  0: ['☀️', 'Ensoleillé'], 1: ['🌤️', 'Peu nuageux'], 2: ['⛅', 'Nuageux'],
  3: ['☁️', 'Couvert'], 45: ['🌫️', 'Brouillard'], 48: ['🌫️', 'Brouillard'],
  51: ['🌦️', 'Bruine'], 61: ['🌧️', 'Pluie faible'], 63: ['🌧️', 'Pluie'],
  65: ['🌧️', 'Forte pluie'], 71: ['❄️', 'Neige'], 80: ['🌦️', 'Averses'],
  95: ['⛈️', 'Orage']
};

function buildWeatherAdvice(hourly, daily) {
  if (!hourly || !Array.isArray(hourly.time)) return '';
  const probs = hourly.precipitation_probability || [];
  const appTemps = hourly.apparent_temperature || [];
  const temps = hourly.temperature_2m || [];

  let peakRain = 0;
  let peakRainHour = null;
  for (let h = 7; h <= 22 && h < probs.length; h++) {
    if (probs[h] > peakRain) {
      peakRain = probs[h];
      peakRainHour = h;
    }
  }
  if (peakRain >= 45 && peakRainHour !== null) {
    return `☔ Parapluie conseillé vers ${String(peakRainHour).padStart(2, '0')}h (${peakRain}% de risque de pluie)`;
  }

  const morningApp = appTemps[8] !== undefined ? Math.round(appTemps[8]) : (temps[8] !== undefined ? Math.round(temps[8]) : null);
  if (morningApp !== null && morningApp <= 3) {
    return `🧣 Matinée fraîche : ressenti ${morningApp}° vers 08h, couvrez-vous bien`;
  }

  const maxT = daily && daily.temperature_2m_max ? Math.round(daily.temperature_2m_max[0]) : null;
  if (maxT !== null && maxT >= 26) {
    return `🧴 Chaleur prévue (${maxT}° max) : pensez à bien vous hydrater`;
  }

  const todayCode = daily && daily.weathercode ? daily.weathercode[0] : 0;
  if (todayCode <= 1) {
    return '😎 Journée lumineuse et dégagée sur le secteur';
  }
  return '🌤️ Temps calme aujourd’hui, pas de pluie marquée attendue';
}

async function loadWeather() {
  const { lat, lon, city } = getConfig();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min&hourly=temperature_2m,apparent_temperature,precipitation_probability,weathercode&timezone=Europe%2FParis&forecast_days=2`;
  const container = document.getElementById('weather-content');

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error();
    const { daily, hourly } = await res.json();
    const labels = ["Aujourd'hui", "Demain"];

    [0, 1].forEach((i) => {
      const code = daily.weathercode[i];
      isRainyByDay[i] = [51, 61, 63, 65, 80, 95].includes(code);
      const [icon, desc] = WEATHER_CODES[code] || ['🌡️', 'Variable'];
      latestWeatherLines[i] = `${icon} Météo (${city}) : ${Math.round(daily.temperature_2m_min[i])}° / ${Math.round(daily.temperature_2m_max[i])}° • ${desc}`;
    });

    const daysHtml = `<div class="weather-grid">` + labels.map((label, i) => {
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

    const adviceText = buildWeatherAdvice(hourly, daily);
    const adviceHtml = adviceText ? `<div class="weather-advice">${adviceText}</div>` : '';

    let slotsHtml = '';
    if (hourly && Array.isArray(hourly.temperature_2m) && hourly.temperature_2m.length >= 22) {
      const targetHours = [9, 13, 17, 21];
      slotsHtml = `<div class="weather-hourly-row">` + targetHours.map((h) => {
        const [sIcon] = WEATHER_CODES[hourly.weathercode[h]] || ['🌡️', ''];
        const sTemp = Math.round(hourly.temperature_2m[h]);
        const sRain = hourly.precipitation_probability ? hourly.precipitation_probability[h] : 0;
        const rainHtml = sRain >= 25 ? `<span class="weather-slot-rain">💧 ${sRain}%</span>` : '';
        return `
          <div class="weather-slot">
            <span class="weather-slot-hour">${String(h).padStart(2, '0')}h</span>
            <span class="weather-slot-icon">${sIcon}</span>
            <span class="weather-slot-temp">${sTemp}°</span>
            ${rainHtml}
          </div>`;
      }).join('') + `</div>`;
    }

    container.innerHTML = daysHtml + adviceHtml + slotsHtml;
    renderBriefEditors();
  } catch {
    container.textContent = 'Impossible de charger la météo.';
  }
}

// 10. Calendrier PSG (3 prochains matchs + vrai logo PSG en fond + badge LDC propre sans astérisques)
function formatGcalCompactUtc(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function buildGoogleCalendarMatchUrl(match) {
  const home = (match.homeTeam && (match.homeTeam.shortName || match.homeTeam.name)) || 'PSG';
  const away = (match.awayTeam && (match.awayTeam.shortName || match.awayTeam.name)) || 'Adversaire';
  const compInfo = getCompetitionShortLabel(match.competition);
  const start = new Date(match.utcDate);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `⚽ ${home} vs ${away} (${compInfo.label})`,
    dates: `${formatGcalCompactUtc(start)}/${formatGcalCompactUtc(end)}`,
    details: `Match PSG • ${compInfo.label} (ajouté via BlondiNews)`
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

async function loadPSG() {
  const container = document.getElementById('psg-content');
  const badge48h = document.getElementById('psg-48h-badge');
  cachedPsgMatches = [];
  hideEl(badge48h);
  try {
    const res = await fetch('./data/psg.json?t=' + Date.now());
    if (!res.ok) throw new Error();
    const data = await res.json();

    const rawMatches = Array.isArray(data.matches) ? data.matches : [];
    const nowMs = Date.now();
    const futureOrCurrent = rawMatches
      .filter((m) => m && m.utcDate && (new Date(m.utcDate).getTime() + 3 * 3600 * 1000) >= nowMs)
      .sort((a, b) => new Date(a.utcDate).getTime() - new Date(b.utcDate).getTime());

    cachedPsgMatches = futureOrCurrent.length > 0 ? futureOrCurrent : rawMatches;
    const displayMatches = cachedPsgMatches.slice(0, 3);

    const psgTeam = displayMatches
      .flatMap((m) => [m.homeTeam, m.awayTeam])
      .find((t) => t && (t.id === 524 || /paris|psg/i.test(t.name || t.shortName || '')) && t.crest);
    if (psgTeam && psgTeam.crest) {
      document.documentElement.style.setProperty('--psg-crest-url', `url("${psgTeam.crest}")`);
    }

    if (displayMatches.length === 0) {
      container.innerHTML = `<p class="muted">Aucun match chargé dans <code>data/psg.json</code>.</p>
        <div class="match-actions-row">
          <a class="gcal-add-btn" href="https://github.com/BastienDL/BlondiNews/actions" target="_blank" rel="noopener noreferrer">⚡ Lancer la synchro PSG sur GitHub</a>
        </div>`;
      renderBriefEditors();
      return;
    }

    if (computePsgLineForDate(new Date())) {
      showEl(badge48h);
    }

    container.innerHTML = displayMatches.map((m) => {
      const date = new Date(m.utcDate).toLocaleString('fr-FR', {
        weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      const homeName = escapeHtmlAttr((m.homeTeam && (m.homeTeam.shortName || m.homeTeam.name)) || 'Domicile');
      const awayName = escapeHtmlAttr((m.awayTeam && (m.awayTeam.shortName || m.awayTeam.name)) || 'Extérieur');
      const compInfo = getCompetitionShortLabel(m.competition);
      const compText = compInfo.isChampionsLeague ? `⭐ ${escapeHtmlAttr(compInfo.label)}` : escapeHtmlAttr(compInfo.label);
      const compClass = compInfo.isChampionsLeague ? 'match-comp ucl-badge' : 'match-comp';
      const gcalUrl = escapeHtmlAttr(buildGoogleCalendarMatchUrl(m));
      return `
        <div class="match-item">
          <div class="match-top-row">
            <div class="match-date">${date}</div>
            <span class="${compClass}">${compText}</span>
          </div>
          <div class="match-teams-row">
            <span class="team-slot">${renderTeamLogoHtml(m.homeTeam)}<span>${homeName}</span></span>
            <span class="match-vs">vs</span>
            <span class="team-slot">${renderTeamLogoHtml(m.awayTeam)}<span>${awayName}</span></span>
          </div>
          <div class="match-actions-row">
            <a class="gcal-add-btn" href="${gcalUrl}" target="_blank" rel="noopener noreferrer">📅 Ajouter à Google Agenda</a>
          </div>
        </div>`;
    }).join('');
    renderBriefEditors();
  } catch {
    container.innerHTML = `<span class="muted">En attente de la synchronisation PSG.</span>
      <div class="match-actions-row">
        <a class="gcal-add-btn" href="https://github.com/BastienDL/BlondiNews/actions" target="_blank" rel="noopener noreferrer">⚡ Ouvrir GitHub Actions</a>
      </div>`;
    renderBriefEditors();
  }
}

// Initialisation garantie en mode Consultation + Cockpit déplié par défaut
hideEl(adminPanel);
hideEl(adminDot);
hideEl(authModal);
hideEl(authError);
hideEl(installModal);
hideEl(document.getElementById('gallery-modal'));
hideEl(document.getElementById('postcard-detail-modal'));

const justPairedFromLink = consumePairingLinkFromHash();

applyTheme(getSavedTheme(), true);
startBgCanvas();
postcardsState = loadLocalPostcardsState();
pruneExpiredDailyPostcard();
syncDailyPhotoNotificationCache();
renderPostcardAdminUI();
renderSouvenirsGallery();
setInterval(() => {
  if (pruneExpiredDailyPostcard()) {
    renderTodayLoveCard();
    renderPostcardAdminUI();
  }
}, 60000);
briefsState = loadBriefsState();
pruneOldBriefsState();
blondiStatus = loadLocalStatus();
cockpitCollapsed = false;
applyCockpitState();
updateHudClock();
setInterval(updateHudClock, 30000);
updateNextMilestoneCountdown();
renderBlondiStatus();
applyConfig();

const initialPurge = purgeExpiredNotes(loadLocalNotes());
notes = sortNotes(initialPurge.active);
saveLocalNotes();
renderNotes();

Promise.all([loadWeather(), loadPSG(), syncFromGist(true), loadGoogleCalendar()]).then(async () => {
  await loadDailyLovePhrase();
  renderBriefEditors();
  checkLocalMorningSchedule();
  if (justPairedFromLink) {
    showToast('Appareil appairé et synchronisé ✓');
  }
});
setInterval(checkLocalMorningSchedule, 60000);
setInterval(triggerAutoResyncIfNeeded, 180000);
