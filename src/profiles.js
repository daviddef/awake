/* Work mode and family mode, and the routines a family call can land on.
 *
 * Work asks "is everyone in a working day?". Family asks "is everyone awake and not in the middle of something?": the day is longer
 * (8:00 to 17:30 is good, evenings are fine), and three routines are named when a call touches them: the school run, dinner and the
 * kids' bedtime. The routine times are TYPICAL defaults, set at the top of the panel, and they travel in the link so the people you
 * send it to see your family's times, not ours. Nothing here is a fact about a country. */
import { WORK_BANDS, minuteOfDay } from "./zones.js?v=225f566732";

export const FAMILY_BANDS = [[480, 1050, 0], [420, 480, 1], [1050, 1230, 1], [360, 420, 2], [1230, 1350, 2]];

export const MODES = {
  work: { id: "work", label: "Work", bands: WORK_BANDS, note: "Working day: 9:00 to 18:00 is good; early mornings and evenings are marked." },
  family: { id: "family", label: "Family", bands: FAMILY_BANDS, note: "Family call: 8:00 to 17:30 is good; the school run, dinner and bedtime are called out." },
};
export const MODE_IDS = Object.keys(MODES);

/** Minutes of the day, "HH:MM" <-> number. */
export const toMin = hhmm => { const m = /^(\d{1,2}):?(\d{2})$/.exec(String(hhmm)); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export const fromMin = n => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");

export const DEFAULT_ROUTINES = { school: [450, 540], dinner: [1080, 1170], bed: 1170 };   // 07:30-09:00, 18:00-19:30, bedtime 19:30
/** A routine's window on the clock. Bedtime is a 45 minute wind-down before it and 15 after. */
export function routineWindows(r = DEFAULT_ROUTINES) {
  return [
    { id: "school", label: "School run", icon: "school", from: r.school[0], to: r.school[1] },
    { id: "dinner", label: "Dinner", icon: "dinner", from: r.dinner[0], to: r.dinner[1] },
    { id: "bed", label: "Kids' bedtime", icon: "bed", from: r.bed - 45, to: r.bed + 15 },
  ];
}

/** "Kind" mode keeps clear of the hours a family is busy: the school drop-off, the school pick-up, dinner and the kids' bedtime wind-down; and of
 *  weekends and public holidays (below). The drop-off, dinner and bedtime follow the routines set at the top of the panel; the pick-up is a
 *  typical 15:00 to 16:00 (it is not one of the three routines a link carries). */
export const PICKUP = [900, 960];
export function kindWindows(r = DEFAULT_ROUTINES) {
  return [
    { id: "dropoff", from: r.school[0], to: r.school[1] },
    { id: "pickup", from: PICKUP[0], to: PICKUP[1] },
    { id: "dinner", from: r.dinner[0], to: r.dinner[1] },
    { id: "bed", from: r.bed - 45, to: r.bed + 15 },
  ];
}
/** The ids of the Kind windows that a stretch of `durMin` minutes starting at `startMs` lands on, for someone in `tz`. */
export function kindHits(tz, startMs, durMin, routines = DEFAULT_ROUTINES) {
  const s = minuteOfDay(tz, startMs), e = s + durMin;
  return kindWindows(routines).filter(w => overlaps(s, e, w.from, w.to)).map(w => w.id);
}
export const kindClash = (tz, startMs, durMin, routines) => kindHits(tz, startMs, durMin, routines).length > 0;
export const KIND_WORDS = { dropoff: "the school drop-off", pickup: "the school pick-up", dinner: "dinner", bed: "bedtime" };

/** A country's weekend, as ISO weekdays (1 Monday to 7 Sunday). It is not Saturday and Sunday everywhere: Friday and Saturday in Israel, Egypt,
 *  Saudi Arabia and much of the Middle East, Thursday and Friday in Afghanistan, Friday alone in Iran, Sunday alone in India. The browser knows this
 *  from the Unicode CLDR calendar data (Intl.Locale weekInfo); where it does not, Saturday and Sunday. */
const WEEKENDS = new Map();
export function weekendDays(code) {
  const k = String(code || "").toUpperCase();
  if (WEEKENDS.has(k)) return WEEKENDS.get(k);
  let days = [6, 7];
  try {
    if (/^[A-Z]{2}$/.test(k)) { const l = new Intl.Locale("en", { region: k }), w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo; if (w && Array.isArray(w.weekend) && w.weekend.length) days = [...w.weekend]; }
  } catch { /* an old browser: Saturday and Sunday */ }
  WEEKENDS.set(k, days); return days;
}
export const isoWeekday = (y, mo, d) => new Date(Date.UTC(y, mo - 1, d)).getUTCDay() || 7;
export const onWeekend = (code, y, mo, d) => weekendDays(code).includes(isoWeekday(y, mo, d));

/** Valid routines from untrusted values, else the defaults. */
export function cleanRoutines(r) {
  const ok = (a, b) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b <= 1439 && b > a && b - a <= 240;
  const out = { school: DEFAULT_ROUTINES.school, dinner: DEFAULT_ROUTINES.dinner, bed: DEFAULT_ROUTINES.bed };
  if (r && Array.isArray(r.school) && ok(r.school[0], r.school[1])) out.school = r.school;
  if (r && Array.isArray(r.dinner) && ok(r.dinner[0], r.dinner[1])) out.dinner = r.dinner;
  if (r && Number.isInteger(r.bed) && r.bed >= 60 && r.bed <= 1439) out.bed = r.bed;
  return out;
}

/** Do local-minute spans [a,b) and [c,d) overlap, treating the day as a circle (a call at 23:30 can run into 00:15)? */
export function overlaps(a, b, c, d) {
  for (const k of [-1440, 0, 1440]) if (a < d + k && c + k < b) return true;
  return false;
}

/** The routines a call touches for someone in `tz`: [{id, label, icon, from, to}] */
export function routinesHit(tz, startMs, durMin, routines = DEFAULT_ROUTINES) {
  const s = minuteOfDay(tz, startMs), e = s + durMin;
  return routineWindows(routines).filter(w => overlaps(s, e, w.from, w.to));
}

/** How many routine clashes the call has across everyone: what family mode breaks ties on. */
export const clashCount = (zones, startMs, durMin, routines) => zones.reduce((n, tz) => n + routinesHit(tz, startMs, durMin, routines).length, 0);

/** What to say about a clash, in words a person would use. */
export function promptText(w, placeName) {
  return {
    school: `${placeName}: the school run`,
    dinner: `${placeName}: dinnertime`,
    bed: `${placeName}: kids' bedtime`,
  }[w.id];
}

/** Moments of a day that families often plan around, shown as small marks on each place's own clock. Typical times only (the same
 *  windows the meeting note uses): a guide to the hour, never a statement about any person, school or country. [from, to) in minutes. */
export const DAY_MARKS = [
  { id: "drop", label: "School drop-off", icon: "dropoff", from: 450, to: 540 },
  { id: "pick", label: "School pick-up", icon: "pickup", from: 870, to: 990 },
  { id: "dinner", label: "Dinner", icon: "dinner", from: 1080, to: 1170 },
  { id: "bed", label: "Kids' bedtime", icon: "bed", from: 1170, to: 1260 },
];
/** The marks a half-hour slot starting at `min` belongs to: [{mark, first}]. */
export const marksAt = min => DAY_MARKS.filter(m => min >= m.from && min < m.to).map(m => ({ mark: m, first: min === m.from }));

/** Sky cues, marked on the clock hour they belong to (a rough guide: sunrise near 6, midday, midnight). Never on an hour that already carries a day mark. */
export const SKY_MARKS = [
  { min: 0, icon: "moon", label: "Midnight" },
  { min: 360, icon: "sunrise", label: "Around sunrise" },
  { min: 720, icon: "sun", label: "Midday" },
];
export const skyAt = min => SKY_MARKS.find(m => m.min === min) || null;
