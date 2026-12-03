/* Saying a time the way people there say it: "9:00 am EST", "15:00 CET", "Mountain Standard Time", and what that is against UTC
 * and against your own clock. Everything comes from the platform's tz database (Intl); nothing is hand-typed except the few
 * abbreviations the platform has no name for, and a note about the ones that mean different things in different countries. */
import { offsetMin, partsAt } from "./zones.js?v=0c7c5fc5b0";

const loc = (cc, ok = Intl.DateTimeFormat.supportedLocalesOf) => {
  const l = "en-" + String(cc || "").toUpperCase();
  try { return cc && ok.call(Intl.DateTimeFormat, [l]).length ? l : null; } catch { return null; }
};
const part = (locale, tz, ms, style) => {
  try { return new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: style }).formatToParts(ms).find(p => p.type === "timeZoneName").value; }
  catch { return ""; }
};
const isOffsetName = s => /^(GMT|UTC)[+\-−]/.test(s);

// Zones the platform only knows as "GMT+9" although everyone there says the abbreviation.
const COMMON_ABBR = { "Asia/Tokyo": "JST", "Asia/Seoul": "KST", "Asia/Hong_Kong": "HKT", "Asia/Singapore": "SGT", "Europe/Moscow": "MSK", "America/Sao_Paulo": "BRT", "Asia/Manila": "PHT", "Asia/Jakarta": "WIB" };

// Abbreviations that name more than one zone. The UTC offset is what settles it, so the page always prints both.
export const AMBIGUOUS = {
  CST: "US Central, China or Cuba", IST: "India, Ireland or Israel", BST: "British Summer or Bangladesh", AST: "Atlantic (Canada) or Arabia",
  EST: "US/Canada Eastern or a name sometimes used in Australia", PST: "US Pacific or Philippine", MST: "US Mountain (or Myanmar)", CDT: "US Central Daylight or Cuba",
};

export function utcLabel(min) {
  if (!min) return "UTC";
  const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
  return "UTC" + (min < 0 ? "-" : "+") + h + (m ? ":" + String(m).padStart(2, "0") : "");
}

/** Is daylight / summer time in force at `ms`? True when the clock is on the larger of that year's two offsets. */
export function isDaylight(tz, ms) {
  const y = partsAt(tz, ms).y, a = offsetMin(tz, Date.UTC(y, 0, 1)), b = offsetMin(tz, Date.UTC(y, 6, 1));
  return a !== b && offsetMin(tz, ms) === Math.max(a, b);
}

/** { abbr, long, offsetMin, utc, dst } for a zone at an instant. `cc` picks the regional spelling (AEST in AU, MST in US). */
export function zoneNames(tz, cc, ms) {
  const off = offsetMin(tz, ms);
  let abbr = "";
  for (const l of [loc(cc), "en-US", "en-GB"]) {
    if (!l) continue;
    const s = part(l, tz, ms, "short");
    if (s && !isOffsetName(s)) { abbr = s; break; }
  }
  if (!abbr) abbr = COMMON_ABBR[tz] || utcLabel(off);
  return { abbr, long: part("en-US", tz, ms, "long") || tz, offsetMin: off, utc: utcLabel(off), dst: isDaylight(tz, ms) };
}

// Where people say "9 am" rather than "09:00". A short list on purpose: the platform answers "12-hour" for almost any en-XX tag,
// so it cannot be asked.
const TWELVE_HOUR = new Set(["US", "CA", "AU", "NZ", "IN", "PK", "BD", "PH"]);
const uses12h = cc => TWELVE_HOUR.has(String(cc || "").toUpperCase());

/** "9:00 am" or "15:00", in the way that country writes the clock. */
export function timeText(tz, cc, ms) {
  const p = partsAt(tz, ms), mm = String(p.mi).padStart(2, "0");
  if (!uses12h(cc)) return String(p.h).padStart(2, "0") + ":" + mm;
  return `${p.h % 12 || 12}:${mm} ${p.h < 12 ? "am" : "pm"}`;
}
/** A range, sharing the am/pm where it can: "9:00–10:00 am", "11:30 am – 12:30 pm", "15:00–16:00". */
export function rangeText(tz, cc, a, b) {
  const x = timeText(tz, cc, a), y = timeText(tz, cc, b);
  const mx = / (am|pm)$/.exec(x), my = / (am|pm)$/.exec(y);
  return mx && my && mx[1] === my[1] ? x.replace(mx[0], "") + "–" + y : x + (mx ? " – " : "–") + y;
}
export const dayText = (tz, ms, long = false) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: long ? "long" : "short", day: "numeric", month: long ? "long" : "short" }).format(ms);

/** How `tz` sits against the reference clock: ahead or behind by how much, and the sum to do. */
export function relation(tz, anchorTz, anchorName, ms) {
  const d = offsetMin(tz, ms) - offsetMin(anchorTz, ms);
  if (tz === anchorTz || d === 0) return { diffMin: 0, text: tz === anchorTz ? `${anchorName} is the reference clock` : `same time as ${anchorName}`, sum: "" };
  const h = Math.abs(d) / 60, hs = Number.isInteger(h) ? String(h) : h.toFixed(2).replace(/0$/, "");
  return d > 0
    ? { diffMin: d, text: `${hs} h ahead of ${anchorName}`, sum: `add ${hs} h to ${anchorName}'s time` }
    : { diffMin: d, text: `${hs} h behind ${anchorName}`, sum: `take ${hs} h from ${anchorName}'s time` };
}

/** One person's line, ready to say or paste: "Mon 7 Dec, 9:00–10:00 am EST (UTC-5)". */
export function lineFor(p, startMs, endMs, withDay = true) {
  const c = p.country || p.wording, n = zoneNames(p.timeZone, c, startMs);
  return `${withDay ? dayText(p.timeZone, startMs) + ", " : ""}${rangeText(p.timeZone, c, startMs, endMs)} ${n.abbr} (${n.utc})`;
}

/** What a stretch of the local clock usually means for someone: said about the hour, never about a person. null for ordinary working hours. */
export function hourNote(startMin, durMin) {
  const e = startMin + durMin, ov = (a, b) => [0, 1440, -1440].some(k => startMin < b + k && e > a + k);
  if (ov(0, 360)) return "it is the middle of the night";
  if (ov(1320, 1440)) return "it is late in the evening";
  if (ov(360, 480)) return "it is early in the morning, before the working day";
  if (ov(1080, 1320)) return "it is the evening, dinner and family time";
  return null;
}
const SCHOOL_PICKUP = [870, 990], SCHOOL_RUN = [450, 540], LUNCH = [720, 810];

/** A message you can drop into an invite or a chat: the time, each place's own clock, then a few kind notes about hours that are not
 *  ordinary working hours (early, late, evening, school pick-up, lunch, a weekend or a public holiday), and a thank-you. It reads the
 *  clock and the calendar only: it says nothing about any person, so the notes are about the hour ("around school pick-up time"), not
 *  a claim about who has children or what anyone is doing. `holiday(i)` says whether place i has a whole-country public holiday that day. */
export function narrativeFor(places, startMs, endMs, durMin, { holiday = () => null, school = () => null } = {}) {
  if (!places.length) return "";
  const first = places[0], anchorDay = dayText(first.timeZone, startMs);
  const len = durMin % 60 === 0 ? `${durMin / 60} hour${durMin === 60 ? "" : "s"}` : `${durMin} minutes`;
  const c0 = first.country || first.wording, n0 = zoneNames(first.timeZone, c0, startMs);
  const long = new Intl.DateTimeFormat("en-GB", { timeZone: first.timeZone, weekday: "long", day: "numeric", month: "long" }).format(startMs);
  const out = [`Hi all, here is our meeting: ${long}, ${rangeText(first.timeZone, c0, startMs, endMs)} ${n0.abbr} (${first.name} time), ${len}.`, "", "In your own time:"];
  for (const p of places) out.push(`• ${p.name}: ${lineFor(p, startMs, endMs, dayText(p.timeZone, startMs) !== anchorDay)}`);

  const notes = [];
  places.forEach((p, i) => {
    const pr = partsAt(p.timeZone, startMs), s = pr.h * 60 + pr.mi, c = p.country || p.wording;
    const range = rangeText(p.timeZone, c, startMs, endMs), h = holiday(i), weekend = pr.dow === "Sat" || pr.dow === "Sun";
    const ov = ([a, b]) => s < b && s + durMin > a, off = weekend || !!h;
    const bits = [];
    const hn = hourNote(s, durMin);
    if (hn) bits.push(hn);
    else if (!off && ov(SCHOOL_PICKUP)) bits.push("it is around school pick-up time, so please step away if you need to and we will catch you up");
    else if (!off && ov(SCHOOL_RUN)) bits.push("it is around the morning school run, so a late arrival is fine");
    else if (ov(LUNCH)) bits.push("it is lunchtime, so bring it along if you like");
    if (h) bits.push(`it is a public holiday (${h.name}), so thank you for making time`);
    else if (weekend) bits.push("it is a weekend day, so thank you for making time");
    const sc = school(i);
    if (sc) bits.push(sc.level === "r" ? `it is school holiday time in some regions (${sc.name}), so some of us may be away or have little ones at home` : `it is school holiday time (${sc.name}), so some of us may be away or have little ones at home`);
    if (bits.length) notes.push(`• ${p.name} (${range}): ${bits.join("; ")}.`.replace(": it", ": it"));
  });
  const zones = new Set(places.map(p => offsetMin(p.timeZone, startMs))).size;
  out.push("");
  if (notes.length) out.push("A few things to keep in mind:", ...notes, "");
  else out.push("This falls within ordinary working hours for everyone.", "");
  out.push("Please be considerate of each other's day: if the time does not suit you, or you need to join late or leave early, just say so and nobody will mind. I will share notes afterwards for anyone who cannot stay." + (zones > 1 ? ` Thank you all for making this work across ${zones} time zones.` : ""));
  return out.join("\n");
}

/** The message you can paste into chat or an invite. */
export function messageFor(places, startMs, endMs, durMin, link) {
  const anchorDay = places.length ? dayText(places[0].timeZone, startMs) : "";
  const len = durMin % 60 === 0 ? `${durMin / 60} hour${durMin === 60 ? "" : "s"}` : `${durMin} min`;
  const out = [`Meeting, ${len}. Times as each place says them:`];
  for (const p of places) {
    const day = dayText(p.timeZone, startMs);
    out.push(`• ${p.name}: ${lineFor(p, startMs, endMs, day !== anchorDay)}`);
  }
  if (link) out.push("", link);
  return out.join("\n");
}
