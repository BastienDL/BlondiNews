// 1. Enregistrement du Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 2. Date du jour
document.getElementById('current-date').textContent = new Date().toLocaleDateString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long'
});

// 3. Météo via Open-Meteo (Orléans par défaut : lat 47.9029, lon 1.9093)
const WEATHER_CODES = {
  0: ['☀️', 'Ensoleillé'], 1: ['🌤️', 'Peu nuageux'], 2: ['⛅', 'Nuageux'],
  3: ['☁️', 'Couvert'], 45: ['🌫️', 'Brouillard'], 48: ['🌫️', 'Brouillard'],
  51: ['🌦️', 'Bruine'], 61: ['🌧️', 'Pluie faible'], 63: ['🌧️', 'Pluie'],
  65: ['🌧️', 'Forte pluie'], 71: ['❄️', 'Neige'], 80: ['🌦️', 'Averses'],
  95: ['⛈️', 'Orage']
};

async function loadWeather() {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=47.9029&longitude=1.9093&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=Europe%2FParis&forecast_days=2';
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

// 4. Calendrier PSG (lu depuis le fichier mis à jour par GitHub Actions)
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

loadWeather();
loadPSG();
