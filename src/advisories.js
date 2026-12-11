/* The Australian Government's travel advice level for a country (Smartraveller), from the snapshot data/advisories.json that
 * scripts/build-advisories.py writes before each publish. It is the overall level for the country: a higher level can apply to some
 * area of it (the second number), so the app says "overall" and links to the page. Smartraveller content is Creative Commons
 * Attribution; nothing about a person or a meeting is sent anywhere (this only reads our own file). */

let doc = null, once = null;

export function loadAdvisories({ url = "./data/advisories.json?v=f0d4875600", fetchImpl = fetch } = {}) {
  if (!once) once = fetchImpl(url).then(r => (r.ok ? r.json() : null)).then(j => { doc = j && j.items ? j : null; return doc; }).catch(() => null);
  return once;
}

export const LEVEL_SHORT = ["", "Normal precautions", "High degree of caution", "Reconsider travel", "Do not travel"];

/** { level 1-4, words, top (the highest level that applies to some area), changed "YYYY-MM-DD", url } for a country code, or null (unknown, or
 *  a country Smartraveller does not cover, such as Australia itself). */
export function advisoryFor(cc, d = doc) {
  const row = d && d.items && d.items[String(cc || "").toUpperCase()];
  if (!row) return null;
  const [level, top, changed, path] = row;
  return { level, top: Math.max(top, level), words: d.levels[level], topWords: d.levels[Math.max(top, level)], changed, url: "https://www.smartraveller.gov.au/destinations/" + path };
}

/** Whole days between "YYYY-MM-DD" and a moment (0 = today); null if the date is missing. */
export function daysSince(ymd, nowMs = Date.now()) {
  const t = Date.parse(ymd + "T00:00:00Z");
  return Number.isNaN(t) ? null : Math.floor((nowMs - t) / 86400000);
}
