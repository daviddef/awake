/* Which region (state, province, canton...) a place is in, for the countries whose public holidays differ by region (data/regions, built by
 * scripts/build-regions.py from GeoNames cities of 15,000 people or more). A place here has coordinates but no region, so it takes the region
 * of its NEAREST city. Near a border that city can be across it, so the answer says when another region's city is almost as near. */

const docs = new Map();                                      // country code -> Promise<doc|null>
let indexP = null;

/** The country's region file, or null where holidays do not differ by region (or the file cannot be had). One fetch per country per session. */
export function loadRegions(cc, { base = "./data/regions/", fetchImpl = fetch } = {}) {
  cc = String(cc || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return Promise.resolve(null);
  if (!indexP) indexP = fetchImpl(`${base}index.json`).then(r => (r.ok ? r.json() : null)).then(j => new Set((j && j.countries) || [])).catch(() => new Set());
  if (!docs.has(cc)) docs.set(cc, indexP.then(set => (set.has(cc) ? fetchImpl(`${base}${cc}.json`).then(r => (r.ok ? r.json() : null)).then(j => (j && Array.isArray(j.pts) ? j : null)) : null)).catch(() => null));
  return docs.get(cc);
}

const KM_PER_DEG = 111.2;
const dist = (la, lo, lat, lon, k) => { let dx = lo - lon; if (dx > 180) dx -= 360; else if (dx < -180) dx += 360; return Math.hypot(la - lat, dx * k) * KM_PER_DEG; };

/** {code, name, km, border} for the region of the city nearest (lat, lon): `border` is the name of another region whose nearest city is within
 *  30 km of that distance, else "". null with no file, no coordinates, or no city within 600 km. */
export function regionOf(doc, lat, lon) {
  if (!doc || !Array.isArray(doc.pts) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const k = Math.cos(lat * Math.PI / 180);
  let best = null;
  for (const [la, lo, i] of doc.pts) { const d = dist(la, lo, lat, lon, k); if (!best || d < best.d) best = { d, i }; }
  if (!best || best.d > 600) return null;
  let alt = null;
  for (const [la, lo, i] of doc.pts) { if (i === best.i) continue; const d = dist(la, lo, lat, lon, k); if (!alt || d < alt.d) alt = { d, i }; }
  return { code: doc.codes[best.i], name: doc.names[best.i], km: Math.round(best.d), border: alt && alt.d - best.d < 30 ? doc.names[alt.i] : "" };
}

/** True for the catch-all region of a country where only some regions have holidays of their own ("BR-XX": everywhere but São Paulo). */
export const isElsewhere = r => !!r && /-XX$/.test(r.code);

export const _forget = () => { docs.clear(); indexP = null; };
