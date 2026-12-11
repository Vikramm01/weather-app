// ---------- Backend URL ----------
const API = 'http://localhost:4000/api';

// ---------- Settings (state) ----------
let unit = localStorage.getItem('unit') || 'celsius';
let last = null; // last place, so we can redraw when the unit changes
let token = localStorage.getItem('token') || null;
let favorites = [];

// Weather code -> [emoji, description]
const CODES = {
  0: ['☀️', 'Clear sky'], 1: ['🌤️', 'Mainly clear'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Overcast'],
  45: ['🌫️', 'Fog'], 48: ['🌫️', 'Fog'],
  51: ['🌦️', 'Light drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌦️', 'Heavy drizzle'],
  61: ['🌧️', 'Light rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'],
  71: ['🌨️', 'Light snow'], 73: ['🌨️', 'Snow'], 75: ['❄️', 'Heavy snow'],
  80: ['🌦️', 'Rain showers'], 81: ['🌧️', 'Rain showers'], 82: ['⛈️', 'Violent showers'],
  95: ['⛈️', 'Thunderstorm'], 96: ['⛈️', 'Thunderstorm with hail'], 99: ['⛈️', 'Thunderstorm with hail']
};
const getCode = (c) => CODES[c] || ['🌡️', 'Unknown'];

// Weather code -> background category
function category(c) {
  if (c <= 1) return 'clear';
  if (c <= 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'rain';
}

// AQI number -> text
function aqiText(v) {
  if (v === null || v === undefined) return 'N/A';
  if (v <= 50) return v + ' Good';
  if (v <= 100) return v + ' Moderate';
  if (v <= 150) return v + ' Unhealthy for sensitive groups';
  if (v <= 200) return v + ' Unhealthy';
  return v + ' Very unhealthy';
}

// Make text safe before putting it into innerHTML
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// HTML elements
const form = document.getElementById('searchForm');
const input = document.getElementById('cityInput');
const locBtn = document.getElementById('locBtn');
const recentBox = document.getElementById('recent');
const result = document.getElementById('result');
const unitBtn = document.getElementById('unitBtn');
const themeBtn = document.getElementById('themeBtn');
const sugBox = document.getElementById('suggestions');

// ---------- Recent searches (localStorage) ----------
function getRecent() {
  try {
    const list = JSON.parse(localStorage.getItem('recent2') || '[]');
    return list.filter((x) => x && typeof x === 'object');
  } catch (e) { return []; }
}

function addRecent(place) {
  const list = [place, ...getRecent().filter((x) => x.label !== place.label)].slice(0, 5);
  try { localStorage.setItem('recent2', JSON.stringify(list)); } catch (e) {}
  showRecent();
}

function showRecent() {
  recentBox.innerHTML = '';
  getRecent().forEach((place) => {
    const b = document.createElement('button');
    b.textContent = place.name;
    b.onclick = () => loadPlace(place);
    recentBox.appendChild(b);
  });
}

// ---------- Geocoding (through backend, cached) ----------
async function geocode(name, count) {
  const url = API + '/weather/search?count=' + count + '&q=' + encodeURIComponent(name);
  const data = await (await fetch(url)).json();
  return (data.results || []).map((c) => ({
    name: c.name,
    lat: c.latitude,
    lon: c.longitude,
    sub: [c.admin1, c.country].filter(Boolean).join(', '),
    label: c.name + (c.country ? ', ' + c.country : '')
  }));
}

// ---------- Search suggestions (autocomplete) ----------
let timer = null;
let latestQuery = '';

input.addEventListener('input', () => {
  clearTimeout(timer);
  const text = input.value.trim();
  latestQuery = text;
  if (text.length < 2) { hideSuggestions(); return; }
  // debounce: call the API only after the user stops typing
  timer = setTimeout(async () => {
    try {
      const places = await geocode(text, 5);
      if (text !== latestQuery) return; // old response, ignore
      showSuggestions(places);
    } catch (e) { hideSuggestions(); }
  }, 300);
});

function showSuggestions(places) {
  if (!places.length) { hideSuggestions(); return; }
  sugBox.innerHTML = '';
  places.forEach((p) => {
    const li = document.createElement('li');
    li.innerHTML = '<b>' + esc(p.name) + '</b> <span class="sub">' + esc(p.sub) + '</span>';
    li.addEventListener('mousedown', (e) => {
      e.preventDefault();
      hideSuggestions();
      loadPlace(p);
    });
    sugBox.appendChild(li);
  });
  sugBox.hidden = false;
}

function hideSuggestions() { sugBox.hidden = true; sugBox.innerHTML = ''; }
input.addEventListener('blur', hideSuggestions);

// ---------- Load weather for a place ----------
async function loadPlace(place) {
  input.value = place.name;
  result.innerHTML = '<div class="message">Loading...</div>';
  try {
    await showWeather(place.lat, place.lon, place.label);
    addRecent(place);
  } catch (err) {
    result.innerHTML = '<div class="message error">' + esc(err.message) + '</div>';
  }
}

async function searchCity(name) {
  result.innerHTML = '<div class="message">Loading...</div>';
  try {
    const places = await geocode(name, 1);
    if (!places.length) throw new Error('City not found: ' + name);
    await loadPlace(places[0]);
  } catch (err) {
    result.innerHTML = '<div class="message error">' + esc(err.message) + '</div>';
  }
}

// ---------- Weather API (backend proxy) ----------
async function showWeather(lat, lon, label) {
  last = { lat, lon, label };
  const sym = unit === 'celsius' ? '°C' : '°F';
  const windUnit = unit === 'celsius' ? 'km/h' : 'mph';

  const weatherUrl = API + '/weather?lat=' + lat + '&lon=' + lon + '&unit=' + unit;
  const aqiUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + lat +
    '&longitude=' + lon + '&current=us_aqi';

  // Fetch both together. If AQI fails, the app still works.
  const [res, aqiData] = await Promise.all([
    fetch(weatherUrl),
    fetch(aqiUrl).then((r) => r.json()).catch(() => null)
  ]);
  if (!res.ok) throw new Error('Could not load weather data');
  const data = await res.json();

  const now = data.current;
  const [icon, desc] = getCode(now.weather_code);
  document.body.setAttribute('data-weather', category(now.weather_code));

  const sunrise = data.daily.sunrise[0].slice(11, 16);
  const sunset = data.daily.sunset[0].slice(11, 16);
  const uv = Math.round(data.daily.uv_index_max[0]);
  const aqi = aqiData && aqiData.current ? aqiData.current.us_aqi : null;

  // 5-day forecast
  let days = '';
  data.daily.time.slice(0, 5).forEach((date, i) => {
    const [dayIcon] = getCode(data.daily.weather_code[i]);
    const dayName = i === 0 ? 'Today' : new Date(date).toLocaleDateString('en', { weekday: 'short' });
    days += '<div class="day">' +
      '<div class="muted">' + dayName + '</div>' +
      '<div class="icon">' + dayIcon + '</div>' +
      '<b>' + Math.round(data.daily.temperature_2m_max[i]) + '°</b> ' +
      '<span class="muted">' + Math.round(data.daily.temperature_2m_min[i]) + '°</span>' +
      '</div>';
  });

  // Next 24 hours
  const found = data.hourly.time.findIndex((t) => t >= now.time.slice(0, 13) + ':00');
  const start = Math.max(0, found);
  let hours = '';
  for (let i = start; i < start + 24 && i < data.hourly.time.length; i++) {
    const time = data.hourly.time[i].slice(11, 16);
    const [hIcon] = getCode(data.hourly.weather_code[i]);
    hours += '<div class="hour">' +
      '<div class="muted">' + time + '</div>' +
      '<div>' + hIcon + '</div>' +
      '<b>' + Math.round(data.hourly.temperature_2m[i]) + '°</b>' +
      '</div>';
  }

  result.innerHTML =
    '<div class="card hero">' +
      '<div class="now">' +
        '<div><div class="muted">' + esc(label) + starHtml(label) + '</div>' +
        '<div class="temp">' + Math.round(now.temperature_2m) + sym + '</div>' +
        '<div>' + desc + '</div></div>' +
        '<div class="icon">' + icon + '</div>' +
      '</div>' +
      '<div class="stats">' +
        '<div><div class="muted">Feels like</div><b>' + Math.round(now.apparent_temperature) + sym + '</b></div>' +
        '<div><div class="muted">Humidity</div><b>' + now.relative_humidity_2m + '%</b></div>' +
        '<div><div class="muted">Wind</div><b>' + now.wind_speed_10m + ' ' + windUnit + '</b></div>' +
      '</div>' +
      '<div class="stats">' +
        '<div><div class="muted">Sunrise</div><b>' + sunrise + '</b></div>' +
        '<div><div class="muted">Sunset</div><b>' + sunset + '</b></div>' +
        '<div><div class="muted">UV index</div><b>' + uv + '</b></div>' +
        '<div><div class="muted">Air quality</div><b>' + aqiText(aqi) + '</b></div>' +
      '</div>' +
    '</div>' +
    '<div class="card"><div class="title">Next 24 hours</div>' +
    '<div class="hours">' + hours + '</div></div>' +
    '<div class="card"><div class="title">5-day forecast</div>' +
    '<div class="days">' + days + '</div></div>';
  bindStar();
  renderExtras({ now, uv, aqi, lat, lon });
}

// ---------- Search + location events ----------
form.addEventListener('submit', (e) => {
  e.preventDefault();
  hideSuggestions();
  const name = input.value.trim();
  if (name) searchCity(name);
});

locBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    result.innerHTML = '<div class="message error">Location is not supported in this browser</div>';
    return;
  }
  result.innerHTML = '<div class="message">Finding your location...</div>';
  navigator.geolocation.getCurrentPosition(
    (pos) => showWeather(pos.coords.latitude, pos.coords.longitude, 'Your location')
      .catch((err) => { result.innerHTML = '<div class="message error">' + esc(err.message) + '</div>'; }),
    () => { result.innerHTML = '<div class="message error">Location permission was denied</div>'; }
  );
});

// ---------- Unit toggle (°C / °F) ----------
unitBtn.textContent = unit === 'celsius' ? '°C' : '°F';
unitBtn.addEventListener('click', () => {
  unit = unit === 'celsius' ? 'fahrenheit' : 'celsius';
  try { localStorage.setItem('unit', unit); } catch (e) {}
  unitBtn.textContent = unit === 'celsius' ? '°C' : '°F';
  if (last) showWeather(last.lat, last.lon, last.label);
});

// ---------- Dark / light theme ----------
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
  try { localStorage.setItem('theme', t); } catch (e) {}
}
setTheme(localStorage.getItem('theme') || 'light');
themeBtn.addEventListener('click', () => {
  setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

// ---------- Login + Favourites ----------
const authBtn = document.getElementById('authBtn');
const userName = document.getElementById('userName');
const favsBox = document.getElementById('favs');
const authDialog = document.getElementById('authDialog');
const authForm = document.getElementById('authForm');
const authTitle = document.getElementById('authTitle');
const authErr = document.getElementById('authErr');
const authSubmit = document.getElementById('authSubmit');
const authSwitch = document.getElementById('authSwitch');
const nameInput = document.getElementById('nameInput');
const emailInput = document.getElementById('emailInput');
const passInput = document.getElementById('passInput');
let mode = 'login';

// Helper to call the backend (token is added automatically)
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(API + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) logout();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function setMode(m) {
  mode = m;
  const reg = m === 'register';
  authTitle.textContent = reg ? 'Create account' : 'Login';
  authSubmit.textContent = reg ? 'Register' : 'Login';
  authSwitch.textContent = reg ? 'Already have an account? Login' : 'Create a new account';
  nameInput.hidden = !reg;
  nameInput.required = reg;
  authErr.textContent = '';
}

function openAuth() { setMode('login'); authForm.reset(); authDialog.showModal(); }

authSwitch.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
document.getElementById('authClose').addEventListener('click', () => authDialog.close());

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const body = { email: emailInput.value, password: passInput.value };
    if (mode === 'register') body.name = nameInput.value;
    const data = await api('/auth/' + mode, { method: 'POST', body: JSON.stringify(body) });
    token = data.token;
    try {
      localStorage.setItem('token', token);
      localStorage.setItem('userName', data.user.name);
    } catch (err) {}
    authDialog.close();
    updateAuthUI();
    await loadFavorites();
    updateStar();
  } catch (err) {
    authErr.textContent = err.message;
  }
});

function logout() {
  token = null;
  favorites = [];
  try { localStorage.removeItem('token'); localStorage.removeItem('userName'); } catch (e) {}
  updateAuthUI();
  renderFavs();
  updateStar();
}

function updateAuthUI() {
  authBtn.textContent = token ? 'Logout' : 'Login';
  userName.textContent = token ? 'Hi, ' + (localStorage.getItem('userName') || '') : '';
}

authBtn.addEventListener('click', () => { token ? logout() : openAuth(); });

async function loadFavorites() {
  if (!token) { favorites = []; renderFavs(); return; }
  try {
    const data = await api('/favorites');
    favorites = data.favorites;
  } catch (e) { favorites = []; }
  renderFavs();
}

function renderFavs() {
  favsBox.innerHTML = '';
  favorites.forEach((f) => {
    const b = document.createElement('button');
    b.textContent = '⭐ ' + f.name;
    b.onclick = () => loadPlace({ name: f.name, lat: f.lat, lon: f.lon, label: f.label });
    favsBox.appendChild(b);
  });
}

// Star button inside the weather card
function starHtml(label) {
  if (label === 'Your location') return '';
  const on = favorites.some((f) => f.label === label);
  return '<button type="button" id="favBtn" class="star" title="Save as favourite">' + (on ? '★' : '☆') + '</button>';
}

function updateStar() {
  const b = document.getElementById('favBtn');
  if (b && last) b.textContent = favorites.some((f) => f.label === last.label) ? '★' : '☆';
}

function bindStar() {
  const b = document.getElementById('favBtn');
  if (b) b.addEventListener('click', toggleFav);
}

async function toggleFav() {
  if (!token) { openAuth(); return; }
  const existing = favorites.find((f) => f.label === last.label);
  try {
    if (existing) {
      await api('/favorites/' + existing._id, { method: 'DELETE' });
    } else {
      await api('/favorites', {
        method: 'POST',
        body: JSON.stringify({ name: last.label.split(',')[0], label: last.label, lat: last.lat, lon: last.lon })
      });
    }
    await loadFavorites();
    updateStar();
  } catch (err) {
    alert(err.message);
  }
}

function initAuth() {
  updateAuthUI();
  loadFavorites().then(updateStar);
}

// ---------- Smart advice + Activities + AQI chart ----------
let aqiChart = null;
const isRain = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

// Logic always runs in °C and km/h, even if the user sees °F
function metric(now) {
  return {
    t: unit === 'celsius' ? now.temperature_2m : (now.temperature_2m - 32) * 5 / 9,
    wind: unit === 'celsius' ? now.wind_speed_10m : now.wind_speed_10m * 1.609,
    hum: now.relative_humidity_2m,
    code: now.weather_code
  };
}

function getAdvice(m, uv, aqi) {
  const tips = [];
  if (aqi !== null && aqi !== undefined) {
    if (aqi > 200) tips.push('😷 Air quality is very unhealthy. Stay indoors, or wear an N95 mask if you must go out.');
    else if (aqi > 150) tips.push('😷 Air quality is unhealthy. Wear a mask and avoid outdoor exercise.');
    else if (aqi > 100) tips.push('⚠️ Children, older adults and people with asthma should limit time outdoors.');
    else tips.push('✅ Air quality is fine for outdoor activities.');
  }
  if (isRain(m.code)) tips.push('☔ Rain is expected. Carry an umbrella or raincoat.');
  if (m.code === 45 || m.code === 48) tips.push('🌫️ It is foggy. Drive slowly and keep your lights on.');
  if (uv >= 8) tips.push('🧴 UV is very high. Use sunscreen and avoid direct sun at midday.');
  else if (uv >= 6) tips.push('🧴 UV is high. Use sunscreen or wear a hat.');
  if (m.t >= 40) tips.push('🥵 Extreme heat. Drink plenty of water and avoid going out in the afternoon.');
  else if (m.t >= 35) tips.push('☀️ It is very hot. Stay hydrated and wear light clothes.');
  else if (m.t <= 5) tips.push('🧥 Freezing cold. Wear warm clothes.');
  else if (m.t <= 12) tips.push('🧣 It is cold. Take a jacket.');
  if (m.wind >= 40) tips.push('💨 Strong wind. Be careful if you are riding a bike.');
  return tips;
}

function getActivities(m, aqi) {
  const a = aqi || 0;
  const rain = isRain(m.code);
  const make = (name, reasons) => ({ name, ok: reasons.length === 0, why: reasons[0] || 'Conditions are good' });

  const cricket = [];
  if (rain) cricket.push('It is raining');
  if (a > 150) cricket.push('Poor air quality');
  if (m.t > 36) cricket.push('Too hot');
  if (m.t < 8) cricket.push('Too cold');
  if (m.wind >= 40) cricket.push('Wind is too strong');

  const run = [];
  if (rain) run.push('It is raining');
  if (a > 100) run.push('Air quality is high');
  if (m.t > 32) run.push('It is too hot');
  if (m.t < 2) run.push('Too cold');

  const dry = [];
  if (rain) dry.push('Clothes will get wet');
  if (m.hum > 80) dry.push('Humidity is high');
  if (m.t < 12) dry.push('Will take long in the cold');

  return [make('🏏 Cricket', cricket), make('🏃 Running', run), make('👕 Drying clothes', dry)];
}

function renderExtras({ now, uv, aqi, lat, lon }) {
  const m = metric(now);
  const tips = getAdvice(m, uv, aqi);
  const acts = getActivities(m, aqi);

  result.insertAdjacentHTML('beforeend',
    '<div class="card"><div class="title">Today\'s advice</div>' +
    (tips.length ? tips.map((t) => '<div class="tip">' + esc(t) + '</div>').join('') : '<div class="tip">Everything looks normal today 👍</div>') +
    '</div>' +
    '<div class="card"><div class="title">What can you do today?</div><div class="acts">' +
    acts.map((x) => '<div class="act ' + (x.ok ? 'yes' : 'no') + '"><b>' + x.name + '</b><div class="muted">' +
      (x.ok ? '✅ ' : '❌ ') + esc(x.why) + '</div></div>').join('') +
    '</div></div>' +
    '<div class="card"><div class="title">Air quality, last 7 days (daily average)</div>' +
    '<div class="chartBox"><canvas id="aqiChart"></canvas></div></div>'
  );
  loadAqiChart(lat, lon);
}

async function loadAqiChart(lat, lon) {
  const canvas = document.getElementById('aqiChart');
  if (!canvas || typeof Chart === 'undefined') return;
  try {
    const url = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + lat +
      '&longitude=' + lon + '&hourly=us_aqi&past_days=7&forecast_days=1&timezone=auto';
    const data = await (await fetch(url)).json();
    const byDay = {};
    data.hourly.time.forEach((t, i) => {
      const v = data.hourly.us_aqi[i];
      if (v === null || v === undefined) return;
      const d = t.slice(0, 10);
      (byDay[d] = byDay[d] || []).push(v);
    });
    const days = Object.keys(byDay);
    const avg = days.map((d) => Math.round(byDay[d].reduce((s, v) => s + v, 0) / byDay[d].length));
    const colors = avg.map((v) => v <= 50 ? '#16a34a' : v <= 100 ? '#eab308' : v <= 150 ? '#f97316' : v <= 200 ? '#dc2626' : '#7e22ce');

    if (aqiChart) aqiChart.destroy();
    aqiChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: days.map((d) => new Date(d).toLocaleDateString('en', { weekday: 'short', day: 'numeric' })),
        datasets: [{ label: 'AQI', data: avg, backgroundColor: colors, borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  } catch (e) {
    canvas.parentElement.innerHTML = '<div class="muted">Could not load AQI history</div>';
  }
}

// ---------- Compare two cities (always in °C for a fair comparison) ----------
async function fetchSummary(place) {
  const [wres, aqiData] = await Promise.all([
    fetch(API + '/weather?lat=' + place.lat + '&lon=' + place.lon + '&unit=celsius'),
    fetch('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + place.lat +
      '&longitude=' + place.lon + '&current=us_aqi').then((r) => r.json()).catch(() => null)
  ]);
  if (!wres.ok) throw new Error('Could not load weather for ' + place.name);
  const d = await wres.json();
  const [icon, desc] = getCode(d.current.weather_code);
  return {
    name: place.name, icon, desc,
    temp: Math.round(d.current.temperature_2m),
    feels: Math.round(d.current.apparent_temperature),
    hum: d.current.relative_humidity_2m,
    wind: d.current.wind_speed_10m,
    uv: Math.round(d.daily.uv_index_max[0]),
    aqi: aqiData && aqiData.current ? aqiData.current.us_aqi : null
  };
}

document.getElementById('cmpForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('cmpOut');
  const a = document.getElementById('cmpA').value.trim();
  const b = document.getElementById('cmpB').value.trim();
  out.innerHTML = '<div class="message">Loading...</div>';
  try {
    let pa;
    if (a) { const r = await geocode(a, 1); if (!r.length) throw new Error('City not found: ' + a); pa = r[0]; }
    else if (last) pa = { name: last.label.split(',')[0], lat: last.lat, lon: last.lon };
    else throw new Error('Please enter City 1');
    const rb = await geocode(b, 1);
    if (!rb.length) throw new Error('City not found: ' + b);
    const [x, y] = await Promise.all([fetchSummary(pa), fetchSummary(rb[0])]);
    const row = (label, f) => '<tr><td>' + label + '</td><td>' + f(x) + '</td><td>' + f(y) + '</td></tr>';
    out.innerHTML = '<table><tr><th></th><th>' + esc(x.name) + '</th><th>' + esc(y.name) + '</th></tr>' +
      row('Weather', (s) => s.icon + ' ' + s.desc) +
      row('Temperature', (s) => s.temp + '°C') +
      row('Feels like', (s) => s.feels + '°C') +
      row('Humidity', (s) => s.hum + '%') +
      row('Wind', (s) => s.wind + ' km/h') +
      row('UV index', (s) => s.uv) +
      row('Air quality', (s) => aqiText(s.aqi)) +
      '</table>';
  } catch (err) {
    out.innerHTML = '<div class="message error">' + esc(err.message) + '</div>';
  }
});

// ---------- Start ----------
initAuth();
showRecent();
searchCity('Panipat');