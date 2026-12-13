/* Typing a plan instead of a place: "meet with someone in Montreal at 8pm", "best time for people to meet from Montreal, Brisbane,
 * Singapore", "call Pazin and Harare tomorrow at 9:30 for 30 min".
 *
 * Pure and deliberately plain: it reads only what the words say. It finds
 *   places   the names left once filler words, the time, the day and the length are taken out (looked up afterwards, one by one);
 *   a time   8pm, 8:30 pm, 20:00, noon, midnight, and the place it belongs to: "Montreal at 8pm" or "at 8pm in Montreal" is
 *            Montreal's 8 pm; a time with no place beside it is the first place's (`timeFor: null`);
 *   a day    today, tomorrow, a weekday, "next friday";
 *   a length "for 30 min", "for 2 hours": the nearest of the app's lengths (30, 60, 90, 120).
 * It returns null for anything that is not a plan, so an ordinary place name ("Washington, DC", "Port of Spain") stays a plain
 * place search. The page shows what it understood before acting, and keeps an Undo. */

const TRIGGER = /\b(meet|meeting|meetings|call|calls|chat|talk|best time|good time|when|schedule|between|with|from|vs|versus|now|time|clock|currently|current)\b/;
// Filler is trimmed only from the edges of a name, so "Port of Spain" and "Isle of Man" keep their "of".
const FILLER = new Set(("what whats what's is are the a an best good time times for people person everyone everybody someone somebody anyone us me we i my them to " +
  "meet meeting meetings call calls chat talk schedule plan set up when can could should would how about lets let's let please who live lives living based located " +
  "there then all of our working hours overlap find show check tell be at on now currently current right clock it").split(" "));
const DELIM = /\s*(?:,|;|&|\+|\band\b|\bwith\b|\bfrom\b|\bto\b|\bin\b|\bbetween\b|\bvs\.?\b|\bversus\b|\bnear\b|\bat\b|\bon\b|\bfor\b)\s*/;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const LENGTHS = [30, 60, 90, 120];
const MT = "\u0001T", MD = "\u0001D", MZ = "\u0001Z";                         // markers left where the time and the day were

/* A time zone named in the words: "11am mountain time", "9am gmt", "3pm utc+8", "10am est". Ambiguous names (CST, IST, BST) are left out on
 * purpose: they would be a guess. A named region is a real zone (so summer time is right on the date); an abbreviation is a fixed offset. */
const ABBR = { gmt: 0, utc: 0, wet: 0, west: 60, cet: 60, cest: 120, eet: 120, eest: 180, msk: 180, est: -300, edt: -240, mst: -420, mdt: -360, pst: -480, pdt: -420, akst: -540, hst: -600,
  jst: 540, kst: 540, hkt: 480, sgt: 480, awst: 480, acst: 570, aest: 600, aedt: 660, nzst: 720, nzdt: 780, sast: 120 };
const NAMED = { "central european": "Europe/Berlin", eastern: "America/New_York", central: "America/Chicago", mountain: "America/Denver", pacific: "America/Los_Angeles",
  atlantic: "America/Halifax", british: "Europe/London", greenwich: "UTC" };
const sgn = (m, h, mm) => (m === "-" || m === "\u2212" ? -1 : 1) * (+h * 60 + (mm ? +mm : 0));
function takeZone(s) {
  let m = s.match(/\b(utc|gmt)\s*([+\-\u2212])\s*(\d{1,2})(?::?(\d{2}))?\b/);
  if (m) { const off = sgn(m[2], m[3], m[4]); if (Math.abs(off) <= 14 * 60) return { s: s.slice(0, m.index) + " " + MZ + " " + s.slice(m.index + m[0].length), zone: { label: `${m[1].toUpperCase()}${off < 0 ? "-" : "+"}${Math.floor(Math.abs(off) / 60)}${Math.abs(off) % 60 ? ":" + String(Math.abs(off) % 60).padStart(2, "0") : ""}`, offsetMin: off } }; }
  m = s.match(/\b(central european|eastern|central|mountain|pacific|atlantic|british|greenwich)\s+(?:mean\s+|standard\s+|daylight\s+|summer\s+)?time\b/);
  if (m) return { s: s.slice(0, m.index) + " " + MZ + " " + s.slice(m.index + m[0].length), zone: { label: `${nice1(m[1])} time`, tz: NAMED[m[1]] } };
  m = s.match(new RegExp("\\b(" + Object.keys(ABBR).join("|") + ")\\b"));
  if (m) return { s: s.slice(0, m.index) + " " + MZ + " " + s.slice(m.index + m[0].length), zone: { label: m[1].toUpperCase(), offsetMin: ABBR[m[1]] } };
  return { s, zone: null };
}
const nice1 = w => w.replace(/\b\p{L}/gu, c => c.toUpperCase());

const nearest = m => LENGTHS.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));

function takeLength(s) {
  const m = s.match(/\bfor\s+(half an?|an?|\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)\b/) || s.match(/\b(half an?)\s*(hours?|hrs?)\b/);
  if (!m) return { s, durMin: null };
  const n = /^half/.test(m[1]) ? 0.5 : /^an?$/.test(m[1]) ? 1 : parseFloat(m[1]);
  return { s: s.slice(0, m.index) + " " + s.slice(m.index + m[0].length), durMin: nearest(/^h/.test(m[2]) ? n * 60 : n) };
}

function takeTime(s) {
  let m = s.match(/(?:\b(?:at|around)\s+|@\s*)?\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/), h, mi;
  if (m) {
    h = +m[1]; mi = m[2] ? +m[2] : 0;
    if (h < 1 || h > 12 || mi > 59) return { s, time: null };
    h = (h % 12) + (m[3][0] === "p" ? 12 : 0);
  } else if ((m = s.match(/(?:\bat\s+)?\b([01]?\d|2[0-3]):([0-5]\d)\b/))) { h = +m[1]; mi = +m[2]; }
  else if ((m = s.match(/(?:\bat\s+)?\b(noon|midday|midnight)\b/))) { h = m[1] === "midnight" ? 0 : 12; mi = 0; }
  else return { s, time: null };
  return { s: s.slice(0, m.index) + " " + MT + " " + s.slice(m.index + m[0].length), time: { h, m: mi } };
}

function takeDay(s) {
  const m = s.match(/\b(?:(?:on|next|this)\s+)?(today|tonight|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (!m) return { s, day: null };
  const w = m[1];
  const day = w === "today" || w === "tonight" ? { kind: "today" } : w === "tomorrow" ? { kind: "tomorrow" } : { kind: "weekday", dow: WEEKDAYS.indexOf(w), next: /\bnext\b/.test(m[0]) };
  return { s: s.slice(0, m.index) + " " + MD + " " + s.slice(m.index + m[0].length), day };
}

const trimFiller = tok => {
  const w = tok.split(/\s+/).filter(Boolean);
  while (w.length && FILLER.has(w[0])) w.shift();
  while (w.length && FILLER.has(w[w.length - 1])) w.pop();
  return w.join(" ");
};
const asName = piece => { const n = trimFiller(piece.trim()); return n && n.split(" ").length <= 4 && !/^\d{1,2}(:\d\d)?\s*(a\.?m\.?|p\.?m\.?)?$/.test(n) ? n : ""; };

/** null when the text is not a plan; else {places: [name], time: {h, m} | null, timeFor: index | null, day, durMin, replace, now}.
 *  `now` is true for a plain look at the clock there ("montreal time now").
 *  `replace` is true when the text names two or more places (the list is the group); one place is added to the group shown. */
export function parseAsk(text) {
  const raw = String(text || "").trim();
  if (raw.length < 4 || raw.length > 240) return null;
  let s = " " + raw.toLowerCase().replace(/[?!]+\s*$/, "").replace(/\s+/g, " ") + " ";
  const peek = { time: takeTime(s).time, day: takeDay(s).day };
  if (!TRIGGER.test(s) && !peek.time && !peek.day) return null;
  const L = takeLength(s); s = L.s;
  const Zr = takeZone(s);                                   // the zone is taken before the time, so "utc+5:30" is not read as 05:30
  let T = takeTime(Zr.s), zone = Zr.zone;
  if (!T.time) { T = takeTime(s); zone = null; } else s = Zr.s;      // a zone with no time beside it is not a conversion
  s = T.s;
  const D = takeDay(s); s = D.s;

  // Walk the text in order. Each stretch between markers splits into names on the delimiters.
  const places = []; let timeFor = null, lastPlaceBeforeTime = -1, afterTime = false;
  for (const chunk of s.split(new RegExp(`(${MT}|${MD}|${MZ})`))) {
    if (chunk === MT) { afterTime = true; if (lastPlaceBeforeTime >= 0 && timeFor === null) timeFor = lastPlaceBeforeTime; continue; }
    if (chunk === MD || chunk === MZ) continue;
    const pieces = chunk.split(DELIM);
    const joined = chunk.trim();
    pieces.forEach((piece, k) => {
      const name = asName(piece); if (!name) return;
      const idx = places.push(name) - 1;
      const last = k === pieces.length - 1 || pieces.slice(k + 1).every(p => !p.trim());
      // "montreal at 8pm": the name that ends the stretch right before the time marker, with no comma or "and" after it.
      if (last && !/[,;&+]\s*$/.test(joined) && !/\b(and|with|from|to|in)\s*$/.test(joined)) lastPlaceBeforeTime = idx;
      // "at 8pm in montreal": the first name after the marker, when the stretch opens with "in".
      if (afterTime && k === 0 && T.time && timeFor === null && /^\s*in\s/.test(chunk)) timeFor = idx;
      else if (afterTime && k === 1 && T.time && timeFor === null && /^\s*in\s/.test(chunk) && !asName(pieces[0])) timeFor = idx;
    });
    if (!chunk.trim()) continue;
    if (!pieces.some(p => asName(p))) lastPlaceBeforeTime = -1;
  }
  if (!places.length && !T.time && !D.day) return null;
  if (T.time && timeFor === null && places.length === 1) timeFor = 0;     // "8am tomorrow montreal": the one place named is the one the time is for
  if (!T.time) timeFor = null;
  // "montreal time now", "what time is it in montreal", "time in montreal": no time, day or length, and no wish to plan, only to look
  const now = !T.time && !D.day && !L.durMin && places.length >= 1 && /\b(now|currently|current|time|clock)\b/.test(raw.toLowerCase())
    && !/\b(best|good|when|meet|meeting|meetings|call|calls|schedule|between|chat|talk|vs|versus)\b/.test(raw.toLowerCase());
  return { places, time: T.time, timeFor, day: D.day, durMin: L.durMin, replace: !now && !zone && places.length >= 2, now, zone };
}

/** A few places typed in one box, "montreal, senj, johannesburg" (commas, semicolons or lines) or "montreal and india": the names, or null for fewer than two.
 *  Not a plan and not a claim about any name: each piece is looked up on its own afterwards, and a place that is itself written with
 *  a comma ("Washington, DC") is found first as a whole by the caller. */
export function splitList(text) {
  const raw = String(text || "");
  if (raw.length > 240) return null;
  const commas = /[,;\n]/.test(raw);
  if (!commas && !/\s(?:and|&|\+)\s/i.test(raw)) return null;
  const seen = new Set(), out = [];
  for (const piece of raw.split(commas ? /[,;\n]+/ : /\s+(?:and|&|\+)\s+/i)) {      // "montreal and india" is two places; with commas, only the commas split ("Antigua and Barbuda, Fiji")
    const n = piece.replace(/\s+/g, " ").trim(), k = n.toLowerCase();
    if (n.length < 2 || n.length > 60 || seen.has(k)) continue;
    seen.add(k); out.push(n);
  }
  return out.length >= 2 ? out : null;
}
