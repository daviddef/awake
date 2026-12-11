/* Links out to other sites' holiday calendars for a country (data/holiday-links.json, built and checked by scripts/build-holiday-links.py).
 * Nothing is fetched from those sites and nothing about the person or the meeting is sent: it is only a link the reader may open. */

let doc = null, once = null;

/** The link list, fetched once; the sheet reads it with holidayLinks() and shows nothing until it has arrived. */
export function loadLinks({ url = "./data/holiday-links.json?v=dcd789693a", fetchImpl = fetch } = {}) {
  if (!once) once = fetchImpl(url).then(r => (r.ok ? r.json() : null)).then(j => { doc = j && j.tad ? j : null; return doc; }).catch(() => null);
  return once;
}

/** [{label, url}] for a country and year: timeanddate.com when it has the country, and Holiday Timeline when it does (it has about 60 and only
 *  some years, so the year nearest the one asked for is used). [] for an unknown country or before the list has loaded. */
export function holidayLinks(cc, year, d = doc) {
  cc = String(cc || "").toUpperCase();
  if (!d || !/^[A-Z]{2}$/.test(cc)) return [];
  const out = [], y = Number.isFinite(year) ? year : new Date().getFullYear();
  if (d.tad && d.tad[cc]) out.push({ label: "timeanddate.com", url: `https://www.timeanddate.com/holidays/${d.tad[cc]}/${y}` });
  const h = d.ht && d.ht[cc];
  if (h && h.years && h.years.length) {
    const yy = h.years.reduce((best, v) => (Math.abs(v - y) < Math.abs(best - y) ? v : best), h.years[0]);
    out.push({ label: "Holiday Timeline", url: `https://holidaytimeline.com/holidays/${h.slug}-${yy}` });
  }
  return out;
}

export const _forget = () => { doc = null; once = null; };
