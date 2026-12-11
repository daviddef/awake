/* The next days at a glance, for one place or for all of them: each calendar day is a working day, a weekend day, or a public holiday. Pure, so it
 * can be tested; main.js supplies what is known about each place (its weekend, its holidays). A day is described by its date alone (the date
 * in the first place's zone where the strip starts), and each place says what that date is for it. */

/** The calendar day `n` days after y-mo-d (Gregorian, no time zones involved). */
export function addDays(y, mo, d, n) {
  const t = new Date(Date.UTC(y, mo - 1, d + n));
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const pad = n => String(n).padStart(2, "0");
export const dateKey = (y, mo, d) => `${y}-${pad(mo)}-${pad(d)}`;

/** Kinds, strongest first: "holiday" (a public holiday the whole place keeps, or most regions), "some" (a holiday only some regions keep, and the
 *  place's region is not known), "weekend", "work". A holiday on a weekend day is a holiday. */
export const KINDS = ["holiday", "some", "weekend", "work"];

/** `days` cells from `from` ({y, mo, d}): { key, y, mo, d, dow (0 Sunday to 6), kind, name, where }. `weekend(y, mo, d)` is true on the place's weekend;
 *  `holiday(y, mo, d)` is null or { name, level: "n"|"m"|"r", where? } (holidays.js holidayOn). */
export function dayStrip({ from, days = 30, weekend = () => false, holiday = () => null }) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const { y, mo, d } = addDays(from.y, from.mo, from.d, i);
    const h = holiday(y, mo, d);
    let kind = "work", name = "", where = "";
    if (h) { kind = h.level === "r" ? "some" : "holiday"; name = h.name; where = h.where || ""; }
    else if (weekend(y, mo, d)) kind = "weekend";
    out.push({ key: dateKey(y, mo, d), y, mo, d, dow: new Date(Date.UTC(y, mo - 1, d)).getUTCDay(), kind, name, where });
  }
  return out;
}

/** The strips of several places as one: for each day, the strongest kind anywhere, how many places are off that day (anything but "work"), and how many
 *  there are. Everyone's row is "work" only on a day every place works. */
export function everyoneStrip(strips) {
  if (!strips.length) return [];
  return strips[0].map((c0, i) => {
    let kind = "work", off = 0;
    for (const s of strips) {
      const k = s[i].kind; if (k !== "work") off++;
      if (KINDS.indexOf(k) < KINDS.indexOf(kind)) kind = k;
    }
    return { key: c0.key, y: c0.y, mo: c0.mo, d: c0.d, dow: c0.dow, kind, off, total: strips.length };
  });
}

/** The public holidays in the strips, by date: [{ key, y, mo, d, dow, items: [{ name, places: [name, ...] }] }], in date order. Places that keep the same holiday under
 *  the same name come together ("Christmas Day: Brisbane, Montréal"). `names[i]` is the name of `strips[i]`'s place. */
export function holidayList(strips, names) {
  const out = [];
  if (!strips.length) return out;
  strips[0].forEach((c0, i) => {
    const by = new Map();
    strips.forEach((s, j) => { const c = s[i]; if (c.kind === "holiday" || c.kind === "some") { const k = c.name + (c.kind === "some" ? " (some regions)" : ""); if (!by.has(k)) by.set(k, []); by.get(k).push(names[j]); } });
    if (by.size) out.push({ key: c0.key, y: c0.y, mo: c0.mo, d: c0.d, dow: c0.dow, items: [...by].map(([name, places]) => ({ name, places })) });
  });
  return out;
}

const DOW3 = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** "Sat–Sun", "Fri–Sat", "Fri", from a weekend's ISO weekdays (1 Monday to 7 Sunday), written as a run when it is one. */
export function weekendWords(days) {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (!d.length) return "";
  if (d.length === 1) return DOW3[d[0]];
  const run = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (run) return `${DOW3[d[0]]}–${DOW3[d[d.length - 1]]}`;
  if (d[0] === 1 && d[d.length - 1] === 7 && d.length === 2) return `${DOW3[7]}–${DOW3[1]}`;   // Sunday and Monday
  return d.map(x => DOW3[x]).join(", ");
}

/** The strip cut into runs, a new run at each week start and each first of a month: [{ i (first cell), n (cells), d, mo, y, month (starts a month), first }].
 *  `weekStart` is a JS weekday (0 Sunday to 6) from `dow`. The board draws a gap between runs and labels each with its date. */
export function weekGroups(cells, weekStart = 1) {
  const out = [];
  cells.forEach((c, i) => {
    const month = c.d === 1;
    if (i === 0 || c.dow === weekStart || month) out.push({ i, n: 1, d: c.d, mo: c.mo, y: c.y, month, first: i === 0 });
    else out[out.length - 1].n++;
  });
  return out;
}
