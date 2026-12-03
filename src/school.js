/* School holidays, from the per-country files built by scripts/build-school.py (OpenHolidays API, ODbL), fetched when a country is in use.
 *
 * About 30 countries have a list (most of Europe, Mexico, South Africa); a country without a file is "not listed", never "no break".
 * A place here has a country but no region, so a break carries how widely it applies: "n" the whole country, "m" most regions, "r" some.
 * Years covered: 2026 to 2028. Public holidays are in holidays.js. */
import { partsAt } from "./zones.js?v=57d7bd379f";

const docs = new Map();                              // country code -> Promise<doc|null>, one fetch per country per session
const keyOf = (y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function loadSchool(cc, { base = "./data/school/", fetchImpl = fetch } = {}) {
  cc = String(cc || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return Promise.resolve(null);
  if (!docs.has(cc)) docs.set(cc, fetchImpl(`${base}${cc}.json`).then(r => (r.ok ? r.json() : null)).then(j => (j && Array.isArray(j.spans) ? j : null)).catch(() => null));
  return docs.get(cc);
}

/** {name, level, from, to} when that calendar day falls in a school break, else null. */
export function schoolOn(doc, y, mo, d) {
  if (!doc || !doc.spans) return null;
  const k = keyOf(y, mo, d), s = doc.spans.find(x => k >= x[0] && k <= x[1]);
  return s ? { from: s[0], to: s[1], level: s[2], name: s[3] } : null;
}
export function schoolAt(doc, tz, ms) { const p = partsAt(tz, ms); return schoolOn(doc, p.y, p.mo, p.d); }

export const SCHOOL_WORDS = { n: "School holidays", m: "School holidays in most regions", r: "School holidays in some regions" };
export const _forget = () => docs.clear();
