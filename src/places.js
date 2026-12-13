/* Place search. The Record Atlas API is the source (every name a place has been written under, with its IANA zone). Until that
 * endpoint is deployed, or if the network is down, a small bundled list answers instead, and the page says which one it used.
 * Neither guesses: a name that matches nothing returns nothing, and a name shared by several places returns them all. */

export const fold = s => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Expand the compact bundled file ({zones, rows}) and fold every name once, so each keystroke is a scan, not 40,000 folds. */
export function expandSeed(doc) {
  if (!doc || !Array.isArray(doc.rows)) return [];
  return doc.rows.map(([name, country, z, lat, lon, size, otherNames]) => ({
    name, country, lat, lon, size, otherNames: otherNames || [], timeZone: doc.zones[z],
    _n: fold(name), _o: (otherNames || []).map(fold),
  }));
}

/** The same rows as expandSeed but without folding any names (cheap: one object per row), for the first moments, when the page must stay
 *  responsive. Search still works on them (it folds a name when it has none folded), just more slowly, until foldSeedInChunks has caught up. */
export function expandSeedRaw(doc) {
  if (!doc || !Array.isArray(doc.rows)) return [];
  return doc.rows.map(([name, country, z, lat, lon, size, otherNames]) => ({ name, country, lat, lon, size, otherNames: otherNames || [], timeZone: doc.zones[z] }));
}

/** Fold the names of a raw list a slice at a time, handing the thread back between slices, so typing is never held up behind it.
 *  Resolves when every row is folded. `schedule` is how the next slice is queued. */
export function foldSeedInChunks(seed, { chunk = 2500, schedule = fn => setTimeout(fn, 0) } = {}) {
  return new Promise(resolve => {
    let i = 0;
    const slice = () => {
      const end = Math.min(seed.length, i + chunk);
      for (; i < end; i++) { const p = seed[i]; p._n = fold(p.name); p._o = (p.otherNames || []).map(fold); }
      if (i < seed.length) schedule(slice); else resolve(seed);
    };
    slice();
  });
}

/** Rank the bundled list: exact name, exact other name, prefix, then a word inside; larger places first within a tier. */
export function searchSeed(seed, q, limit = 8) {
  const f = fold(q);
  if (f.length < 2) return [];
  const hits = [];
  for (const p of seed) {
    const n = p._n ?? fold(p.name), others = p._o ?? (p.otherNames || []).map(fold);
    let tier = -1, writtenAs;
    if (n === f) tier = 0;
    else if (others.includes(f)) { tier = 1; writtenAs = p.otherNames[others.indexOf(f)]; }
    else if (n.startsWith(f)) tier = 2;
    else if (others.some(o => o.startsWith(f))) { tier = 2; writtenAs = p.otherNames[others.findIndex(o => o.startsWith(f))]; }
    else if (f.length >= 3 && n.split(" ").some(w => w.startsWith(f))) tier = 3;
    if (tier >= 0) hits.push({ tier, p, writtenAs });
  }
  hits.sort((a, b) => a.tier - b.tier || (b.p.size || 0) - (a.p.size || 0) || a.p.name.localeCompare(b.p.name));
  return hits.slice(0, limit).map(({ tier, p, writtenAs }) => ({
    ...Object.fromEntries(Object.entries(p).filter(([k]) => k[0] !== "_")), match: ["name", "other name", "prefix", "within its names"][tier], ...(writtenAs ? { writtenAs } : {}),
  }));
}

/* A country typed as a place ("India"). The Atlas answers with every place called India (a village in Moldova comes first), which is no use
 * for planning, so a country name is also offered as its largest city in the bundled list, ahead of the namesakes, and says so. The bundled list
 * ranks a few islands and regions by population, so those are passed over (the names are the ones found at the head of their country). */
const NOT_A_CITY = /\b(island|islands|isla|islas|insel)\b|^(sicily|kyushu|luzon|great britain|sj[æa]lland|hispaniola|mindanao|panay|cebu|honsh[uū])$/i;
const countryIndex = new WeakMap();
function countriesOf(seed) {
  if (countryIndex.has(seed)) return countryIndex.get(seed);
  const byName = new Map(), zones = new Map();
  let dn = null; try { dn = new Intl.DisplayNames(["en"], { type: "region" }); } catch { /* no region names in this browser */ }
  if (dn) {
    const codes = new Set(seed.map(p => p.country).filter(Boolean));
    for (const code of codes) { let n = ""; try { n = dn.of(code) || ""; } catch { /* not a region code */ } if (n && n !== code) byName.set(fold(n), code); }
  }
  for (const p of seed) { if (!p.country) continue; if (!zones.has(p.country)) zones.set(p.country, new Set()); zones.get(p.country).add(p.timeZone); }
  const idx = { byName, zones }; countryIndex.set(seed, idx); return idx;
}
/** The largest city of the country named by `q`, or null when `q` is not exactly a country's name. */
export function countryPlace(seed, q) {
  const f = fold(q); if (f.length < 4 || !seed || !seed.length) return null;
  const { byName, zones } = countriesOf(seed), code = byName.get(f); if (!code) return null;
  let best = null;
  for (const p of seed) if (p.country === code && !NOT_A_CITY.test(p.name) && (!best || (p.size || 0) > (best.size || 0))) best = p;
  if (!best) return null;
  const out = Object.fromEntries(Object.entries(best).filter(([k]) => k[0] !== "_"));
  return { ...out, match: "country", countryName: new Intl.DisplayNames(["en"], { type: "region" }).of(code), zonesInCountry: zones.get(code).size };
}

/** Put the country's own city first when the text names a country, and keep the namesakes after it. */
function withCountry(seed, q, places) {
  const c = countryPlace(seed, q); if (!c) return places;
  return [c, ...places.filter(p => !(p.name === c.name && p.country === c.country && p.timeZone === c.timeZone))];
}

/** Ask the Atlas first; fall back to the bundled list. Returns { source, places, ambiguous, note }. */
export async function findPlaces(q, { apiBase, seed, fetchImpl = fetch, timeoutMs = 3500, limit = 8 } = {}) {
  if (fold(q).length >= 3 && apiBase) {
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
      const res = await fetchImpl(`${apiBase}/v1/place?q=${encodeURIComponent(q)}&limit=${limit}`, { signal: ctl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const body = await res.json();
        if (Array.isArray(body.places)) {
          // A place with no zone (open sea) cannot be planned around, so it is not offered.
          const places = withCountry(seed, q, body.places.filter(p => p.timeZone));
          return { source: "atlas", places, ambiguous: !!body.ambiguous, note: body.note || "" };
        }
      }
    } catch { /* offline, blocked or not deployed yet: use the bundled list */ }
  }
  const places = withCountry(seed, q, searchSeed(seed || [], q, limit));
  const exact = places.filter(p => p.match === "name" || p.match === "other name");
  return { source: "sample", places, ambiguous: exact.length > 1, note: "" };
}

/** Default first row: where this browser is, from its own clock. No location permission is asked. */
export function hereFromBrowser(tz) {
  const city = String(tz || "").split("/").pop().replace(/_/g, " ");
  return { name: city || "You", country: "", timeZone: tz, lat: null, lon: null, you: true };
}

/** Where the largest bundled place in a zone is, [lat, lon], so a place with no position of its own (your own clock) can still be put in a region.
 *  Only a guess at where in the zone you are; "Use my location" gives a real city. null when the zone is not in the list. */
export function anchorForZone(seed, tz) {
  const hit = seed.find(p => p.timeZone === tz && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  return hit ? [hit.lat, hit.lon] : null;
}

/** The country of a zone only when every bundled place in that zone is in the same country (Asia/Tokyo is Japan; Africa/Maputo is several).
 *  It lets a place with no country of its own, such as the clock in your own browser, still get its public holidays and school terms
 *  without guessing across a border. "" when the zone is not in the list or is shared. */
export function sureCountryForZone(seed, tz) {
  const cs = new Set(seed.filter(p => p.timeZone === tz).map(p => p.country));
  return cs.size === 1 ? [...cs][0] : "";
}

/** The country a zone most belongs to, from the largest bundled place in it ("Australia/Brisbane" -> AU). Used only to pick how
 *  a time is worded (AEST, 9 am), never shown as a fact about the person. "" when the zone is not in the list. */
export function countryForZone(seed, tz) {
  const hit = seed.find(p => p.timeZone === tz);
  return hit ? hit.country : "";
}
