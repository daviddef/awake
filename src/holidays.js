/* Public holidays, from the per-country files built by scripts/build-holidays.py (Nager.Date, MIT), fetched when a country is in use.
 *
 * Holidays differ by state in some countries (Australia, Canada, Germany, Spain, Switzerland, the UK, the US...). A holiday carries how widely it
 * applies: "n" the whole country, "m" most regions, "r" some regions, and for those two which regions keep it. A place whose region is known
 * (regions.js: the region of its nearest city) gets exactly its own as a whole-country day; one whose region is not known keeps the level, and
 * only "n" counts as a day off in the planning, the others are shown and worded as regional. Years
 * covered are 2026 to 2028; a date outside them says "not listed", never "no holiday". School terms and breaks are not held. */
import { partsAt } from "./zones.js?v=329ecda34b";

const docs = new Map();                              // country code -> Promise<doc|null>, one fetch per country per session

export const keyOf = (y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function loadHolidays(cc, { base = "./data/holidays/", fetchImpl = fetch } = {}) {
  cc = String(cc || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return Promise.resolve(null);
  if (!docs.has(cc)) docs.set(cc, fetchImpl(`${base}${cc}.json`).then(r => (r.ok ? r.json() : null)).then(j => (j && j.days ? j : null)).catch(() => null));
  return docs.get(cc);
}

/** What a day's entry means for a place: [name, level] for the whole country; for a regional holiday the entry also says which regions keep it
 *  ([name, level, {"AU-QLD": "Labour Day"}]), so a place whose region is known gets exactly its own, and a holiday of other regions only is null.
 *  Without a region the level says how widely it applies. */
function viewOf(h, region) {
  const regs = h[2];
  if (region && region.code && regs) { const nm = regs[region.code]; return nm ? { name: nm, level: "n", where: region.name } : null; }
  return { name: h[0], level: h[1] };
}

/** {name, level, where?} for that calendar day in that doc, or null. `region` ({code, name}, from regions.js) narrows a regional holiday to that region. */
export function holidayOn(doc, y, mo, d, region) {
  const h = doc && doc.days && doc.days[keyOf(y, mo, d)];
  return h ? viewOf(h, region) : null;
}

/** The holiday on the local day of instant `ms` in zone `tz`. */
export function holidayAt(doc, tz, ms, region) { const p = partsAt(tz, ms); return holidayOn(doc, p.y, p.mo, p.d, region); }

/** The next `n` holidays on or after the local day of `ms`: [{date, name, level}]. Without a region, holidays of only some regions are left out. */
export function nextHolidays(doc, tz, ms, n = 3, region) {
  if (!doc || !doc.days) return [];
  const p = partsAt(tz, ms), from = keyOf(p.y, p.mo, p.d), out = [], known = !!(region && region.code);
  for (const [date, v] of Object.entries(doc.days)) {
    if (date < from) continue;
    const h = viewOf(v, region);
    if (!h || (!known && h.level === "r")) continue;
    out.push({ date, name: h.name, level: h.level });
    if (out.length >= n) break;
  }
  return out;
}

export const LEVEL_WORDS = { n: "Public holiday", m: "Public holiday in most regions", r: "Holiday in some regions" };

export const _forget = () => docs.clear();
