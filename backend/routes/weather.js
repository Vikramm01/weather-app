const express = require('express');
const router = express.Router();

const cache = new Map();
const TTL = 10 * 60 * 1000; // 10 minute

async function cached(key, url) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < TTL) {
    return { data: hit.data, cached: true };
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error('Upstream API error: ' + res.status);
  const data = await res.json();
  cache.set(key, { data, time: Date.now() });
  return { data, cached: false };
}

// GET /api/weather/search?q=delhi&count=5
router.get('/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.status(400).json({ error: 'q chahiye' });
    const count = Math.min(parseInt(req.query.count) || 5, 10);
    const url = 'https://geocoding-api.open-meteo.com/v1/search?count=' + count + '&name=' + encodeURIComponent(q);
    const { data, cached: c } = await cached('geo:' + q.toLowerCase() + ':' + count, url);
    res.set('X-Cache', c ? 'HIT' : 'MISS');
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// GET /api/weather?lat=..&lon=..&unit=celsius
router.get('/', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    const unit = req.query.unit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
    if (isNaN(lat) || isNaN(lon)) return res.status(400).json({ error: 'lat aur lon chahiye' });

    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code' +
      '&hourly=temperature_2m,weather_code' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&timezone=auto' +
      '&temperature_unit=' + unit +
      '&wind_speed_unit=' + (unit === 'celsius' ? 'kmh' : 'mph');

    const key = 'w:' + lat.toFixed(2) + ',' + lon.toFixed(2) + ',' + unit;
    const { data, cached: c } = await cached(key, url);
    res.set('X-Cache', c ? 'HIT' : 'MISS');
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

module.exports = router;
