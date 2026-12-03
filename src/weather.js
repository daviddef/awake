/* Weather for a place, from Open-Meteo (open-meteo.com, free, no key, CC BY 4.0; this page names it in the footer). One request per place
 * gives the hourly forecast for about ten days, so moving the meeting to another hour or day needs no further request. Only a latitude and
 * longitude (rounded to about a kilometre) leave the browser: nothing about the person. A failure is silent: no weather is a normal state. */

const API = "https://api.open-meteo.com/v1/forecast";
const mem = new Map();                      // "lat,lon" -> {at, data | null}
const MAX_AGE = 30 * 60 * 1000;
const HOUR = 3600000;

export const roundPt = n => Math.round(n * 100) / 100;

/** WMO weather code -> {icon, word}. At night a clear or mostly clear sky is the moon. */
export function wmo(code, isDay = true) {
  const c = Number(code);
  if (c === 0 || c === 1) return { icon: isDay ? "sun" : "moon", word: c === 0 ? "clear" : "mostly clear" };
  if (c === 2) return { icon: "partly", word: "partly cloudy" };
  if (c === 3) return { icon: "cloud", word: "overcast" };
  if (c === 45 || c === 48) return { icon: "fog", word: "fog" };
  if (c >= 51 && c <= 57) return { icon: "rain", word: "drizzle" };
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { icon: "rain", word: c >= 80 ? "showers" : "rain" };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { icon: "snow", word: "snow" };
  if (c >= 95 && c <= 99) return { icon: "storm", word: "thunderstorm" };
  return { icon: "cloud", word: "cloudy" };
}

export const weatherUrl = (lat, lon) =>
  `${API}?latitude=${roundPt(lat)}&longitude=${roundPt(lon)}&hourly=temperature_2m,weather_code,precipitation_probability,is_day&timeformat=unixtime&timezone=GMT&past_days=1&forecast_days=10`;

/** {t: [ms], temp: [°C], code: [], pop: [% or null], day: [bool]} or null (never throws). */
export async function fetchWeather({ lat, lon }, { fetchImpl = fetch, timeoutMs = 7000, nowMs = Date.now() } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const key = `${roundPt(lat)},${roundPt(lon)}`, hit = mem.get(key);
  if (hit && nowMs - hit.at < MAX_AGE) return hit.data;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(weatherUrl(lat, lon), { signal: ctl.signal });
    if (!res.ok) return null;
    const h = (await res.json()).hourly;
    if (!h || !Array.isArray(h.time) || !Array.isArray(h.temperature_2m) || !Array.isArray(h.weather_code)) return null;
    const data = { t: h.time.map(s => s * 1000), temp: h.temperature_2m, code: h.weather_code, pop: Array.isArray(h.precipitation_probability) ? h.precipitation_probability : [], day: Array.isArray(h.is_day) ? h.is_day.map(Boolean) : [] };
    mem.set(key, { at: nowMs, data });
    return data;
  } catch { return null; }
  finally { clearTimeout(timer); }
}

/** The hour of the forecast that holds `ms`: {temp, icon, word, pop, hourMs} or null when the forecast does not reach it. */
export function weatherAt(w, ms) {
  if (!w || !w.t || !w.t.length || !Number.isFinite(ms)) return null;
  const i = Math.floor((ms - w.t[0]) / HOUR);
  if (i < 0 || i >= w.t.length || !Number.isFinite(w.temp[i]) || w.code[i] == null) return null;
  const { icon, word } = wmo(w.code[i], w.day.length ? w.day[i] : true);
  return { temp: Math.round(w.temp[i]), icon, word, pop: Number.isFinite(w.pop[i]) ? w.pop[i] : null, hourMs: w.t[i] };
}

/** "Partly cloudy, 22°C, 30% chance of rain": said in words for a tooltip. */
export function weatherWords(x) {
  if (!x) return "";
  const w = x.word.charAt(0).toUpperCase() + x.word.slice(1);
  return `${w}, ${x.temp}°C` + (x.pop != null && x.pop >= 20 ? `, ${x.pop}% chance of rain` : "");
}
