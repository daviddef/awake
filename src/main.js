import { whyRank } from "./why.js?v=1d9dc104aa";
import { versionFromUrl, createUpdateWatcher } from "./update.js?v=1d9dc104aa";
import { partsAt, zonedMidnight, tierAt, tierOfMinute, minuteOfDay, clock, zoneAbbr, dayShift, windowScore, bestStarts, rankedStarts, TIER_WORDS } from "./zones.js?v=1d9dc104aa";
import { encode, decode, MAX_PLACES, DURATIONS } from "./share.js?v=1d9dc104aa";
import { findPlaces, hereFromBrowser, expandSeed, expandSeedRaw, foldSeedInChunks, countryForZone, sureCountryForZone, anchorForZone } from "./places.js?v=1d9dc104aa";
import { API_BASE, SEED_URL } from "./config.js?v=1d9dc104aa";
import { fetchHeadlines, ago } from "./news.js?v=1d9dc104aa";
import { greetingsText, greetingsFor } from "./greetings.js?v=1d9dc104aa";
import { fetchWeather, weatherAt, weatherWords } from "./weather.js?v=1d9dc104aa";
import { parseAsk, splitList } from "./ask.js?v=1d9dc104aa";
import { typeHints } from "./hints.js?v=1d9dc104aa";
import { loadHolidays, holidayAt, holidayOn, nextHolidays, LEVEL_WORDS } from "./holidays.js?v=1d9dc104aa";
import { dayStrip, everyoneStrip, holidayList, weekendWords, weekGroups, dateKey } from "./calstrip.js?v=1d9dc104aa";
import { loadRegions, regionOf, isElsewhere } from "./regions.js?v=1d9dc104aa";
import { loadLinks, holidayLinks } from "./links.js?v=1d9dc104aa";
import { buildIcs } from "./ics.js?v=1d9dc104aa";
import { listGroups, saveGroup, deleteGroup } from "./groups.js?v=1d9dc104aa";
import { MODES, DEFAULT_ROUTINES, DAY_MARKS, marksAt, skyAt, kindHits, onWeekend, weekendDays, KIND_WORDS } from "./profiles.js?v=1d9dc104aa";
import { loadStory, rulersOf, summary, flagTimeline, svgDataUrl, yearsText, presentFlag, loadFlagDoc } from "./story.js?v=1d9dc104aa";
import { saveLast, readLast } from "./last.js?v=1d9dc104aa";
import { sheetFor } from "./zonesheet.js?v=1d9dc104aa";
import { createMap } from "./map.js?v=1d9dc104aa";
import { pinPoint, nearestPlace } from "./geo.js?v=1d9dc104aa";
import { sunTimes } from "./sun.js?v=1d9dc104aa";
import { icon, moodOf } from "./icons.js?v=1d9dc104aa";
import { loadSchool, schoolAt, SCHOOL_WORDS } from "./school.js?v=1d9dc104aa";
import { zoneNames, rangeText, dayText, relation, messageFor, narrativeFor, AMBIGUOUS, utcLabel } from "./say.js?v=1d9dc104aa";
import { flipCard } from "./flip.js?v=1d9dc104aa";
import { loadAdvisories, advisoryFor, daysSince, LEVEL_SHORT } from "./advisories.js?v=1d9dc104aa";

const $ = id => document.getElementById(id);
const STEP = 30 * 60000, DAY_SLOTS = 48, MAX_EXTRA = 13, DEFAULT_EXTRA = 2;
/* The timeline opens as wide as the Best period (24 hours unless the visitor picked 3 or 7 days; 48 half hours a day), and can be widened a day at a time, up to two weeks: scroll to its right end or press the arrow there. */
/* How far ahead the table runs and the numbered best times look: the next 24 hours, 3 days or 7 days. It can still be widened a day at a time past that. */
const PERIODS = { "24h": { ms: 24 * 3600000, extra: 0, words: "the next 24 hours" }, "3d": { ms: 72 * 3600000, extra: 2, words: "the next 3 days" }, "7d": { ms: 168 * 3600000, extra: 6, words: "the next 7 days" } };
let bestPeriod = "24h"; try { const v = localStorage.getItem("awake-best"); if (PERIODS[v]) bestPeriod = v; } catch { /* private window */ }
const baseExtra = () => PERIODS[bestPeriod].extra;
let SLOTS = DAY_SLOTS * (1 + baseExtra()), manualExtra = baseExtra();
const spanFor = () => { SLOTS = DAY_SLOTS * (1 + manualExtra); };
/* How a place's time zone is named on the map and the timeline: its own name (AEST), or its offset from GMT or UTC (GMT+10). */
let sunLock = true;                                     // the map's night follows the timeline; unlocked it stays at the real time now
let zmode = "names";
try { const z = localStorage.getItem("awake-zonelabel"); if (z === "gmt" || z === "utc") zmode = z; } catch { /* private window */ }
const zlabel = (tz, country, ms) => { const n = zoneNames(tz, country, ms); return zmode === "names" ? n.abbr : zmode === "gmt" ? n.utc.replace("UTC", "GMT") : n.utc; };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const cc = p => p.country || p.wording || "";
const pad = n => String(n).padStart(2, "0");
const nowStart = () => Math.floor(Date.now() / 60000) * 60000;
const clockS = (tz, ms) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(ms);

const state = { places: [], me: true, startMs: null, live: true, durMin: 60, mode: "work", routines: { ...DEFAULT_ROUTINES } };   // live: the meeting is "right now" and the clocks tick
const bands = () => MODES.work.bands;
let seed = [];

/* ---------- derived values ---------- */
const anchor = () => state.places[0] && state.places[0].timeZone;
function dayParts() { const p = partsAt(anchor(), state.startMs); return { y: p.y, mo: p.mo, d: p.d }; }
/** The timeline's 24 hours. When the meeting is in the next 24 hours they run from the half hour we are in, so "now" is at the very left and
 *  nothing already gone by is drawn; for any other day they run from that day's midnight. It is fixed when the board is drawn (WIN) and
 *  only moves when the board is drawn again. */
let WIN = null;
function computeWin() {
  if (!anchor() || state.startMs == null) return 0;
  const nowSlot = Math.floor(Date.now() / STEP) * STEP;
  if (state.startMs >= nowSlot && state.startMs < nowSlot + SLOTS * STEP) return nowSlot;
  const { y, mo, d } = dayParts(); return zonedMidnight(anchor(), y, mo, d);
}
function dayStart() { return WIN !== null ? WIN : computeWin(); }
/** True at the half hours that start an hour on the first place's clock. */
const isHour = (ds, i) => partsAt(anchor(), ds + i * STEP).mi === 0;
const slotIndex = () => Math.max(0, Math.min(SLOTS - 1, (state.live ? Math.floor : Math.round)((state.startMs - dayStart()) / STEP)));   // live: the half hour we are in
/* "Show only reasonable": the half hours when anyone would be asleep, up very early or out late (a tier above 1) are left out of both views.
 * SM maps a slot of the day (0..47) to its place among the shown ones. If no half hour suits everyone, every half hour is shown and a note says so. */
/* Three settings: "all" every half hour, "ok" Reasonable (the default), "kind" Reasonable and also clear of the school drop-off, pick-up and dinner
 * at every place (profiles.js kindClash). Saved as awake-ok: 0 all, 1 reasonable, 2 kind. */
let filterMode = "ok"; try { const v = localStorage.getItem("awake-ok"); if (v === "0") filterMode = "all"; else if (v === "2") filterMode = "kind"; } catch { /* private window */ }
let onlyOk = filterMode !== "all";
let SM = { list: Array.from({ length: SLOTS }, (_, i) => i), pos: Array.from({ length: SLOTS }, (_, i) => i), n: SLOTS, on: false, none: false };
/** Why this stretch is off bounds for Kind at place `p`, or "": its weekend, a public holiday there, or one of the family hours (drop-off, pick-up, dinner, bedtime). */
function offBounds(p, ms, durMin) {
  const pr = partsAt(p.timeZone, ms);
  if (onWeekend(cc(p), pr.y, pr.mo, pr.d)) return "weekend";
  const h = holidayAt(holDocs.get(ccOf(p)), p.timeZone, ms, regionFor(p));
  if (h && (h.level === "n" || h.level === "m")) return "holiday";
  return kindHits(p.timeZone, ms, durMin, state.routines)[0] || "";
}
/** When Kind has to show hours it would rather leave out, they are hatched and say why. */
const OFF_WORDS = { weekend: "a weekend there", holiday: "a public holiday there" };
function markOff(c, p, ms) {
  if (!SM.kindNone) return;
  const r = offBounds(p, ms, STEP / 60000); if (!r) return;
  c.classList.add("off"); c.title = `Off bounds for Kind: ${OFF_WORDS[r] || KIND_WORDS[r]}`;
}
const MIN_SHOWN = 6;                                          // fewer half hours than this (3 hours) is a sliver, not a table
function slotMap() {
  const all = Array.from({ length: SLOTS }, (_, i) => i);
  const ds = state.places.length && state.startMs != null ? dayStart() : 0, now = Date.now();
  let base = ds ? all.filter(i => ds + (i + 1) * STEP > now) : all;   // a half hour that is already over is not shown
  if (!base.length) base = all;                                       // a day wholly in the past is shown as it is
  let list = base, none = false, relaxed = false, kindNone = false, sparse = 0; const kindWhy = {};
  if (onlyOk && ds) {
    // The hardest hour anyone has at each half hour. If none is reasonable for everyone (3 or more places far apart), keep the least bad ones.
    const w = base.map(i => Math.max(...state.places.map(p => tierAt(p.timeZone, ds + i * STEP, bands())))), m = Math.min(...w), lim = Math.max(1, m);
    if (m >= 3) none = true; else { list = base.filter((i, k) => w[k] <= lim); relaxed = m > 1; }
    if (filterMode === "kind" && !none) {
      // Kind: also leave out the half hours that fall on anyone's school drop-off, pick-up or dinner. If that leaves nothing, keep the reasonable hours.
      const kind = list.filter(i => !state.places.some(p => offBounds(p, ds + i * STEP, STEP / 60000)));
      if (kind.length) list = kind; else kindNone = true;
      for (const i of base) for (const p of state.places) { const r = offBounds(p, ds + i * STEP, STEP / 60000); if (r === "weekend" || r === "holiday") (kindWhy[r] ||= new Set()).add(p.name); }
    }
  }
  // A filter that leaves only a sliver of the period (a lone half hour stretched across the screen) says nothing about the look-ahead the viewer chose:
  // show the whole period instead, with the good half hours still numbered, and say how few there are.
  if (onlyOk && ds && !none && list.length < MIN_SHOWN && base.length > list.length) { sparse = list.length; list = base; }
  const pos = new Array(SLOTS).fill(-1); list.forEach((sl, k) => { pos[sl] = k; });
  SM = { list, pos, n: list.length, on: onlyOk && !none && !sparse, none: onlyOk && none, relaxed, kindNone, kindWhy, sparse };
  return SM;
}
const nearV = i => { if (SM.pos[i] >= 0) return SM.pos[i]; let b = 0, d = Infinity; SM.list.forEach((sl, k) => { const dd = Math.abs(sl - i); if (dd < d) { d = dd; b = k; } }); return b; };
const visCount = (a, b) => { let c = 0; for (let i = Math.max(0, a); i < Math.min(b, SLOTS); i++) if (SM.pos[i] >= 0) c++; return c; };
/** Where "now" falls on the shown hours, in shown-slot units, or null when this moment is one of the hidden ones. */
function nowFrac(ds) { const x = (Date.now() - ds) / STEP, i = Math.floor(x); return i < 0 || i >= SLOTS || SM.pos[i] < 0 ? null : SM.pos[i] + (x - i); }
/** What the Everyone strip shows for a half hour: the hardest moment anyone has in that clock hour (both halves, when both are shown).
 *  The same rule picks the hours "Reasonable" keeps, so the strip and the filter always agree. */
const instWorst = (ds, j) => Math.max(...state.places.map(p => tierAt(p.timeZone, ds + j * STEP, bands())));
const hourTier = (ds, i) => { const a = isHour(ds, i) ? i : i - 1; return SM.pos[a] >= 0 && SM.pos[a + 1] >= 0 ? Math.max(instWorst(ds, a), instWorst(ds, a + 1)) : instWorst(ds, i); };
const fmtDay = (tz, ms) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(ms);
const zones = () => state.places.map(p => p.timeZone);
/** Which day it is there, said against the first place's day: "tomorrow" when their date is one ahead of yours, "yesterday" when one behind. */
const dayWord = sh => (sh > 0 ? "tomorrow" : sh < 0 ? "yesterday" : "");
const dayChip = (sh, short) => { const c = el("span", "dw s" + (sh > 0 ? "p" : "m"), short ? (sh > 0 ? "+1 day" : "−1 day") : dayWord(sh)); c.title = sh > 0 ? "Already the next day there, counting from your first place's day" : "Still the day before there, counting from your first place's day"; return c; };

/* ---------- public holidays: loaded per country as places are added, then everything that shows a day re-renders ---------- */
const holDocs = new Map();                                   // country code -> doc
const ccOf = p => String((p && (p.country || p.zc)) || "").toUpperCase();   // zc: the country of a zone that belongs to only one (your own clock has no country of its own)
/** What a place with no country or position of its own (the clock in your own browser) borrows from its time zone: a wording country, the country when the
 *  zone belongs to only one, and where the zone's biggest city is, so its holidays and region can still be found. A guess, which "Use my location" replaces. */
function tagZone(p) { p.wording = countryForZone(seed, p.timeZone); p.zc = sureCountryForZone(seed, p.timeZone); p.zg = anchorForZone(seed, p.timeZone); }
/* ---------- mini flags beside each time: the Atlas's flag in use today, from the same per-country files the place sheet uses ---------- */
const flagUrls = new Map();                                  // country code -> data: URL of the flag, or "" where the Atlas has none
/** A little <img> of the place's flag, or null until it has loaded (or where the country is unknown or has no flag). Decorative: the code beside the name says the country. */
function miniFlag(p) {
  const u = flagUrls.get(ccOf(p));
  if (!u) return null;
  const im = el("img", "mflag"); im.src = u; im.alt = ""; im.decoding = "async"; im.draggable = false; im.title = countryName(ccOf(p)); return im;
}
/** A small warning mark for a place whose country has the Australian Government's "Reconsider your need to travel" (3) or "Do not travel" (4) as its overall advice. */
function advMark(p) {
  const a = advisoryFor(ccOf(p)); if (!a || a.level < 3) return null;
  const b = el("span", "adv a" + a.level); b.append(icon("alert")); b.title = `Smartraveller (Australian Government), overall: ${a.words}. Tap the name for the advice.`;
  return b;
}
let advLoaded = false;
function ensureAdvisories() {
  if (advLoaded) return; advLoaded = true;
  loadAdvisories().then(d => { if (d && $("clocksdlg").open) openClocks(); if (d && state.places.some(p => { const a = advisoryFor(ccOf(p)); return a && a.level >= 3; }) && state.startMs != null) renderBoard(); });
}
function ensureFlags() {
  let pending = 0;
  for (const p of state.places) {
    const c = ccOf(p);
    if (/^[A-Z]{2}$/.test(c) && !flagUrls.has(c)) {
      flagUrls.set(c, ""); pending++;
      loadFlagDoc(c).then(doc => { const era = doc && presentFlag(doc); if (era) flagUrls.set(c, svgDataUrl(era.art)); if (--pending === 0) renderMeet(); });
    }
  }
}
loadLinks();                                                 // the list of other sites' holiday calendars, for the place sheet
const regDocs = new Map();                                   // country code -> region file (null where holidays do not differ by region)
const regCache = new Map();                                  // "CC|lat|lon|loaded" -> region, so the cells of a board do not each search the file
/** {code, name, km, border, approx} for the region the place is in (the region of its nearest city), or null where not known or not needed.
 *  `approx` is true when the position is only the biggest city in the place's time zone. */
function regionFor(p) {
  const c = ccOf(p), doc = regDocs.get(c);
  if (!doc) return null;
  const own = Number.isFinite(p.lat) && Number.isFinite(p.lon), g = own ? [p.lat, p.lon] : p.zg;
  if (!g) return null;
  const key = `${c}|${g[0]}|${g[1]}`;
  if (!regCache.has(key)) { const r = regionOf(doc, g[0], g[1]); regCache.set(key, r ? { ...r, approx: !own } : null); }
  return regCache.get(key);
}
/** "Public holiday in Queensland" for a holiday the place's region keeps, else the level's own wording. */
const holWords = h => (h.where ? `Public holiday in ${h.where}` : LEVEL_WORDS[h.level]);
function ensureHolidays() {
  ensureSchool();
  let pending = 0;
  const done = () => { if (--pending === 0) { if (filterMode === "kind") renderBoard(); else renderMeet(); if ($("caldlg").open) renderCalendar(); if ($("clocksdlg").open) clocksRows.forEach(fillClockWeek); } };
  for (const p of state.places) {
    const c = ccOf(p);
    if (/^[A-Z]{2}$/.test(c) && !holDocs.has(c)) {
      holDocs.set(c, null); regDocs.set(c, null); pending++;
      Promise.all([loadHolidays(c), loadRegions(c)]).then(([doc, reg]) => { holDocs.set(c, doc); regDocs.set(c, reg); regCache.clear(); done(); });
    }
  }
}
const schoolDocs = new Map();                                // country code -> doc (null where the country has no list)
function ensureSchool() {
  let pending = 0;
  for (const p of state.places) {
    const c = ccOf(p);
    if (/^[A-Z]{2}$/.test(c) && !schoolDocs.has(c)) { schoolDocs.set(c, null); pending++; loadSchool(c).then(doc => { schoolDocs.set(c, doc); if (--pending === 0) renderMeet(); }); }
  }
}
/** {name, level} when place i is in a school break on the local day of `ms`, else null (also null where the country has no list). */
const schoolFor = (i, ms) => { const p = state.places[i]; return p ? schoolAt(schoolDocs.get(ccOf(p)), p.timeZone, ms) : null; };
/** {name, level} when place i has a public holiday on the local day of `ms`, else null. */
const holidayFor = (i, ms) => { const p = state.places[i]; return p ? holidayAt(holDocs.get(ccOf(p)), p.timeZone, ms, regionFor(p)) : null; };

/* ---------- headlines: asked once per place as it is added; a small news icon shows where there are some ---------- */
const newsDocs = new Map();                                  // "name|CC" -> [{title, source, section, link, published}]
const newsKey = p => `${p.name}|${ccOf(p)}`.toLowerCase();
const newsFor = p => newsDocs.get(newsKey(p)) || [];
/** Headlines for every place on the board, under it: a place with none says nothing. */
function renderNewsAll() {
  const box = $("newsall"), list = $("newslist"); if (!box || !list) return;
  const groups = state.places.map(p => ({ p, items: newsFor(p) })).filter(g => g.items.length);
  box.hidden = !groups.length; list.replaceChildren();
  for (const { p, items } of groups) {                        // one line a place: the newest headline
    const it = items[0], row = el("div", "nrow"), a = el("a", "", it.title);
    a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer";
    row.append(el("span", "np", p.name), a, el("span", "nsrc", [it.source, ago(it.published)].filter(Boolean).join(" · ")));
    list.append(row);
  }
}
function ensureNews() {
  for (const p of state.places) {
    const k = newsKey(p);
    if (newsDocs.has(k)) continue;
    newsDocs.set(k, []);
    fetchHeadlines({ name: p.name, countryCode: ccOf(p) }, { apiBase: API_BASE }).then(items => {
      newsDocs.set(k, items);
      if (items.length) { renderMeet(); renderNewsAll(); }     // the icon appears on the pin and the row, and the headline goes under the board
    });
  }
}

/* ---------- weather: Open-Meteo's hourly forecast, one request per place, shown for the hour of the meeting ---------- */
const wxDocs = new Map();                                    // "lat,lon" -> forecast | null (asked, nothing came back)
function wxKey(p) { const pt = pinPoint(p, seed); return pt ? { pt, key: `${Math.round(pt.lat * 100)},${Math.round(pt.lon * 100)}` } : null; }
function ensureWeather() {
  for (const p of state.places) {
    const k = wxKey(p); if (!k || wxDocs.has(k.key)) continue;
    wxDocs.set(k.key, null);
    fetchWeather(k.pt).then(w => { if (w) { wxDocs.set(k.key, w); renderMeet(); } });
  }
}
const weatherFor = (p, ms) => { const k = wxKey(p); return k ? weatherAt(wxDocs.get(k.key), ms) : null; };


/* ---------- the timeline ---------- */
/** The first place stays first (it is "me" or the reference clock the day is counted in); the rest run from east to west by their
 *  offset at the meeting, so a row's neighbours are its neighbours on the map. Equal offsets keep the order they were added in. */
function sortEastToWest() {
  if (state.places.length < 3) return;
  const ms = state.startMs ?? Date.now(), [first, ...rest] = state.places;
  const off = p => zoneNames(p.timeZone, cc(p), ms).offsetMin;
  state.places = [first, ...rest.map((p, i) => ({ p, i, o: off(p) })).sort((a, b) => b.o - a.o || a.i - b.i).map(x => x.p)];
}
/** The first shown half hour of each calendar day on the first place's clock, when the board spans more than one day (else empty). */
function dayFirsts(ds) {
  const out = new Set(); let prev = null;
  for (const i of SM.list) { const q = partsAt(anchor(), ds + i * STEP), k = q.y * 10000 + q.mo * 100 + q.d; if (k !== prev) { out.add(i); prev = k; } }
  return out.size > 1 ? out : new Set();
}
const dayShort = (tz, ms) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric" }).format(ms);          // "Mon 14"
const dayKeyOf = ms => { const q = partsAt(anchor(), ms); return q.y * 10000 + q.mo * 100 + q.d; };
const closedOf = why => [why.weekend && `a weekend in ${[...why.weekend].join(" and ")}`, why.holiday && `a public holiday in ${[...why.holiday].join(" and ")}`].filter(Boolean).join("; ");
/** The first half hour from `fromMs` on (looking up to two weeks ahead) that is reasonable for everyone and off bounds for no one, or null. */
function nextKindStart(fromMs) {
  for (let k = 0; k < 14 * DAY_SLOTS; k++) {
    const ms = fromMs + k * STEP;
    if (state.places.every(p => tierAt(p.timeZone, ms, bands()) <= 1 && !offBounds(p, ms, STEP / 60000))) return ms;
  }
  return null;
}
let moved = null, keepScroll = false, lastRender = 0;       // moved: {key, why} when Kind carried the board on to a later day; the note stays while you are on that day
/** Widen the timeline by days: more half hours to the right (or down), the first of the new ones brought into view. */
function extendDays(n = 1) {
  if (manualExtra >= MAX_EXTRA) return;
  const old = SLOTS; manualExtra = Math.min(MAX_EXTRA, manualExtra + n); keepScroll = true; renderBoard();
  const first = SM.list.find(sl => sl >= old); if (first === undefined) return;
  if (boardView === "cols") { const t = document.querySelector(`#vboard [data-slot="${first}"]`); if (t) t.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  const sc = document.querySelector(".scroller"), tr = document.querySelector("#board .tracks"); if (!sc || !tr) return;
  sc.scrollTo({ left: Math.max(0, SM.pos[first] / SM.n * tr.offsetWidth - 12), behavior: "smooth" });
}
function renderBoard() {
  const board = $("board");
  board.replaceChildren();
  if (!state.places.length) { board.append(el("p", "empty-board", "Add a place to begin.")); return; }
  sortEastToWest();
  spanFor(); lastRender = performance.now();
  WIN = computeWin();
  let ds = dayStart(); const anchorTz = anchor();
  slotMap();
  if (filterMode === "kind" && SM.kindNone && (SM.kindWhy.weekend || SM.kindWhy.holiday)) {
    // Nothing in this stretch is kind because of a weekend or holiday: carry the board on to the first later day that has hours that are, rather than offering starts on a day that is off bounds
    const why = closedOf(SM.kindWhy), j = nextKindStart(ds + SLOTS * STEP);
    if (j !== null) {
      state.live = false; syncLive(); state.startMs = j; WIN = computeWin(); ds = dayStart(); slotMap();
      const top = bestStarts(zones(), ds, state.durMin, 12, bestOpts()).find(b => SM.pos[b.i] >= 0);
      if (top) state.startMs = top.startMs;
      moved = { key: dayKeyOf(state.startMs), why };
    }
  }
  const movedNow = !!(moved && moved.key === dayKeyOf(state.startMs));
  const why = SM.kindWhy || {}, closed = closedOf(why);
  $("oknote").hidden = !(SM.none || SM.sparse || SM.relaxed || SM.kindNone || movedNow || (filterMode === "kind" && closed));
  $("oknote").textContent = SM.none ? "Someone is asleep at every hour, so every hour is shown."
    : SM.sparse ? `Only ${SM.sparse === 1 ? "one half hour" : SM.sparse + " half hours"} in this period ${SM.sparse === 1 ? "is" : "are"} ${filterMode === "kind" ? "kind" : "reasonable"} for everyone, so every half hour is shown. The numbered squares mark the best.`
    : movedNow ? `Nothing is kind ${moved.why ? "(" + moved.why + ")" : "just then"}, so the board has moved on to ${fmtDay(anchorTz, state.startMs)}, the first day with hours that are.`
    : SM.kindNone ? `Kind has nothing to leave out: every reasonable hour is off bounds for someone (${closed || "school runs, dinner or bedtime"}). They are shown hatched; another day would be kinder.`
    : SM.relaxed ? "No hour is fully reasonable for everyone, so these are the least bad: someone is up very early or late."
    : `Kind leaves out hours that are off bounds: ${closed}.`;
  if (SM.pos[slotIndex()] < 0) {                                // the meeting sits on a shown half hour: the next one. If none is left, it stays and the frame is not drawn.
    const cur = slotIndex(), top = bestStarts(zones(), ds, state.durMin, 12, bestOpts()).find(b => SM.pos[b.i] >= 0), next = SM.list.find(sl => sl >= cur);
    if (top) { state.live = false; syncLive(); state.startMs = top.startMs; }                    // the opening choice is option 1, the best start
    else if (next !== undefined) { state.live = false; syncLive(); state.startMs = ds + next * STEP; }
  }
  const shown = i => SM.pos[i] >= 0, gapAt = i => i > 0 && shown(i) && !shown(i - 1) && SM.pos[i] > 0;
  const names = el("div", "names"), tracks = el("div", "tracks");
  const rh = MAPPHONE.matches || TOUCHY.matches ? "70px" : "66px";            // a phone has room for a taller row, so the name, time and date lines never touch the edges
  names.style.setProperty("--rh", rh); tracks.style.setProperty("--rh", rh);

  const axis = el("div", "axis");
  axis.style.setProperty("--n", String(SM.n));
  const labelAt = i => { const q = partsAt(anchorTz, ds + i * STEP); return q.mi === 0 && q.h % 2 === 0; };        // every second hour on the first place's clock
  let marks = SM.list.filter(labelAt);
  if (SM.list.length && !marks.includes(SM.list[0]) && (!marks.length || SM.pos[marks[0]] >= 3)) marks.unshift(SM.list[0]);   // the first column says where the line starts
  const dfs = dayFirsts(ds);                                 // on a board of several days, each day's first column says which day it is
  if (dfs.size) { marks = marks.filter(i => ![...dfs].some(d => d !== i && Math.abs(SM.pos[i] - SM.pos[d]) < 4)); for (const d of dfs) if (!marks.includes(d)) marks.push(d); marks.sort((a, b) => SM.pos[a] - SM.pos[b]); }
  marks.forEach((i, m) => {
    const k = SM.pos[i], next = marks[m + 1], span = next === undefined ? Math.min(4, SM.n - k) : Math.min(4, SM.pos[next] - k);
    const sp = el("span", dfs.has(i) ? "dayl" : "", dfs.has(i) ? dayShort(anchorTz, ds + i * STEP) : clock(anchorTz, ds + i * STEP));
    if (dfs.has(i)) sp.title = `${fmtDay(anchorTz, ds + i * STEP)} ${clock(anchorTz, ds + i * STEP)}, ${state.places[0].name} time`;
    sp.style.left = (k / SM.n * 100) + "%"; sp.style.width = (span / SM.n * 100) + "%"; axis.append(sp);
  });
  tracks.append(axis);
  for (const d of dfs) if (SM.pos[d] > 0) { const sep = el("div", "daysep"); sep.style.left = (SM.pos[d] / SM.n * 100) + "%"; tracks.append(sep); }

  if (state.places.length > 1) {                       // the best starts live in the board itself: one row for the whole group
    const ew = el("div", "who every"); ew.id = "everyName";
    const et = el("div", "track every"); et.id = "everyTrack";
    names.append(ew); tracks.append(et);
  }

  state.places.forEach((p, idx) => {
    const who = el("div", "who"), nm = el("div", "nm", p.name);
    const code = p.country || p.wording || "";                       // every place shows its country code, however it was added
    if (code) nm.append(el("small", "", code));
    { const am = advMark(p); if (am) nm.append(am); }
    const mine = p.you || (idx === 0 && state.me);                   // your own clock is the same row as any other, just coloured
    if (mine) { nm.classList.add("mine"); nm.title = p.you ? "Your clock" : "Me"; }
    nm.tabIndex = 0; nm.setAttribute("role", "button"); nm.setAttribute("aria-label", `${p.name}${mine ? (p.you ? " (your clock)" : " (me)") : ""}: show the time in other zones`);
    nm.addEventListener("click", e => { e.stopPropagation(); openSheet(idx); });
    nm.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSheet(idx); } });
    who.append(nm, el("div", "lt")); who.dataset.i = idx;
    const rm = el("button", "rm", "×"); rm.type = "button"; rm.setAttribute("aria-label", "Remove " + p.name);
    rm.addEventListener("click", e => { e.stopPropagation(); removePlace(idx); });
    who.append(rm); names.append(who);

    const track = el("div", "track"); track.style.gridTemplateColumns = `repeat(${SM.n},minmax(0,1fr))`;
    for (const i of SM.list) {
      const ms = ds + i * STEP, pr = partsAt(p.timeZone, ms);
      const mm = pr.h * 60 + pr.mi, c = el("div", "cell t" + tierOfMinute(mm, bands()));
      if (gapAt(i)) { c.classList.add("gap"); }
      markOff(c, p, ms);
      if (pr.mi === 0) c.append(el("span", "", String(pr.h)));
      if (pr.h === 0 && pr.mi === 0) { c.classList.add("day"); c.append(el("em", "", pr.dow)); }
      for (const { mark, first } of marksAt(mm)) {          // school drop-off, pick-up, dinner, bedtime: typical hours, marked on this place's own clock
        c.classList.add("rw", "rw-" + mark.id);
        if (first) { const ri = el("span", "ri"); ri.append(icon(mark.icon)); c.append(ri); }
        c.title = `${mark.label} time, typically (a guide to the hour, not a fact about anyone)`;
      }
      { const sk = skyAt(mm); if (sk && !c.querySelector(".ri")) { const ri = el("span", "ri sky"); ri.append(icon(sk.icon)); c.append(ri); c.title = sk.label; } }
      track.append(c);
    }
    tracks.append(track);
  });

  const meet = el("div", "meet"); meet.id = "meet"; meet.tabIndex = 0; meet.setAttribute("role", "slider");
  meet.setAttribute("aria-label", "Meeting start"); meet.setAttribute("aria-valuemin", "0"); meet.setAttribute("aria-valuemax", String(SLOTS - 1));
  meet.append(el("span", "lbl"));
  tracks.append(meet);

  const nf = nowFrac(ds);
  if (nf !== null) { const n = el("div", "now"); n.title = "Now"; n.style.left = (nf / SM.n * 100) + "%"; tracks.append(n); }

  board.append(names, tracks);
  board.style.setProperty("--cells", String(SM.n));         // a board with more than a day's hours is wider, so each half hour keeps its width and the box scrolls
  if (manualExtra < MAX_EXTRA) {
    const more = el("button", "moredays"); more.type = "button"; more.setAttribute("aria-label", "Show the next day"); more.title = "Show the next day";
    more.append(el("b", "", "\u203a"), el("span", "", "Next day")); more.addEventListener("click", () => extendDays(1)); board.append(more);
  }
  $("addme").hidden = state.me;
  wireTracks(tracks, meet);
  if (boardView === "cols") renderVBoard();
  renderMeet();
  if (!keepScroll) { centerMeet(); if (boardView === "cols") centerMeetV(); }
  keepScroll = false;
}

/** On a phone the timeline scrolls sideways inside its box; bring the meeting into view. */
function centerMeet() {
  const sc = document.querySelector(".scroller"), m = $("meet");
  if (!sc || !m) return;
  const vis = sc.clientWidth - $("board").querySelector(".names").offsetWidth;          // the names column is frozen over the left of the box: the timeline is seen only in what is left
  sc.scrollLeft = Math.max(0, m.offsetWidth > vis - 16 ? m.offsetLeft - 8 : m.offsetLeft + m.offsetWidth / 2 - vis / 2);
}

function wireTracks(tracks, meet) {
  let grab = null;
  const at = clientX => { const r = tracks.getBoundingClientRect(); return Math.max(0, Math.min(SM.n - 1, Math.floor((clientX - r.left) / r.width * SM.n))); };   // a place among the shown hours
  const goTo = k => setSlot(SM.list[Math.max(0, Math.min(SM.n - 1, k))]);
  // Touch: a drag on the timeline pans it (the browser scrolls the box sideways); only a TAP picks a start, and the blue frame itself
  // is the handle for dragging the meeting. A mouse or pen still picks on press and drags, as before.
  let tap = null;
  tracks.addEventListener("pointerdown", e => {
    if (e.target.closest(".rm")) return;
    const onMeet = !!e.target.closest(".meet");
    if (e.pointerType === "touch" && !onMeet) { tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; return; }
    const s = at(e.clientX);
    grab = onMeet ? s - nearV(slotIndex()) : 0;
    tracks.setPointerCapture(e.pointerId);
    goTo(s - grab); e.preventDefault();
  });
  tracks.addEventListener("pointermove", e => { if (grab !== null) goTo(at(e.clientX) - grab); });
  const end = () => { grab = null; };
  tracks.addEventListener("pointerup", e => {
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 600) goTo(at(e.clientX));
    tap = null; end();
  });
  tracks.addEventListener("pointercancel", () => { tap = null; end(); });          // the browser took the gesture to scroll: nothing was picked
  meet.addEventListener("keydown", e => {
    const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.key];
    if (k) stepSlot(k * (e.shiftKey ? 2 : 1));
    else if (e.key === "Home") setSlot(SM.list[0]); else if (e.key === "End") setSlot(SM.list[SM.n - 1]); else return;
    e.preventDefault();
  });
}


/* ---------- the same timeline turned on its side: the times run down the page and each place is a column. An alternative, not a replacement. ---------- */
let boardView = "rows"; try { boardView = localStorage.getItem("awake-view") === "cols" ? "cols" : "rows"; } catch { /* private window */ }
const PHONE = matchMedia("(max-width:560px)");
let VROW = PHONE.matches ? 34 : 22;                          // pixels for each half hour: taller on a phone so the marks and numbers have room
PHONE.addEventListener("change", () => { VROW = PHONE.matches ? 34 : 22; if (boardView === "cols") { renderVBoard(); renderVMeet(); centerMeetV(); } });
function setView(v) {
  boardView = v === "cols" ? "cols" : "rows"; try { localStorage.setItem("awake-view", boardView); } catch { /* private window */ }
  $("boardwrap").classList.toggle("cols", boardView === "cols"); $("vboard").hidden = boardView !== "cols";
  $("vrows").setAttribute("aria-pressed", String(boardView === "rows")); $("vcols").setAttribute("aria-pressed", String(boardView === "cols"));
  if (boardView === "cols") { renderVBoard(); renderVMeet(); centerMeetV(); }
}
function renderVBoard() {
  const box = $("vboard"); if (!box) return;
  box.replaceChildren();
  if (!state.places.length || state.startMs == null) return;
  const ds = dayStart(), tz0 = anchor(), n = state.places.length, zs = zones();
  const scroll = el("div", "vscroll"), grid = el("div", "vgrid");
  grid.style.setProperty("--n", String(n)); grid.style.setProperty("--vr", VROW + "px");

  const head = el("div", "vhead"); const evh = el("div", "vh vevery"); evh.append(el("span", "vfull", "Everyone"), el("span", "vshort", "All")); evh.title = "Everyone together: the colour is the hardest hour anyone has"; head.append(el("div", "vh vgut", ""), evh);
  state.places.forEach((p, idx) => {
    const h = el("div", "vh vp"); h.dataset.i = String(idx);
    const nm = el("button", "vn"); nm.type = "button"; nm.append(el("b", "", p.name)); if (p.country) nm.append(el("small", "", p.country)); { const am = advMark(p); if (am) nm.append(am); } if (idx === 0 && state.me) nm.append(el("small", "me", "me"));
    nm.setAttribute("aria-label", `${p.name}: show the time in other zones`); nm.addEventListener("click", () => openSheet(idx));
    const rm = el("button", "vrm", "\u00d7"); rm.type = "button"; rm.setAttribute("aria-label", "Remove " + p.name); rm.addEventListener("click", () => removePlace(idx));
    h.append(nm, rm, el("div", "vtm"), el("div", "vdt"), el("div", "vwx")); head.append(h);
  });

  const body = el("div", "vbody");
  const cols = el("div", "vcols");
  const gut = el("div", "vcol vgut"), gapAt = i => i > 0 && SM.pos[i] > 0 && SM.pos[i - 1] < 0, dfs = dayFirsts(ds);
  for (const i of SM.list) { const c = el("div", "vc"); if (gapAt(i)) c.classList.add("gap"); if (dfs.has(i)) { c.classList.add("newday"); c.dataset.slot = String(i); c.append(el("em", "vdayl", dayShort(tz0, ds + i * STEP))); } if (isHour(ds, i) || i === SM.list[0] || dfs.has(i)) { c.append(el("span", "", clock(tz0, ds + i * STEP))); if (isHour(ds, i) && SM.pos[i + 1] >= 0) c.classList.add("h1"); } gut.append(c); }
  const ev = el("div", "vcol vevery");
  for (const i of SM.list) {
    const t = hourTier(ds, i), c = el("div", "vc t" + t);
    if (gapAt(i)) c.classList.add("gap"); if (isHour(ds, i) && SM.pos[i + 1] >= 0) c.classList.add("h1");
    c.title = `${clock(tz0, ds + (isHour(ds, i) ? i : i - 1) * STEP)} ${state.places[0].name}: ${VERDICT[t]}`; ev.append(c);
  }
  const best = rankedStarts(zs, ds, state.durMin, rankedOpts()).filter(b => SM.pos[b.i] >= 0);
  best.forEach(b => {
    const sc = windowScore(zs, b.startMs, state.durMin, bands()), btn = el("button", "opt t" + sc.worst + " vopt"); btn.type = "button"; btn.dataset.start = String(b.startMs);
    btn.append(el("b", "", String(b.rank)), el("span", "", clock(tz0, b.startMs)));
    attachWhy(btn, b, best);
    btn.style.top = ((SM.pos[b.i] + visCount(b.i, b.i + state.durMin / 30) / 2) * VROW) + "px";
    btn.addEventListener("pointerdown", e => e.stopPropagation());
    btn.addEventListener("click", e => { e.stopPropagation(); setSlot(b.i); centerMeetV(); });
    ev.append(btn);
  });
  cols.append(gut, ev);
  state.places.forEach(p => {
    const col = el("div", "vcol");
    for (const i of SM.list) {
      const ms = ds + i * STEP, pr = partsAt(p.timeZone, ms), mm = pr.h * 60 + pr.mi, c = el("div", "vc t" + tierOfMinute(mm, bands()));
      if (gapAt(i)) c.classList.add("gap");
      markOff(c, p, ms);
      if (pr.mi === 0) { c.append(el("span", "", String(pr.h))); if (SM.pos[i + 1] >= 0) c.classList.add("h1"); }   // an hour is one block: its number sits in the middle of the two half hours
      if (pr.h === 0 && pr.mi === 0) { c.classList.add("day"); c.append(el("em", "", pr.dow)); }
      for (const { mark, first } of marksAt(mm)) {
        c.classList.add("rw", "rw-" + mark.id);
        if (first) { const ri = el("span", "ri"); ri.append(icon(mark.icon)); c.append(ri); }
        c.title = `${mark.label} time, typically (a guide to the hour, not a fact about anyone)`;
      }
      { const sk = skyAt(mm); if (sk && !c.querySelector(".ri")) { const ri = el("span", "ri sky"); ri.append(icon(sk.icon)); c.append(ri); c.title = sk.label; } }
      col.append(c);
    }
    cols.append(col);
  });
  const meet = el("div", "vmeet"); meet.id = "vmeet"; meet.append(el("span", "lbl"));
  const nf = nowFrac(ds); if (nf !== null) { const nl = el("div", "vnow"); nl.title = "Now"; nl.style.top = (nf * VROW) + "px"; body.append(nl); }
  body.append(cols, meet);
  // drag the frame, or click a row, to move the meeting
  let grab = null;
  const at = y => Math.max(0, Math.min(SM.n - 1, Math.floor((y - body.getBoundingClientRect().top) / VROW)));   // a place among the shown hours
  const goTo = k => setSlot(SM.list[Math.max(0, Math.min(SM.n - 1, k))]);
  body.addEventListener("pointerdown", e => {
    if (e.target.closest(".vopt")) return;
    const s = at(e.clientY), cur = nearV(slotIndex()), len = Math.max(1, visCount(slotIndex(), slotIndex() + state.durMin / 30));
    grab = s >= cur && s < cur + len ? s - cur : Math.floor(len / 2);
    body.setPointerCapture(e.pointerId); goTo(s - grab); e.preventDefault();
  });
  body.addEventListener("pointermove", e => { if (grab !== null) goTo(at(e.clientY) - grab); });
  const end = () => { grab = null; }; body.addEventListener("pointerup", end); body.addEventListener("pointercancel", end);
  meet.tabIndex = 0; meet.setAttribute("role", "slider"); meet.setAttribute("aria-label", "Meeting start"); meet.setAttribute("aria-valuemin", "0"); meet.setAttribute("aria-valuemax", String(SLOTS - 1));
  meet.addEventListener("keydown", e => {
    const k = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (k) stepSlot(k * (e.shiftKey ? 2 : 1)); else return;
    e.preventDefault();
  });
  grid.append(head, body); scroll.append(grid); box.append(scroll);
  if (manualExtra < MAX_EXTRA) { const more = el("button", "vmoredays", "Show the next day \u2193"); more.type = "button"; more.addEventListener("click", () => extendDays(1)); box.append(more); }
}
/** Move the frame and the column heads to the meeting; cheap enough to run on every drag step. */
function renderVMeet() {
  const box = $("vboard"); if (!box || box.hidden || !box.firstChild) return;
  const meet = $("vmeet"); if (!meet) return;
  const i = slotIndex(), startMs = state.startMs, endMs = startMs + state.durMin * 60000, tz0 = anchor();
  const len = Math.max(visCount(i, i + state.durMin / 30), 1), shownNow = SM.pos[i] >= 0;
  meet.style.top = (Math.max(SM.pos[i], 0) * VROW) + "px"; meet.style.height = (len * VROW) + "px"; meet.style.visibility = shownNow ? "" : "hidden";
  meet.classList.toggle("first", SM.pos[i] <= 0);                  // the first row has no room above it for the time label: it goes inside the frame
  meet.setAttribute("aria-valuenow", String(i)); meet.setAttribute("aria-valuetext", `${fmtDay(tz0, startMs)} ${clock(tz0, startMs)} to ${clock(tz0, endMs)} in ${state.places[0].name}`);
  meet.querySelector(".lbl").textContent = `${clock(tz0, startMs)}\u2013${clock(tz0, endMs)}`;
  box.querySelectorAll(".vopt").forEach(b => { const on = +b.dataset.start === startMs; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  box.querySelectorAll(".vp").forEach(h => {
    const p = state.places[+h.dataset.i]; if (!p) return;
    { const vt = h.querySelector(".vtm"); vt.textContent = clock(p.timeZone, startMs); const f = miniFlag(p); if (f) vt.prepend(f); }
    const dt = h.querySelector(".vdt"), sh = +h.dataset.i ? dayShift(p.timeZone, tz0, startMs) : 0; dt.replaceChildren(el("span", "vz", zlabel(p.timeZone, cc(p), startMs)), el("span", "vdd", ` \u00b7 ${fmtDay(p.timeZone, startMs)}`));
    if (sh) dt.append(" ", dayChip(sh, true));
    const wx = h.querySelector(".vwx"), x = weatherFor(p, startMs);
    if (x) { if (wx.dataset.ic !== x.icon) { wx.dataset.ic = x.icon; wx.replaceChildren(icon(x.icon), el("b")); } wx.lastChild.textContent = x.temp + "\u00b0"; wx.title = weatherWords(x) + " (Open-Meteo)"; wx.hidden = false; } else wx.hidden = true;
  });
}
/** Bring the meeting into view in the tall box. */
function centerMeetV() {
  const sc = document.querySelector(".vscroll"), m = $("vmeet"); if (!sc || !m) return;
  const head = sc.querySelector(".vhead").offsetHeight;
  sc.scrollTop = Math.max(0, head + m.offsetTop - sc.clientHeight / 2 + m.offsetHeight / 2);
}
$("vrows").addEventListener("click", () => setView("rows"));
$("vcols").addEventListener("click", () => setView("cols"));
setView(boardView);
function setFilter(mode) {
  filterMode = mode; onlyOk = mode !== "all"; try { localStorage.setItem("awake-ok", mode === "all" ? "0" : mode === "kind" ? "2" : "1"); } catch { /* private window */ }
  document.querySelectorAll("#okmode [data-m]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.m === mode)));
  if (state.places.length && state.startMs != null) renderBoard();
}
document.querySelectorAll("#okmode [data-m]").forEach(b => b.addEventListener("click", () => setFilter(b.dataset.m)));
document.querySelectorAll("#okmode [data-m]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.m === filterMode)));
/* "Best": how far ahead the table runs and the numbered best times look. The timeline is exactly that long (and can still be widened from its right end). */
function setBestPeriod(p) {
  if (!PERIODS[p]) return;
  bestPeriod = p; try { localStorage.setItem("awake-best", p); } catch { /* private window */ }
  document.querySelectorAll("#bestin [data-p]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.p === p)));
  manualExtra = baseExtra(); keepScroll = false;
  if (state.places.length && state.startMs != null) renderBoard();
}
document.querySelectorAll("#bestin [data-p]").forEach(b => { b.setAttribute("aria-checked", String(b.dataset.p === bestPeriod)); b.addEventListener("click", () => setBestPeriod(b.dataset.p)); });

/** Move the meeting by k shown half hours (hidden ones are skipped). */
const stepSlot = k => setSlot(SM.list[Math.max(0, Math.min(SM.n - 1, nearV(slotIndex()) + k))]);
function setSlot(i) {
  i = Math.max(0, Math.min(SLOTS - 1, i)); if (SM.pos[i] < 0) i = SM.list[nearV(i)];
  state.live = false; syncLive();
  state.startMs = dayStart() + i * STEP;
  renderMeet();
}

/* ---------- the map (satellite, the sun's shadow, a pin per person) ---------- */
let mapView = null;
/* Phones: the map is hidden until asked for (the search box and the "now" card stay). Wide screens always show it. */
const MAPPHONE = matchMedia("(max-width:640px)"), TOUCHY = matchMedia("(pointer:coarse)");   // a tablet is touched like a phone: its time box is taller, so its rows are too
let mapShown = (() => { try { return localStorage.getItem("awake-map") === "1"; } catch { return false; } })();
function syncMapShown() {
  const hide = !!mapView && MAPPHONE.matches && !mapShown;
  $("stage").classList.toggle("nomap", hide);
  $("mapbtn").setAttribute("aria-checked", String(!hide));
  $("mapbtn").setAttribute("aria-label", hide ? "Show the map" : "Hide the map");
  if (mapView && !hide) requestAnimationFrame(() => { mapView.invalidate(); mapView.fit(); });
}
$("mapbtn").addEventListener("click", () => {
  mapShown = !mapShown; try { localStorage.setItem("awake-map", mapShown ? "1" : "0"); } catch { /* private window */ }
  syncMapShown();
});
MAPPHONE.addEventListener("change", syncMapShown);
function initMap() {
  const parts = ["map", "rail", "earlier", "later"];                           // shown first: Leaflet measures its box when it starts, and a hidden box measures zero
  $("stage").classList.add("hasmap"); for (const id of parts) $(id).hidden = false;
  mapView = createMap($("map"), { onPick: i => openSheet(i), onRemoveMe: () => removePlace(0), onStory: i => openStory(i) });
  if (!mapView) { $("stage").classList.remove("hasmap"); for (const id of parts) $(id).hidden = true; return; }   // Leaflet did not load: the page works without a map
  syncMapShown();
  // A map whose box changes size after it started (a phone finishing its layout, the browser bar sliding away, a hidden map being shown)
  // would otherwise keep a stale idea of its size and show empty sea. Re-measure on every size change, and re-fit the places unless
  // the visitor has already moved the map themselves.
  { const box = $("map"); let touched = false, lastW = 0;
    for (const t of ["pointerdown", "wheel", "touchstart"]) box.addEventListener(t, () => { touched = true; }, { passive: true });
    $("fit").addEventListener("click", () => { touched = false; });
    const refit = () => {
      if (!mapView || !box.clientWidth) { lastW = 0; return; }
      const wasHidden = lastW === 0; lastW = box.clientWidth;
      mapView.invalidate(); if (wasHidden || !touched) mapView.fit();
    };
    if (window.ResizeObserver) new ResizeObserver(refit).observe(box);
    window.addEventListener("load", refit); window.addEventListener("pageshow", refit);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refit(); }); }
  $("zin").addEventListener("click", () => mapView.zoomIn());
  $("zout").addEventListener("click", () => mapView.zoomOut());
  $("fit").addEventListener("click", () => mapView.fit());
  $("chip").addEventListener("click", () => openSheet(0));
  $("chip").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSheet(0); } });
  $("nightbtn").addEventListener("click", () => $("nightbtn").setAttribute("aria-pressed", String(mapView.setNight(!mapView.night))));
  const lb = $("lockbtn"), lockArc = $("lockarc");
  lb.addEventListener("click", () => {
    sunLock = !sunLock; lb.setAttribute("aria-pressed", String(sunLock));
    lockArc.setAttribute("d", sunLock ? "M8 11V8a4 4 0 0 1 8 0v3" : "M8 11V8a4 4 0 0 1 7.6-1.7");
    lb.title = sunLock ? "Locked: the map's night moves with the timeline. Click to show right now instead." : "Unlocked: the map shows the night as it is right now. Click to lock it to the timeline.";
    syncMap();
  });
  const zb = $("zbtn"), zm = $("zmenu"), zShut = () => { zm.hidden = true; zb.setAttribute("aria-expanded", "false"); };
  const zMark = () => zm.querySelectorAll("[data-z]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.z === zmode)));
  zMark();
  zb.addEventListener("click", () => { zm.hidden = !zm.hidden; zb.setAttribute("aria-expanded", String(!zm.hidden)); });
  zm.addEventListener("click", e => {
    const b = e.target.closest("[data-z]"); if (!b) return;
    zmode = b.dataset.z; try { localStorage.setItem("awake-zonelabel", zmode); } catch { /* private window */ }
    zMark(); zShut(); renderBoard();
  });
  document.addEventListener("click", e => { if (!zm.hidden && !e.target.closest(".rbwrap")) zShut(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !zm.hidden) { zShut(); zb.focus(); } });
  mapView.invalidate();
  window.addEventListener("load", () => mapView.invalidate());
}
/** Tell the map who is where and how their hour is for this meeting. It shows what the timeline decided; it decides nothing. */
function syncMap() {
  if (!mapView) return;
  if (!state.places.length || state.startMs == null) { mapView.update({ places: [], sunMs: Date.now() }); $("chip").hidden = true; return; }
  const startMs = state.startMs, endMs = startMs + state.durMin * 60000, tz0 = anchor(), score = windowScore(zones(), startMs, state.durMin, bands());
  const rows = state.places.map(p => {
    const sc = windowScore([p.timeZone], startMs, state.durMin, bands()), sh = dayShift(p.timeZone, tz0, startMs), pt = pinPoint(p, seed);
    const zone = zlabel(p.timeZone, cc(p), startMs);
    const hol = holidayFor(state.places.indexOf(p), startMs);
    const sch = schoolFor(state.places.indexOf(p), startMs);
    return { name: p.name, sch: sch ? { level: sch.level, title: `${sch.name}: ${SCHOOL_WORDS[sch.level]}` } : null, hol: hol ? { level: hol.level, title: `${hol.name}: ${holWords(hol)}` } : null, me: state.me && state.places[0] === p, pt, zone, mood: moodOf(sc.worst), tier: sc.worst, time: `${clock(p.timeZone, startMs)}–${clock(p.timeZone, endMs)}`, day: sh ? (sh > 0 ? "+1 day" : "−1 day") : "", dshift: sh, news: newsFor(p).length > 0, wx: (x => x ? { temp: x.temp, icon: x.icon, title: `Now there: ${weatherWords(x)} (Open-Meteo)` } : null)(weatherFor(p, Date.now())),
      tip: `${p.name}: ${clock(p.timeZone, startMs)} to ${clock(p.timeZone, endMs)} ${zone}, ${TIER_WORDS[sc.worst]}${pt && pt.approx ? " (pin is the largest place in this time zone)" : ""}`, ok: sc.worst === 0 };
  });
  mapView.update({ places: rows, sunMs: state.live || !sunLock ? Date.now() : startMs + state.durMin * 30000 });
  const chip = $("chip"), good = rows.filter(r => r.ok).length;
  chip.hidden = false; chip.className = "chip glass w" + score.worst + (state.live ? " live" : "");
  chipText();
  $("chipsub").textContent = (good === rows.length ? (rows.length === 1 ? "In " + TIER_WORDS[0] : `Everyone is in ${TIER_WORDS[0]}`) : `${good} of ${rows.length} in ${TIER_WORDS[0]}`) + " · other zones ›";
}

/** The headline in the map's corner: the live clock (ticking each second) or the meeting window. */
function chipText() {
  if (!state.places.length || state.startMs == null) return;
  const tz0 = anchor(), name = state.places[0].name;
  $("chipwhen").textContent = state.live
    ? `Now: ${fmtDay(tz0, Date.now())}, ${clockS(tz0, Date.now())} ${zlabel(tz0, cc(state.places[0]), Date.now())} ${name}`
    : `${fmtDay(tz0, state.startMs)}, ${clock(tz0, state.startMs)}–${clock(tz0, state.startMs + state.durMin * 60000)} ${name}`;
}

/* ---------- the places you last used (this device only) ---------- */
let lastTimer = 0;
function queueSaveLast() { clearTimeout(lastTimer); lastTimer = setTimeout(() => saveLast(store(), state), 400); }   // dragging the meeting must not write on every move
window.addEventListener("pagehide", () => { clearTimeout(lastTimer); saveLast(store(), state); });

/* ---------- a place's sheet: its time in the zones people say, and its country and flag ---------- */
let sheetSeq = 0;
const countryName = code => { try { return code ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) || "" : ""; } catch { return ""; } };
/** A place's local day as a 24-hour ribbon: each hour tinted by how that hour is for a meeting (the timeline's own colours), the meeting boxed. */
function ribbon(tz, startMs, durMin, marks = []) {
  const strip = el("div", "rstrip");
  for (let h = 0; h < 24; h++) strip.append(el("i", "t" + tierOfMinute(h * 60 + 30, bands())));
  for (const [kind, min] of marks) { const t = el("u", "sunmk " + kind); t.style.left = (min / 14.4) + "%"; strip.append(t); }
  const m = minuteOfDay(tz, startMs), box = el("b", "rmeet");
  box.style.left = (m / 14.4) + "%"; box.style.width = (Math.min(durMin, 1440 - m) / 14.4) + "%";
  strip.append(box);
  return strip;
}
const offsetShort = u => (u === "UTC" ? "±0" : u.replace("UTC", ""));
/** One zone as a small card: its name and offset, the meeting time in it, and where that falls in its day. */
function tile(r, label, startMs) {
  const w = windowScore([r.tz], startMs, state.durMin, bands()).worst, li = el("li", "tile");
  const top = el("div", "tt"); top.append(el("b", "", r.abbr), el("i", "", offsetShort(r.utc)), el("span", "", label));
  const mid = el("div", "tm2"), dot = el("span", "tdot t" + w); dot.title = TIER_WORDS[w]; dot.append(icon(moodOf(w)));
  mid.append(dot, el("span", "", r.time)); if (r.shift) mid.append(el("em", "dd", r.shift < 0 ? "−1d" : "+1d"));
  li.title = `${r.long} (${r.utc}): ${TIER_WORDS[w]}${r.dst ? ", daylight time" : ""}`;
  li.append(top, mid, ribbon(r.tz, startMs, state.durMin));
  return li;
}
function sunLine(tz, pt, startMs) {
  const p = partsAt(tz, startMs), ds = zonedMidnight(tz, p.y, p.mo, p.d), st = sunTimes(pt.lat, pt.lon, ds);
  if (st.rise == null && st.set == null) return { text: st.up ? "Sun up all day" : "No sunrise today", marks: [] };
  return {
    rise: st.rise != null ? clock(tz, st.rise) : "", set: st.set != null ? clock(tz, st.set) : "", approx: pt.approx,
    marks: [st.rise != null && ["rise", minuteOfDay(tz, st.rise)], st.set != null && ["set", minuteOfDay(tz, st.set)]].filter(Boolean),
  };
}
/** The marker on a card's day bar can be slid (mouse, finger or arrow keys): the meeting moves so that this place's clock reads where the marker is.
 *  The whole card is drawn again as it moves, so the listeners are on the document and the bar is found again by its place. */
let sheetDrag = null, sheetShown = null;
function makeSlidable(strip, tz, idx) {
  strip.classList.add("slide"); strip.tabIndex = 0; strip.setAttribute("role", "slider");
  strip.setAttribute("aria-label", `Meeting time in ${state.places[idx] ? state.places[idx].name : "this place"}: slide, or use the arrow keys`);
  strip.setAttribute("aria-valuemin", "0"); strip.setAttribute("aria-valuemax", "1410"); strip.setAttribute("aria-valuenow", String(minuteOfDay(tz, state.startMs)));
  const stepMin = STEP / 60000;
  const moveTo = m => {                                        // m: the minute of this place's day where the meeting should start
    const c = Math.max(0, Math.min(1440 - stepMin, Math.round(m / stepMin) * stepMin));
    if (c === minuteOfDay(tz, state.startMs)) return;
    const pr = partsAt(tz, state.startMs);
    if (!sheetPending) sheetPending = { before: dayStart() };   // the board is redrawn once per frame, not once per pointer event
    state.live = false; syncLive();
    state.startMs = zonedMidnight(tz, pr.y, pr.mo, pr.d) + c * 60000;
    refreshSheet(idx, true);
  };
  strip.addEventListener("pointerdown", e => {
    e.preventDefault(); const r = strip.getBoundingClientRect();
    sheetDrag = { idx, left: r.left, width: r.width, tz };
    const dlg = $("sheet"), dr = dlg.getBoundingClientRect();      // while sliding the card keeps its place: it does not re-centre as the text under the bar changes
    dlg.style.top = dr.top + "px"; dlg.style.bottom = "auto"; dlg.style.marginTop = "0";
    moveTo((e.clientX - r.left) / r.width * 1440 - state.durMin / 2);
  });
  strip.addEventListener("keydown", e => {
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0; if (!d) return;
    e.preventDefault(); moveTo(minuteOfDay(tz, state.startMs) + d * stepMin * (e.shiftKey ? 2 : 1));
  });
  sheetDrag && sheetDrag.idx === idx && (sheetDrag.moveTo = moveTo);
  strip._moveTo = moveTo;
}
let sheetRaf = 0, sheetPending = null;
function refreshSheet(idx, refocus) {
  if (sheetRaf) return;
  sheetRaf = requestAnimationFrame(() => {
    sheetRaf = 0; const body = $("sheet-body"), dlg = $("sheet"), y = body.scrollTop, yd = dlg.scrollTop, pend = sheetPending; sheetPending = null;
    if (pend) { if (computeWin() !== pend.before) renderBoard(); else renderMeet(); }
    openSheet(idx); body.scrollTop = y; dlg.scrollTop = yd;
    if (refocus && !sheetDrag) { const st = body.querySelector(".rstrip.slide"); st && st.focus({ preventScroll: true }); }
  });
}
document.addEventListener("pointermove", e => {
  if (!sheetDrag) return;
  const st = $("sheet-body").querySelector(".rstrip.slide"); if (!st || !st._moveTo) return;
  st._moveTo((e.clientX - sheetDrag.left) / sheetDrag.width * 1440 - state.durMin / 2);
});
const endDrag = () => { if (!sheetDrag) return; sheetDrag = null; const dlg = $("sheet"); dlg.style.top = dlg.style.bottom = dlg.style.marginTop = ""; const st = $("sheet-body").querySelector(".rstrip.slide"); st && st.focus({ preventScroll: true }); };
document.addEventListener("pointerup", endDrag); document.addEventListener("pointercancel", endDrag);
/** One small line for a place's holidays, for the card it has among the other places: a holiday on the meeting day, then the next two. Nothing when its country has no list. */
function holidayLine(q, startMs) {
  const doc = holDocs.get(ccOf(q)); if (!doc) return null;
  const idx = state.places.indexOf(q), now = idx >= 0 ? holidayFor(idx, startMs) : null, rg = regionFor(q);
  const nx = nextHolidays(doc, q.timeZone, startMs + 86400000, now ? 2 : 3, rg);
  if (!now && !nx.length) return null;
  const day = ds => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(Date.parse(ds + "T12:00:00Z"));
  const n = el("p", "thol" + (now ? " now" : ""));
  if (now) n.append(el("b", "", holWords(now) + ": "), document.createTextNode(now.name + (nx.length ? " \u00b7 " : "")));
  else n.append(el("b", "", "Next: "));
  n.append(document.createTextNode(nx.map(h => `${day(h.date)} ${h.name}${h.level === "m" ? " (most regions)" : ""}`).join(" \u00b7 ")));
  return n;
}
function openSheet(i) {
  const p = state.places[i];
  if (!p || state.startMs == null) return;
  const startMs = state.startMs, endMs = startMs + state.durMin * 60000, sh = sheetFor(p, state.places, startMs, endMs), seq = ++sheetSeq;
  const code = (p.country || p.wording || "").toUpperCase(), body = $("sheet-body"), flag = $("sheet-flag"), tz = p.timeZone;
  const again = sheetShown === p.name + "|" + code && $("sheet").open;       // the same card drawn again (sliding): its flag and heading stay as they are
  sheetShown = p.name + "|" + code;
  $("sheet-title").textContent = p.name;
  if (!again) { $("sheet-country").textContent = countryName(code); flag.hidden = true; flag.removeAttribute("src"); $("sheet-more").hidden = true; }
  body.replaceChildren();

  // One card for this place: its time, how that hour is for them, the sun, and their whole day with the meeting in it.
  const w = windowScore([tz], startMs, state.durMin, bands()).worst, m = minuteOfDay(tz, startMs), rel = relation(tz, anchor(), state.places[0].name, startMs);
  const hero = el("section", "hero w" + w), top = el("div", "htop"), big = el("div", "hbig");
  big.append(el("b", "", `${sh.own.time} ${sh.own.abbr}`), el("span", "", `${sh.own.day} · ${sh.own.utc}${sh.own.dst ? " · daylight time" : ""}${i > 0 ? " · " + rel.text : ""}`));
  { const dsh = i > 0 ? dayShift(tz, anchor(), startMs) : 0; if (dsh) big.lastChild.append(" ", dayChip(dsh)); else if (i > 0) { const sp = dayChip(-1); sp.style.visibility = "hidden"; sp.removeAttribute("title"); sp.setAttribute("aria-hidden", "true"); big.lastChild.append(" ", sp); } }   // the chip's room is kept, so sliding does not make the card jump
  const badge = el("span", "badge t" + w); badge.append(icon(moodOf(w)), document.createTextNode(TIER_WORDS[w]));
  top.append(big, badge); hero.append(top);
  const pt = pinPoint(p, seed), sunInfo = pt ? sunLine(tz, pt, startMs) : null;
  const rb = ribbon(tz, startMs, state.durMin, sunInfo ? sunInfo.marks : []);
  makeSlidable(rb, tz, i); hero.append(rb);
  const mk = el("div", "rmarks"); mk.setAttribute("aria-label", "Typical school drop-off, pick-up, dinner and bedtime hours");
  for (const m of DAY_MARKS) {
    const b = el("span", "rmk " + m.id); b.style.left = (m.from / 14.4) + "%"; b.style.width = ((m.to - m.from) / 14.4) + "%";
    b.title = `${m.label}, typically (a guide to the hour, not a fact about anyone)`; b.append(icon(m.icon), el("em", "", m.label.replace("School ", "").replace("Kids' ", ""))); mk.append(b);
  }
  hero.append(mk);
  const foot = el("div", "hfoot"), ticks = el("span", "hticks", "00 · 06 · 12 · 18 · 24"); foot.append(ticks);
  if (sunInfo && sunInfo.rise !== undefined) { const s = el("span", "hsun"); s.title = sunInfo.approx ? "For the largest place in this time zone" : "Sunrise and sunset";
    s.append(icon("sunrise"), document.createTextNode(` ${sunInfo.rise}   `), icon("sunset"), document.createTextNode(` ${sunInfo.set}${sunInfo.approx ? " ≈" : ""}`)); foot.append(s); }
  else if (sunInfo) foot.append(el("span", "hsun", sunInfo.text));
  hero.append(foot);
  {
    const doc = holDocs.get(ccOf(p)), now = holidayFor(i, startMs);
    const rg = regionFor(p);
    if (now) { const n = el("p", "hnote"); n.append(el("b", "", holWords(now) + ": "), document.createTextNode(now.name)); hero.append(n); }
    const nx = nextHolidays(doc, tz, startMs + 86400000, 3, rg);
    if (nx.length) {
      const n = el("p", "hnote"), day = ds => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(Date.parse(ds + "T12:00:00Z"));
      n.append(el("b", "", "Next holidays: "), document.createTextNode(nx.map(h => `${day(h.date)} ${h.name}${h.level === "m" ? " (most regions)" : ""}`).join(" · ")));
      hero.append(n);
    } else if (!doc) hero.append(el("p", "hnote", "Public holidays for this country are not listed yet."));
    // holidays differ by state or province here: say which one was used, and how sure that is
    if (doc && rg && !isElsewhere(rg)) {
      const how = rg.approx ? ", the region of the biggest city in this time zone (the map's location button makes it exact)" : rg.km < 5 ? "" : `, the region of its nearest city (${rg.km} km away)`;
      hero.append(el("p", "hnote hreg", `Holidays shown for ${rg.name}${how}${rg.border ? `; close to the border with ${rg.border}, whose holidays can differ` : ""}.`));
    }
    else if (doc && rg && isElsewhere(rg)) hero.append(el("p", "hnote hreg", "Only some regions of this country have holidays of their own; this one does not."));
    // other sites' holiday calendars for this country, as plain links (nothing is sent to them)
    { const ls = holidayLinks(ccOf(p), partsAt(tz, startMs).y);
      if (ls.length) {
        const n = el("p", "hnote hlinks"); n.append(el("b", "", "More calendars: "));
        ls.forEach((l, k) => { if (k) n.append(document.createTextNode(" · ")); const a = el("a", "", l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = `${l.label} opens in a new tab`; n.append(a); });
        hero.append(n);
      } }
    // the Australian Government's travel advice for this country (Smartraveller), as a level, how new it is and a link
    { const a = advisoryFor(ccOf(p));
      if (a) {
        const n = el("p", "hnote hadv"), lv = el("b", "adv-lv a" + a.level, a.words), ds = daysSince(a.changed), dt = a.changed && new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(Date.parse(a.changed + "T12:00:00Z"));
        n.append(el("b", "", "Travel advice, Australian Government: "), lv, document.createTextNode(" (overall)"));
        if (a.top > a.level) n.append(document.createTextNode(`; ${a.topWords.toLowerCase()} applies to some areas`));
        if (dt) n.append(document.createTextNode(` \u00b7 updated ${dt}${ds !== null && ds <= 14 ? " (recent)" : ""}`));
        n.append(document.createTextNode(" \u00b7 ")); const l = el("a", "", "Smartraveller"); l.href = a.url; l.target = "_blank"; l.rel = "noopener noreferrer"; l.title = "Smartraveller opens in a new tab"; n.append(l);
        hero.append(n);
      } }
    // school holidays: the break going on at the meeting time, else the next one (about 30 countries are listed; any other is "not listed", never "no break")
    const sdoc = schoolDocs.get(code), here = schoolFor(i, startMs), dayS = ds => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(Date.parse(ds + "T12:00:00Z"));
    if (here) { const n = el("p", "hnote"); n.append(el("b", "", SCHOOL_WORDS[here.level] + ": "), document.createTextNode(`${here.name}, until ${dayS(here.to)}`)); hero.append(n); }
    else if (sdoc && Array.isArray(sdoc.spans)) {
      const pr = partsAt(tz, startMs), today = `${pr.y}-${String(pr.mo).padStart(2, "0")}-${String(pr.d).padStart(2, "0")}`, nx2 = sdoc.spans.find(x => x[0] > today);
      if (nx2) { const n = el("p", "hnote"); n.append(el("b", "", "Next school holidays: "), document.createTextNode(`${nx2[3]}, ${dayS(nx2[0])} to ${dayS(nx2[1])}${nx2[2] === "m" ? " (most regions)" : nx2[2] === "r" ? " (some regions)" : ""}`)); hero.append(n); }
      else hero.append(el("p", "hnote", "No later school holidays are listed for this country yet (the source has not published the next school year). That is not a sign there are none."));
    } else if (!sdoc) hero.append(el("p", "hnote", "School holidays for this country are not listed yet."));
  }
  { const wn = weatherFor(p, Date.now()), wm = weatherFor(p, startMs);
    if (wn || wm) {
      const n = el("p", "hnote wxnow"), part = (label, x) => { const sp = el("span", "wxp"), ic = el("i"); ic.append(icon(x.icon)); sp.append(ic, el("b", "", label + " "), document.createTextNode(weatherWords(x))); return sp; };
      if (wn) n.append(part("Now there:", wn));
      if (wm) n.append(part(`At ${clock(tz, startMs)}:`, wm));
      n.title = "Hourly forecast from Open-Meteo"; hero.append(n);
    } }
  { const gr = greetingsFor(p);                                // a few polite words in a language spoken there
    if (gr.length) {
      const g = el("div", "greet"); g.append(el("b", "", "A few words"));
      for (const x of gr) { const row = el("p", "gl"); row.append(el("span", "gn", x.lang), el("span", "", `hello, ${x.hello}`), el("span", "", `goodbye, ${x.goodbye}`), el("span", "", `thank you, ${x.thanks}`)); g.append(row); }
      hero.append(g);
    } }
  if (sh.own.ambiguous) hero.append(el("p", "hamb", `${sh.own.abbr} also means ${sh.own.ambiguous}: add the UTC offset when you say it.`));

  body.append(hero);

  const all = el("ul", "tiles");
  const otherPlaces = state.places.filter(q => q !== p && q.timeZone !== tz);              // the same places, in the same order, as sh.others
  all.append(...sh.others.map((r, k) => { const t = tile(r, r.label, startMs); t.classList.add("who2"); const hl = otherPlaces[k] && holidayLine(otherPlaces[k], startMs); if (hl) t.append(hl); return t; }));   // only the places that were added, not every common zone
  const key = el("p", "fine rkey");
  for (const t of [0, 1, 2, 3]) { const sw = el("span", "rki"), c = el("i", "rkd t" + t); sw.append(c, document.createTextNode(TIER_WORDS[t])); key.append(sw); }
  all.hidden = key.hidden = !sh.others.length; body.append(all, key);
  { const card = el("section", "calcard"), hd = el("div", "calcardhd"), more = el("button", "ghost calall", "30 days"); more.type = "button"; more.addEventListener("click", () => { $("sheet").close(); openCalendar(); });
    const m = calModel(7); hd.append(el("h3", "", "Next 7 days"), more); card.append(hd, weekGrid(m, p), calLegend(m, true), weekNote(m), calDetail(m, card)); body.insertBefore(card, all); }

  // In the news: one or two headlines for this place, filled in when they arrive. No headlines, no section.
  const news = el("section", "news"); news.hidden = true; body.insertBefore(news, all);
  fetchHeadlines({ name: p.name, countryCode: code }, { apiBase: API_BASE }).then(items => {
    if (seq !== sheetSeq || !items.length) return;
    const ul = el("ul", "nlist");
    for (const it of items) {
      const li = el("li"), a = el("a", "", it.title); a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer";
      li.append(a, el("span", "nsrc", [it.section ? `${it.source} · ${it.section}` : it.source, ago(it.published)].filter(Boolean).join(" · ")));
      ul.append(li);
    }
    const h = el("h3"); h.append(icon("news"), document.createTextNode(" In the news"));
    news.replaceChildren(h, ul, el("p", "fine", "Headlines from the Guardian, matched on the place's name (it may be a namesake)."));
    news.hidden = false;
  });
  if (!$("sheet").open) $("sheet").showModal();

  loadFlagDoc(code).then(doc => {
    if (seq !== sheetSeq || !doc) return;
    const era = presentFlag(doc);
    if (doc.name) $("sheet-country").textContent = doc.name;
    if (era) { flag.src = svgDataUrl(era.art); flag.alt = "Flag of " + (doc.name || countryName(code)); flag.hidden = false; }
    if (typeof doc.page === "string" && doc.page.startsWith("https://recordatlas.org/")) { $("sheet-more").href = doc.page; $("sheet-more").hidden = false; }
  });
}
$("sheet").addEventListener("close", () => { sheetShown = null; });
$("sheet-close").addEventListener("click", () => $("sheet").close());
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) $("sheet").close(); });   // a click on the backdrop

/* ---------- the meeting: frame, per-place clocks, share link ---------- */
/** The meeting's time label sits over the hour labels on the axis; any hour label it would cover is hidden for now. */
function dodgeAxis(meet) {
  const lbl = meet.querySelector(".lbl"), axis = meet.parentElement && meet.parentElement.querySelector(".axis"); if (!lbl || !axis) return;
  const a = lbl.getBoundingClientRect();
  axis.querySelectorAll("span").forEach(sp => {
    sp.style.visibility = "";
    const r = document.createRange(); r.selectNodeContents(sp); const b = r.getBoundingClientRect();
    if (b.width && b.right > a.left - 6 && b.left < a.right + 6 && b.bottom > a.top && b.top < a.bottom) sp.style.visibility = "hidden";
  });
}
/** "A reasonable request is to shorten the meeting": when this meeting runs into someone's night (Reasonable) or their drop-off, pick-up, dinner or
 *  bedtime (Kind), and a shorter length from the Length list would clear it, say so, with a button. A weekend or holiday cannot be fixed this way. */
function renderShorten() {
  const box = $("shortnote"); if (!box) return;
  box.hidden = true;
  if (!state.places.length || state.startMs == null || filterMode === "all") return;
  const problem = dur => {
    for (const p of state.places) {
      if (windowScore([p.timeZone], state.startMs, dur, bands()).worst > 1) return { p, word: "the night" };
      if (filterMode === "kind") { const r = offBounds(p, state.startMs, dur); if (r && r !== "weekend" && r !== "holiday") return { p, word: KIND_WORDS[r] }; }
    }
    return null;
  };
  const now = problem(state.durMin); if (!now) return;
  const lengths = [...$("dur").options].map(o => +o.value).filter(v => v < state.durMin).sort((a, b) => b - a), fit = lengths.find(v => !problem(v));
  if (!fit) return;
  const lab = [...$("dur").options].find(o => +o.value === fit).textContent;
  const msg = el("span", "", `Runs into ${now.word} in ${now.p.name}. A reasonable request: shorten the meeting to ${lab} and it clears everyone. `);
  const btn = el("button", "tbtn", `Shorten to ${lab}`); btn.type = "button";
  btn.addEventListener("click", () => { $("dur").value = String(fit); state.durMin = fit; renderMeet(); });
  box.replaceChildren(msg, btn); box.hidden = false;
}
function renderMeet() {
  ensureHolidays(); ensureFlags(); ensureAdvisories(); ensureNews(); ensureWeather(); renderNewsAll();
  syncMap(); queueSaveLast(); renderShorten();
  if (!state.places.length) { $("when").replaceChildren(); $("best").replaceChildren(); return; }
  const ds = dayStart(), i = slotIndex(), tz0 = anchor(), startMs = state.startMs, endMs = startMs + state.durMin * 60000;
  const meet = $("meet");
  if (meet) {
    const w = Math.max(visCount(i, i + state.durMin / 30), 1);
    meet.style.left = (Math.max(SM.pos[i], 0) / SM.n * 100) + "%"; meet.style.width = (w / SM.n * 100) + "%"; meet.style.visibility = SM.pos[i] >= 0 ? "" : "hidden";
    const firstRow = meet.parentElement.querySelector(".track:not(.every)"), off = firstRow ? firstRow.offsetTop : 0;
    meet.style.top = (off - 5) + "px"; meet.style.setProperty("--up", off + "px");      // the frame starts at the first place's row, not at the Everyone bar
    meet.setAttribute("aria-valuenow", String(i));
    meet.setAttribute("aria-valuetext", `${fmtDay(tz0, startMs)} ${clock(tz0, startMs)} to ${clock(tz0, endMs)} in ${state.places[0].name}`);
    meet.querySelector(".lbl").textContent = `${clock(tz0, startMs)}–${clock(tz0, endMs)}`;
    dodgeAxis(meet);
  }
  renderVMeet();
  document.querySelectorAll(".who:not(.every)").forEach(w => {
    const idx = +w.dataset.i, p = state.places[idx], lt = w.querySelector(".lt");
    let inp = lt.querySelector("input");
    if (!inp) {                                              // type a time in any row and every place follows: that is the converter
      inp = el("input", "lti"); inp.type = "time"; inp.setAttribute("aria-label", `Time in ${p.name}. Type a time to see it everywhere`);
      inp.addEventListener("change", () => { if (!inp.value) return; const [h, m] = inp.value.split(":").map(Number); setLocalTime(state.places[idx].timeZone, h, m); });
      lt.append(inp, el("span", "ltx"));
    }
    if (document.activeElement !== inp) inp.value = clock(p.timeZone, startMs);
    { const want = flagUrls.get(ccOf(p)) || "", have = lt.querySelector(".mflag");
      if (want && (!have || have.src !== want)) { if (have) have.remove(); const f = miniFlag(p); if (f) lt.prepend(f); } else if (!want && have) have.remove(); }
    const rel = idx ? relation(p.timeZone, tz0, state.places[0].name, startMs).text : "your reference clock";
    const ltx = lt.querySelector(".ltx"), rsh = idx ? dayShift(p.timeZone, tz0, startMs) : 0;
    ltx.textContent = zlabel(p.timeZone, cc(p), startMs);
    if (rsh) {     // every place shows "zone · weekday date"; when that is another day than the first place, the date itself is the chip
      const c = dayChip(rsh, true); c.textContent = fmtDay(p.timeZone, startMs); c.title = `${rsh > 0 ? "Already the next day" : "Still the day before"} there, counting from your first place (${rsh > 0 ? "+" : "−"}${Math.abs(rsh)} day)`;
      ltx.append(" · ", c);
    } else ltx.append(el("span", "dt", " · " + fmtDay(p.timeZone, startMs)));
    lt.title = `${p.name}: ${rel}`;
    const nm = w.querySelector(".nm"); let tag = nm.querySelector(".hol");
    const wx = weatherFor(p, startMs); let wxe = lt.querySelector(".wx");
    if (wx) {
      if (!wxe) { wxe = el("span", "wx"); wxe.append(el("i"), el("b")); lt.append(wxe); }
      const pt = pinPoint(p, seed), want = "wx-" + wx.icon;
      if (wxe.dataset.ic !== wx.icon) { wxe.dataset.ic = wx.icon; wxe.querySelector("i").replaceChildren(icon(wx.icon)); }
      wxe.querySelector("b").textContent = `${wx.temp}°`; wxe.classList.toggle("wet", wx.pop != null && wx.pop >= 50 || wx.icon === "rain" || wx.icon === "storm");
      wxe.title = `${weatherWords(wx)} at ${clock(p.timeZone, wx.hourMs)} there${pt && pt.approx ? " (near the middle of its zone, not this exact spot)" : ""}. Forecast: Open-Meteo`;
    } else if (wxe) wxe.remove();
    let nw = nm.querySelector(".nw"); const hasNews = newsFor(p).length > 0;
    if (hasNews && !nw) { nw = el("span", "nw"); nw.append(icon("news")); nw.title = "There are headlines for this place: open its card"; nm.append(nw); }
    else if (!hasNews && nw) nw.remove(); const h = holidayFor(idx, startMs);
    if (h) { if (!tag) { tag = el("span", "hol"); tag.append(icon("holiday")); nm.append(tag); } tag.title = `${h.name}: ${holWords(h)}`; tag.className = "hol " + h.level; }
    else if (tag) tag.remove();
    const sc = schoolFor(idx, startMs); let st = nm.querySelector(".sch");
    if (sc) { if (!st) { st = el("span", "sch"); st.append(icon("school")); nm.append(st); } st.title = `${sc.name}: ${SCHOOL_WORDS[sc.level]}`; st.dataset.l = sc.level; }
    else if (st) st.remove();
  });

  const msg = narrativeFor(state.places, startMs, endMs, state.durMin, { holiday: i => { const h = holidayFor(i, startMs); return h && h.level === "n" ? h : null; }, school: i => schoolFor(i, startMs) });
  const hi = greetingsText(state.places);
  $("msg").textContent = msg + (hi ? "\n\n" + hi : "") + "\n\nAll the times on one page: " + location.href;
  renderHowto(startMs);
  renderBest(ds);
  $("day").value = `${dayParts().y}-${pad(dayParts().mo)}-${pad(dayParts().d)}`;
  $("dur").value = String(state.durMin);
  try { history.replaceState(null, "", "#" + encode(state)); } catch { /* sandboxed frame */ }
}

/** What the sky is doing for someone at this local minute. */
function skyIcon(m) {
  if (m < 300 || m >= 1320) return "moon";
  if (m < 480) return "sunrise";
  if (m < 1020) return "sun";
  if (m < 1200) return "sunset";
  return "moon";
}
/* ---------- why a start earned its number: a card on hover or focus (a tap on a touch screen, which also picks the start) ---------- */
let whyEl = null, whyTimer = 0;
function hideWhy() { clearTimeout(whyTimer); if (whyEl) { whyEl.remove(); whyEl = null; } }
function whyContent(b, best) {
  const zs = zones(), tz0 = anchor(), dur = state.durMin, endMs = b.startMs + dur * 60000;
  const rows = state.places.map(p => ({ name: p.name, tz: p.timeZone, tier: windowScore([p.timeZone], b.startMs, dur, bands()).worst }));
  const above = best.find(x => x.rank === b.rank - 1);
  const prev = above && { ...above, outside: state.places.filter(p => windowScore([p.timeZone], above.startMs, dur, bands()).worst > 0).length };
  const w = whyRank(b, prev, rows, { durMin: dur, tied: best.some(x => x !== b && x.rank === b.rank) });
  const card = el("div", "whycard"); card.setAttribute("role", "tooltip");
  card.append(el("div", "wh", `${w.headline}: ${fmtDay(tz0, b.startMs)}, ${clock(tz0, b.startMs)} to ${clock(tz0, endMs)} ${state.places[0].name} time`));
  const ul = el("ul", "wp");
  for (const r of rows) {
    const li = el("li", "t" + r.tier), sh = dayShift(r.tz, tz0, b.startMs), dot = el("i", "rkd t" + r.tier);
    li.append(dot, el("span", "wn", r.name), el("span", "wc", clock(r.tz, b.startMs) + (sh ? (sh > 0 ? " +" : " ") + sh + "d" : "")), el("span", "wt", TIER_WORDS[r.tier]));
    ul.append(li);
  }
  card.append(ul);
  for (const t of w.because) card.append(el("p", "wb", t));
  return { card, text: `${w.headline}: ${clock(tz0, b.startMs)} ${state.places[0].name} time. ${w.because.join(" ")}` };
}
function showWhy(btn, b, best, hold) {
  hideWhy();
  const { card } = whyContent(b, best); document.body.append(card); whyEl = card;
  const r = btn.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight, vw = document.documentElement.clientWidth;
  const left = Math.max(12, Math.min(vw - cw - 12, r.left + r.width / 2 - cw / 2)), room = r.top - ch - 10;
  card.style.left = left + "px"; card.style.top = (room >= 8 ? room : r.bottom + 10) + "px";
  if (hold) whyTimer = setTimeout(hideWhy, hold);
}
function attachWhy(btn, b, best) {
  const text = whyContent(b, best).text; btn.setAttribute("aria-label", text);
  btn.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") showWhy(btn, b, best); });
  btn.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hideWhy(); });
  btn.addEventListener("focus", () => showWhy(btn, b, best)); btn.addEventListener("blur", hideWhy);
  btn.addEventListener("click", e => { if (TOUCHY.matches || e.pointerType === "touch") showWhy(btn, b, best, 8000); });
}
document.addEventListener("pointerdown", e => { if (whyEl && !e.target.closest?.(".opt")) hideWhy(); }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") hideWhy(); });
addEventListener("scroll", hideWhy, true);

const VERDICT = ["Everyone in working hours", "Everyone awake; someone early or in the evening", "Someone is up very early or late", "Someone is asleep"];

/** What ranks the starts: the day's bands. */
const bestOpts = () => {
  const from = Math.ceil(Date.now() / STEP) * STEP;                  // only starts from the next half hour on are offered as best times
  return { bands: bands(), conflicts: () => 0, notBefore: from, notAfter: Math.max(from, dayStart()) + PERIODS[bestPeriod].ms, slots: SLOTS };   // ... and only within the period chosen (counted from a later day when the board is on one)
};
const rankedOpts = () => ({ ...bestOpts(), maxRank: 3 });

/** The "Everyone" row: each half hour coloured by how kind a meeting starting then is to the worst-placed person. The best starts are
 *  numbered 1, 2, 3 on the strip; the label says how the chosen time is for everyone, and one button jumps to the best time and then
 *  steps to the next best. Tap or drag anywhere on the strip to move the meeting by hand. */
/** The best stretches of the day, shaded straight down through every row: runs of starts that are as good as the day gets, from the
 *  first of them to the end of the last meeting that fits. Nothing is shaded when even the best start is poor. */
function drawBands(everyTrack, ds, zs, tz0) {
  const tracks = everyTrack.parentElement; if (!tracks) return;
  tracks.querySelectorAll(".bestband").forEach(n => n.remove());
  const worst = [];
  const nb = bestOpts().notBefore;
  for (let i = 0; i < SLOTS; i++) worst.push(ds + i * STEP < nb ? 9 : windowScore(zs, ds + i * STEP, state.durMin, bands()).worst);   // past starts are not shaded as best
  const tier = Math.min(...worst);
  if (tier > 2) return;                                  // even the best start has someone asleep: nothing to shade
  const lenSlots = Math.ceil(state.durMin * 60000 / STEP), top = everyTrack.offsetTop;
  for (let i = 0; i < SLOTS; i++) {
    if (worst[i] !== tier || SM.pos[i] < 0) continue;
    let j = i; while (j + 1 < SLOTS && worst[j + 1] === tier && SM.pos[j + 1] >= 0) j++;
    const end = Math.min(SLOTS, j + lenSlots), b = el("div", "bestband t" + tier);
    b.style.left = (SM.pos[i] / SM.n * 100) + "%"; b.style.width = (visCount(i, end) / SM.n * 100) + "%"; b.style.top = top + "px";
    b.title = `${tier === 2 ? "Least bad for everyone" : "Best for everyone"}: ${clock(tz0, ds + i * STEP)} to ${clock(tz0, ds + end * STEP)} ${state.places[0].name} time (${VERDICT[tier]})`;
    tracks.append(b); i = j;
  }
}
/** A light line in the gap under every row but the last, across the names and the timeline alike, so each place reads as one row. */
function drawDividers(everyTrack) {
  const tracks = everyTrack.parentElement; if (!tracks) return;
  tracks.querySelectorAll(".rdiv").forEach(n => n.remove());
  const rows = [...tracks.children].filter(n => n.classList.contains("track"));
  rows.slice(0, -1).forEach(r => { const d = el("div", "rdiv"); d.style.top = (r.offsetTop + r.offsetHeight + 4) + "px"; tracks.append(d); });
}
function renderBest(ds) {
  const name = $("everyName"), track = $("everyTrack"); if (!name || !track) return;
  name.replaceChildren(); track.replaceChildren();
  const zs = zones(), tz0 = anchor(), opts = bestOpts();
  const best = rankedStarts(zs, ds, state.durMin, { ...opts, maxRank: 3 }).filter(b => SM.pos[b.i] >= 0);
  track.style.gridTemplateColumns = `repeat(${SM.n},minmax(0,1fr))`;
  for (const i of SM.list) {
    const startMs = ds + i * STEP, t = hourTier(ds, i);
    const c = el("div", "cell t" + t); if (i > 0 && SM.pos[i] > 0 && SM.pos[i - 1] < 0) c.classList.add("gap");
    c.title = `${clock(tz0, startMs)} ${state.places[0].name}: ${VERDICT[t]}`;
    track.append(c);
  }
  drawBands(track, ds, zs, tz0); drawDividers(track);
  const optBtn = (b, r, onTrack) => {
    const sc = windowScore(zs, b.startMs, state.durMin, bands()), on = b.startMs === state.startMs, btn = el("button", "opt t" + sc.worst + (on ? " on" : "") + (onTrack ? " mk" : "")); btn.type = "button";
    btn.append(el("b", "", String(b.rank)), el("span", "", clock(tz0, b.startMs)));
    attachWhy(btn, b, best); btn.setAttribute("aria-pressed", String(on));
    btn.addEventListener("pointerdown", e => e.stopPropagation());       // a click on it picks the start; it must not begin dragging the frame
    btn.addEventListener("click", e => { e.stopPropagation(); setSlot(b.i); centerMeet(); });
    return btn;
  };
  best.forEach((b, r) => { const m = optBtn(b, r, true); m.style.left = ((SM.pos[b.i] + visCount(b.i, b.i + state.durMin / 30) / 2) / SM.n * 100) + "%"; track.append(m); });   // the same squares, centred on where the meeting frame sits when that option is chosen
  // The best starts are the numbered squares on the row itself; the label keeps only its name (and says so when there is no good start).
  name.append(el("div", "nm", "Everyone"));
  if (!best.length) name.append(el("div", "ev w3", "No good start today"));
}

function renderHowto(ms) {
  const box = $("howto"); box.replaceChildren();
  const add = (...t) => { const p = el("p"); p.append(...t); box.append(p); };
  const [a, b] = state.places;
  add(el("b", "", "UTC"), " is the world's reference clock. Every place's time is UTC plus or minus some hours, so ", el("b", "", "UTC+10"), " means ten hours ahead of it. ", el("b", "", "GMT"), " is the same clock for everyday use; it is also the British winter name.");
  add(el("b", "", "Standard and daylight time. "), "Where clocks change, the name changes too (EST in winter, EDT in summer; CET, then CEST) and the offset moves by an hour. The list above uses the date you picked, so it is right for that day.");
  if (a && b) {
    const na = zoneNames(a.timeZone, a.country, ms), nb = zoneNames(b.timeZone, b.country, ms), gap = (nb.offsetMin - na.offsetMin) / 60;
    add(el("b", "", "How it converts. "), `${a.name} is ${na.utc} and ${b.name} is ${nb.utc}. The gap is ${gap === 0 ? "nothing" : Math.abs(gap) + " hours"}` + (gap ? `, so ${gap > 0 ? "add" : "take"} ${Math.abs(gap)} h ${gap > 0 ? "to" : "from"} ${a.name}'s time to get ${b.name}'s (the date can change too).` : "."));
  } else add(el("b", "", "How it converts. "), "Add a second place and the exact sum appears here. Subtract one place's UTC offset from the other's and that is the gap.");
  const seen = [...new Set(state.places.map(p => zoneNames(p.timeZone, cc(p), ms).abbr))].filter(x => AMBIGUOUS[x]);
  if (seen.length) add(el("b", "", "Careful with these. "), seen.map(x => `${x} can mean ${AMBIGUOUS[x]}`).join("; ") + ". That is why each line also shows the UTC offset: the offset cannot be misread.");
  add(el("span", "fine", "Zones are where each place is today. Names come from your browser's time zone database."));
}

/* ---------- places ---------- */
function addPlace(p) {
  if (state.places.length >= MAX_PLACES) { setSource(`That is ${MAX_PLACES} places, the most a link can hold.`); return; }
  const same = state.places.some(q => q.timeZone === p.timeZone && q.name === p.name && (q.country || "") === (p.country || ""));
  if (same) return;
  const first = !state.places.length;
  state.places.push({ name: p.name, country: p.country || "", timeZone: p.timeZone, lat: p.lat ?? null, lon: p.lon ?? null });
  if (first || state.startMs == null) chooseStart();
  renderBoard();
}
/* the Copy button: the message, the link and the calendar file live in a popup instead of on the page */
$("copybtn").addEventListener("click", () => { const d = $("copydlg"); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); });
$("copy-close").addEventListener("click", () => $("copydlg").close());
$("copydlg").addEventListener("click", e => { if (e.target === $("copydlg")) $("copydlg").close(); });
/* the Save button: saved groups live in a popup instead of on the page */
$("clocksbtn").addEventListener("click", () => openClocks());
$("savebtn").addEventListener("click", () => { const d = $("groupsdlg"); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); $("groupname").focus(); });
$("groups-close").addEventListener("click", () => $("groupsdlg").close());
$("groupsdlg").addEventListener("click", e => { if (e.target === $("groupsdlg")) $("groupsdlg").close(); });
/* The holiday calendar: the next 30 days for every place, each day a working day (green), a weekend day (red) or a public holiday (dark), and a first
 * row for everyone together. It is a card in each place's sheet and a dialog (menu), both from the same model. The days are the calendar days that start at the
 * board's date in the first place's zone; each place says what that date is for it. A gap marks each week start (the first place's week), a bar each month. */
const CAL_DAYS = 30, CAL_KIND_WORDS = { work: "working day", weekend: "weekend", holiday: "public holiday", some: "holiday in some regions" };
const dayFmt = c => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(Date.UTC(c.y, c.mo - 1, c.d));
const monthFmt = c => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" }).format(Date.UTC(c.y, c.mo - 1, c.d));
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The first weekday of the week where the first place is (a JS weekday, 0 Sunday), from the browser's calendar data; Monday where it does not say. */
function weekStartOf() {
  const c = state.places[0] ? ccOf(state.places[0]) : "";
  try { if (/^[A-Z]{2}$/.test(c)) { const l = new Intl.Locale("en", { region: c }), w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo; if (w && w.firstDay) return w.firstDay % 7; } } catch { /* no week data */ }
  return 1;
}
function stripOf(p, days = CAL_DAYS) {
  const c = ccOf(p), doc = holDocs.get(c), rg = regionFor(p), wk = cc(p) || c;
  return dayStrip({ from: dayParts(), days, weekend: (y, mo, d) => onWeekend(wk, y, mo, d), holiday: (y, mo, d) => holidayOn(doc, y, mo, d, rg) });
}
/** Everything the calendar draws, for the places as they are now. */
function calModel(days = CAL_DAYS) {
  const places = state.places, strips = places.map(p => stripOf(p, days)), every = everyoneStrip(strips), ws = weekStartOf(), t = partsAt(anchor(), Date.now());
  return { places, strips, every, ws, groups: weekGroups(every, ws), todayKey: dateKey(t.y, t.mo, t.d) };
}
function calCellTitle(c, p) {
  const bits = [dayFmt(c), CAL_KIND_WORDS[c.kind]];
  if (c.name) bits.push(c.name + (c.where ? ` (${c.where})` : ""));
  return (p ? p.name + ": " : "") + bits.join(", ");
}
const cellTip = (c, p) => c.total ? `${dayFmt(c)}: ${c.off ? c.off + " of " + c.total + " places off" : "everyone works"}` : calCellTitle(c, p);
/** One strip: a run of cells for each week (and month) with a gap between. */
function stripEl(cells, p, m) {
  const box = el("div", "calstrip");
  for (const g of m.groups) {
    const gr = el("div", "cg" + (g.month ? " mstart" : "")); gr.style.flex = `${g.n} 1 0`; gr.style.gridTemplateColumns = `repeat(${g.n}, 1fr)`;
    for (const c of cells.slice(g.i, g.i + g.n)) {
      const k = el("i", "cc " + c.kind + (c.key === m.todayKey ? " today" : ""));
      k.title = cellTip(c, p);
      k.dataset.key = c.key; gr.append(k);
    }
    box.append(gr);
  }
  return box;
}
/** The dates over the strips: the date at each week start, the month where one begins. */
function calHead(m) {
  const box = el("div", "calstrip calticks");
  for (const g of m.groups) {
    const t = el("div", "cg ct" + (g.month ? " mstart" : "")); t.style.flex = `${g.n} 1 0`;
    t.append(el("b", "", String(g.d))); if (g.month || (g.first && g.n >= 3)) t.append(el("small", "", monthFmt({ y: g.y, mo: g.mo, d: g.d })));
    box.append(t);
  }
  return box;
}
/** Everyone (when there are several places) and then each place, each row with its name and strip; `current` is the place whose sheet this is. */
function calGrid(m, current) {
  const grid = el("div", "calgrid"), head = el("div", "calrow calhead"); head.append(el("span", "calname"), calHead(m)); grid.append(head);
  const row = (label, cells, p) => { const r = el("div", "calrow" + (p && p === current ? " cur" : "")), nm = el("span", "calname"); if (p) { const f = miniFlag(p); if (f) nm.append(f); } nm.append(el("b", "", label)); r.append(nm, stripEl(cells, p, m)); return r; };
  if (m.places.length > 1) grid.append(row("Everyone", m.every));
  m.places.forEach((p, i) => grid.append(row(p.name, m.strips[i], p)));
  return grid;
}
/** The next seven days as a grid: the date over each column, a row for Everyone and each place. */
function weekGrid(m, current) {
  const grid = el("div", "calgrid"), head = el("div", "calrow calhead"), cols = el("div", "wkcols");
  for (const c of m.every) { const f = el("div", "fd"); f.append(el("small", "", c.key === m.todayKey ? "Today" : WD3[c.dow]), el("b", "", String(c.d))); cols.append(f); }
  head.append(el("span", "calname"), cols); grid.append(head);
  const row = (label, cells, p) => {
    const r = el("div", "calrow" + (p && p === current ? " cur" : "")), nm = el("span", "calname"), cs = el("div", "wkcols");
    if (p) { const f = miniFlag(p); if (f) nm.append(f); } nm.append(el("b", "", label));
    for (const c of cells) { const k = el("i", "cc " + c.kind + (c.key === m.todayKey ? " today" : "")); k.title = cellTip(c, p); k.dataset.key = c.key; cs.append(k); }
    r.append(nm, cs); return r;
  };
  if (m.places.length > 1) grid.append(row("Everyone", m.every));
  m.places.forEach((p, i) => grid.append(row(p.name, m.strips[i], p)));
  return grid;
}
/** The holidays in these days, by date, and which places have no holiday list. */
function weekNote(m) {
  const hl = holidayList(m.strips, m.places.map(p => p.name)), missing = m.places.filter(p => !holDocs.get(ccOf(p)));
  const txt = hl.length ? hl.map(h => `${WD3[h.dow]} ${h.d} ${h.items.map(it => `${it.name} (${it.places.join(", ")})`).join(" \u00b7 ")}`).join(" \u00b7 ") : "No public holidays in the next 7 days.";
  return el("p", "fwnote", txt + (missing.length ? ` Holidays for ${missing.map(p => p.name).join(", ")} are not listed yet.` : ""));
}
function calLegend(m, compact) {
  const l = el("div", "callegend");
  for (const [k, t, tip] of [["work", "working day", "A working day"], ["weekend", "weekend", "A weekend day there"], ["holiday", "holiday", "A public holiday"], ["some", "regional", "A holiday only some regions keep (the place's region is not known)"]]) { const i = el("span", "cli"); i.title = tip; i.append(el("i", "cc " + k), document.createTextNode(" " + t)); l.append(i); }
  if (!compact) l.append(el("span", "cli calnote", `A gap starts each week (${DAY_NAMES[m.ws]}); a bar starts each month.`));
  return l;
}
/** The line under the strips that says what a tapped day is, in each place. */
function calDetail(m, root) {
  const detail = el("p", "caldetail fine", "Tap a day for the detail.");
  root.addEventListener("click", e => {
    const t = e.target.closest(".cc"); if (!t || !t.dataset.key) return;
    const key = t.dataset.key, bits = m.places.map((p, i) => { const c = m.strips[i].find(x => x.key === key); return c && c.kind !== "work" ? `${p.name}: ${c.name ? c.name + (c.where ? ` (${c.where})` : "") : CAL_KIND_WORDS[c.kind]}` : ""; }).filter(Boolean);
    detail.textContent = `${dayFmt(m.every.find(x => x.key === key))}: ` + (bits.length ? bits.join(" \u00b7 ") : "a working day everywhere");
  });
  return detail;
}
function renderCalendar() {
  const box = $("calbody"); box.replaceChildren();
  if (!state.places.length) { box.append(el("p", "fine", "Add a place and its next 30 days appear here.")); return; }
  const m = calModel(), first = m.every[0], last = m.every[m.every.length - 1];
  box.append(el("p", "calrange", `${dayFmt(first)} to ${dayFmt(last)}`), calGrid(m), calLegend(m), calDetail(m, box));
  // the holidays in the window, by date
  const hl = holidayList(m.strips, m.places.map(p => p.name));
  const lst = el("div", "callist"); lst.append(el("h3", "", "Public holidays"));
  if (hl.length) { const ul = el("ul"); for (const h of hl) { const li = el("li"); li.append(el("b", "", dayFmt(h)), document.createTextNode(" " + h.items.map(it => `${it.name} (${it.places.join(", ")})`).join(" \u00b7 "))); ul.append(li); } lst.append(ul); }
  else lst.append(el("p", "fine", "None in these 30 days in the places you picked."));
  const missing = state.places.filter(p => !holDocs.get(ccOf(p)));
  if (missing.length) lst.append(el("p", "fine", `Holidays for ${missing.map(p => p.name).join(", ")} are not listed yet, so only weekends are shown there.`));
  // weekends differ: say who has which
  const wk = new Map(); for (const p of state.places) { const w = weekendWords(weekendDays(cc(p) || ccOf(p))); if (!wk.has(w)) wk.set(w, []); wk.get(w).push(p.name); }
  lst.append(el("p", "fine", "Weekends: " + [...wk].map(([w, ns]) => `${w} in ${ns.join(", ")}`).join("; ") + "."));
  box.append(lst);
}
function openCalendar() {
  ensureHolidays(); renderCalendar();
  const d = $("caldlg"); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
}
/* Flip clocks: the time right now in each place, on old-school flip cards (24-hour or 12-hour). Opened from the menu, so the board gives up no room. */
let clocks12 = (() => { try { return localStorage.getItem("awake-clock12") === "1"; } catch { return false; } })(), clocksTimer = 0, clocksRows = [];
const syncClk12 = () => { const b = $("clk12"); b.textContent = clocks12 ? "12h" : "24h"; b.setAttribute("aria-pressed", String(clocks12)); };
function openClocks() {
  const box = $("clocks"); box.replaceChildren(); clocksRows = [];
  if (!state.places.length) { box.append(el("p", "fine", "Add a place and its clock appears here.")); }
  state.places.forEach((p, idx) => {
    const card = el("section", "fclock"), head = el("div", "fhead"), nm = el("b", "", p.name), sub = el("span", "fsub"), cards = el("div", "fcards");
    const f = miniFlag(p); if (f) head.append(f);
    head.append(nm); if (idx === 0 && state.me) head.append(el("small", "me", "me"));
    const am = advMark(p), av = advisoryFor(ccOf(p)); if (am) head.append(am, el("small", "fadv a" + av.level, av.level >= 4 ? "Do not travel" : "Reconsider travel"));
    const hh = flipCard(), mm = flipCard(), sep = el("span", "fsep"), week = el("div", "fweek"), wnote = el("p", "fwnote");
    cards.append(hh.el, sep, mm.el); card.append(head, cards, sub, week, wnote); box.append(card);
    clocksRows.push({ p, idx, hh, mm, sub, week, wnote, dk: "" });
  });
  ensureHolidays(); ensureAdvisories();
  syncClk12(); tickClocks();
  clearInterval(clocksTimer); clocksTimer = setInterval(tickClocks, 1000);
  const d = $("clocksdlg"); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
}
function tickClocks() {
  const now = Date.now(), tz0 = anchor();
  for (const r of clocksRows) {
    const tz = r.p.timeZone, [H, M] = clock(tz, now).split(":").map(Number);
    const h = clocks12 ? (H % 12 || 12) : H;
    r.hh.set(String(h).padStart(2, "0"), clocks12 ? (H < 12 ? "am" : "pm") : ""); r.mm.set(String(M).padStart(2, "0"));
    const sh = r.idx ? dayShift(tz, tz0, now) : 0;
    const day = fmtDay(tz, now);
    r.sub.replaceChildren(el("b", "fwd", new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long" }).format(now)), el("span", "fdate", `${new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short" }).format(now)} \u00b7 ${zlabel(tz, cc(r.p), now)}`)); if (sh) r.sub.append(dayChip(sh, true));
    if (day !== r.dk) { r.dk = day; fillClockWeek(r); }
  }
}
/** The next seven days at one place, from its own today: a working day (green), a weekend day (red) or a public holiday (dark), and which holidays. */
const WD3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function fillClockWeek(r) {
  const p = r.p, t = partsAt(p.timeZone, Date.now()), c = ccOf(p), doc = holDocs.get(c), rg = regionFor(p), wk = cc(p) || c;
  const cells = dayStrip({ from: { y: t.y, mo: t.mo, d: t.d }, days: 7, weekend: (y, mo, d) => onWeekend(wk, y, mo, d), holiday: (y, mo, d) => holidayOn(doc, y, mo, d, rg) });
  r.week.replaceChildren(...cells.map((x, i) => { const f = el("div", "fd"), n = el("i", "cc " + x.kind + (i === 0 ? " today" : ""), String(x.d)); n.title = calCellTitle(x, p); f.append(el("small", "", i === 0 ? "Today" : WD3[x.dow]), n); return f; }));
  const hs = cells.filter(x => x.kind === "holiday" || x.kind === "some");
  r.wnote.textContent = hs.length ? hs.map(x => `${WD3[x.dow]} ${x.d} ${x.name}${x.kind === "some" ? " (some regions)" : ""}`).join(" \u00b7 ") : doc ? "" : "No holiday list for this country yet.";
  r.wnote.hidden = !r.wnote.textContent;   // no holidays in the week: the strip says it, and the row is saved
}
/* the burger menu: the help lives here instead of on the page */
{
  const menu = $("menu"), burger = $("burger");
  const shut = () => { menu.hidden = true; burger.setAttribute("aria-expanded", "false"); };
  burger.addEventListener("click", e => { e.stopPropagation(); menu.hidden = !menu.hidden; burger.setAttribute("aria-expanded", String(!menu.hidden)); });
  document.addEventListener("click", e => { if (!menu.hidden && !e.target.closest(".menuwrap")) shut(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { shut(); burger.focus(); } });
  $("m-zones").addEventListener("click", () => { shut(); const d = $("helpdlg"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); });
  $("m-clocks").addEventListener("click", () => { shut(); openClocks(); });
  $("m-cal").addEventListener("click", () => { shut(); openCalendar(); });
  $("cal-close").addEventListener("click", () => $("caldlg").close());
  $("caldlg").addEventListener("click", e => { if (e.target === $("caldlg")) $("caldlg").close(); });
  $("clocks-close").addEventListener("click", () => $("clocksdlg").close());
  $("clocksdlg").addEventListener("click", e => { if (e.target === $("clocksdlg")) $("clocksdlg").close(); });
  $("clocksdlg").addEventListener("close", () => { clearInterval(clocksTimer); clocksTimer = 0; });
  $("clk12").addEventListener("click", () => { clocks12 = !clocks12; try { localStorage.setItem("awake-clock12", clocks12 ? "1" : "0"); } catch { /* private window */ } if (clocksRows.length) tickClocks(); syncClk12(); });
  $("m-credits").addEventListener("click", () => { shut(); const d = $("creditsdlg"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); });
  $("credits-close").addEventListener("click", () => $("creditsdlg").close());
  $("creditsdlg").addEventListener("click", e => { if (e.target === $("creditsdlg")) $("creditsdlg").close(); });
  $("help-close").addEventListener("click", () => $("helpdlg").close());
  $("helpdlg").addEventListener("click", e => { if (e.target === $("helpdlg")) $("helpdlg").close(); });
}
$("addme").addEventListener("click", () => {
  if (state.places.length >= MAX_PLACES) { setSource(`That is ${MAX_PLACES} places, the most a link can hold.`); return; }
  const h = hereFromBrowser(Intl.DateTimeFormat().resolvedOptions().timeZone); tagZone(h);
  state.me = true; state.places.unshift(h); chooseStart(state.startMs); renderBoard();
});
/** "Use my location": an explicit tap asks the browser where you are, then the nearest bundled city stands for you. The position itself is
 *  used only to pick that city (nothing is stored or sent); the pin and the weather use the city's own coordinates. */
$("locbtn").addEventListener("click", () => {
  const btn = $("locbtn");
  if (!navigator.geolocation) { setSource("This browser cannot say where you are. Your clock's time zone is already used."); return; }
  btn.setAttribute("aria-busy", "true");
  navigator.geolocation.getCurrentPosition(pos => {
    btn.removeAttribute("aria-busy");
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, hit = nearestPlace(seed, pos.coords.latitude, pos.coords.longitude);
    const h = hereFromBrowser(tz);
    if (hit) { h.name = hit.name; h.country = hit.country || ""; h.timeZone = hit.timeZone || tz; h.lat = hit.lat; h.lon = hit.lon; }
    tagZone(h);
    state.me = true;
    if (state.places[0] && state.places[0].you) state.places[0] = h;
    else {
      if (state.places.length >= MAX_PLACES) state.places.pop();
      state.places.unshift(h);
    }
    chooseStart(state.startMs); renderBoard(); if (mapView) mapView.fit();
  }, err => {
    btn.removeAttribute("aria-busy");
    setSource(err && err.code === 1 ? "Location is off for this site, so your clock's time zone is used. Allow it in the browser to pin where you are." : "Could not find where you are just now. Your clock's time zone is used.");
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
});
function removePlace(i) {
  if (i === 0 && state.me) state.me = false;             // the first place is "me": taking it away is planning for other people
  state.places.splice(i, 1);
  if (state.places.length && i === 0) chooseStart(state.startMs);
  renderBoard();
}
/** The first start on this day: keep the given instant if there is one, else today's best. */
function chooseStart(keep) {
  const tz = anchor();
  if (!tz) return;
  if (state.live) { state.startMs = nowStart(); return; }
  if (keep != null) { const p = partsAt(tz, keep); state.startMs = zonedMidnight(tz, p.y, p.mo, p.d) + Math.round((keep - zonedMidnight(tz, p.y, p.mo, p.d)) / STEP) * STEP; return; }
  const ds = Math.floor(Date.now() / STEP) * STEP;                 // the next 24 hours
  state.startMs = (bestStarts(zones(), ds, state.durMin, 1, bestOpts())[0] || { startMs: ds + 18 * STEP }).startMs;
}

/* ---------- search box ---------- */
let seq = 0, picks = [], active = -1;
function setSource(msg) { $("source").textContent = msg || ""; }
function renderResults(res, q) {
  const ul = $("results"); ul.replaceChildren(); picks = res.places; active = res.places.length ? 0 : -1;
  if (!res.places.length) {
    const li = el("li", "empty", res.source === "atlas"
      ? `Nothing under "${q}" in the Record Atlas. That is not a finding that the place does not exist.`
      : `Not in the built-in list of ${seed.length.toLocaleString("en-GB")} larger places, and the Record Atlas could not be reached. That says nothing about whether "${q}" exists.`); li.setAttribute("role", "option"); ul.append(li);
  }
  res.places.forEach((p, i) => {
    const li = el("li"); li.setAttribute("role", "option"); li.id = "r" + i; li.setAttribute("aria-selected", String(i === 0));
    li.append(el("span", "nm", `${p.name}${p.country ? ", " + p.country : ""}`));
    const bits = [p.timeZone];
    if (p.match === "country") bits.unshift(`${p.countryName}: its largest city${p.zonesInCountry > 1 ? ", one of several time zones" : ""}`);
    if (p.writtenAs) bits.push(`also written “${p.writtenAs}”`);
    if (typeof p.size === "string" && p.size) bits.push(p.size);
    li.append(el("span", "sub", bits.join(" · ")));
    li.addEventListener("pointerdown", e => { e.preventDefault(); choose(i); });
    ul.append(li);
  });
  ul.hidden = false; $("q").setAttribute("aria-expanded", "true");
  setSource(res.source === "atlas"
    ? (res.ambiguous ? "" : "Searched the Record Atlas.")             // several places sharing a name is plain from the list itself
    : "Record Atlas place search could not be reached, so this searched a built-in list of " + seed.length.toLocaleString("en-GB") + " larger places (small towns and villages are missing).");
}
/** Several places typed with commas: offer to add them all, first when the whole text matched no place. */
function renderList(res, list, q) {
  if (res.places.length) renderResults(res, q); else { $("results").replaceChildren(); picks = []; active = 0; }
  const ul = $("results"), i = picks.length;
  picks = [...picks, { ask: { places: list, time: null, timeFor: null, day: null, durMin: null, replace: false } }];
  const li = el("li"); li.setAttribute("role", "option"); li.id = "r" + i; li.setAttribute("aria-selected", String(i === active));
  li.append(el("span", "nm", `Add all ${list.length}`), el("span", "sub", list.map(nice).join(", ") + " · press Enter"));
  li.addEventListener("pointerdown", e => { e.preventDefault(); choose(i); });
  ul.append(li); ul.hidden = false; $("q").setAttribute("aria-expanded", "true"); setSource("");
}
function closeResults() { $("results").hidden = true; $("q").setAttribute("aria-expanded", "false"); }
function choose(i) { const p = picks[i]; if (!p) return; if (p.ask) { closeResults(); clearBox(); runAsk(p.ask); return; } addPlace(p); clearBox(); closeResults(); $("q").focus(); }
function markActive() {
  [...$("results").children].forEach((li, i) => li.setAttribute("aria-selected", String(i === active)));
  const a = $("results").children[active]; if (a) $("q").setAttribute("aria-activedescendant", a.id);
}
/* The box hints at what it understands, one example at a time (still when motion is reduced). */
/* The empty box types its examples out, letter by letter, one after another (still when motion is reduced, and while it has focus or text). */
const qBox = $("q");
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) typeHints(t => { qBox.placeholder = t; }, { idle: () => !!qBox.value || document.hidden || document.activeElement === qBox });
/** The box grows with what is typed (two lines at least, six at most) so a long plan wraps instead of running off the edge. */
function fitBox() { qBox.style.height = "auto"; const h = Math.min(qBox.scrollHeight + 2, 168); qBox.style.height = h + "px"; qBox.style.overflowY = qBox.scrollHeight + 2 > 168 ? "auto" : "hidden"; }
function clearBox() { qBox.value = ""; fitBox(); }
let timer;
$("q").addEventListener("input", () => {
  fitBox(); clearTimeout(timer);
  const q = $("q").value.trim();
  if (q.length < 2) { closeResults(); setSource(""); return; }
  const ask = parseAsk(q);
  if (ask) { seq++; renderAsk(ask); return; }                // a plan, not a place name: show what it means and wait for Enter
  const list = splitList(q);
  timer = setTimeout(async () => {
    const mine = ++seq, res = await findPlaces(q, { apiBase: API_BASE, seed });
    if (mine !== seq || $("q").value.trim() !== q) return;
    if (list && (!res.places.length || list.length >= 3)) renderList(res, list, q); else renderResults(res, q);
  }, 160);
});
$("q").addEventListener("keydown", e => {
  if (e.key === "Enter") e.preventDefault();                  // the box wraps, but a line break is never typed: Enter picks
  if (e.key === "ArrowDown" && picks.length) { active = (active + 1) % picks.length; markActive(); e.preventDefault(); }
  else if (e.key === "ArrowUp" && picks.length) { active = (active - 1 + picks.length) % picks.length; markActive(); e.preventDefault(); }
  else if (e.key === "Enter" && active >= 0 && !$("results").hidden) { choose(active); e.preventDefault(); }
  else if (e.key === "Escape") closeResults();
});
$("q").addEventListener("blur", () => setTimeout(closeResults, 120));

/* ---------- typing a plan: "meet with someone in Montreal at 8pm", "best time from Montreal, Brisbane, Singapore" ---------- */
const nice = n => n.replace(/\b\p{L}/gu, c => c.toUpperCase());
function describeAsk(a) {
  if (a.now) return `show the time now in ${a.places.map(nice).join(", ")}`;
  if (a.zone) { const t = `${String(a.time.h).padStart(2, "0")}:${String(a.time.m).padStart(2, "0")}`; return `${t} ${a.zone.label}${a.day ? " " + (a.day.kind === "weekday" ? (a.day.next ? "next " : "on ") + ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][a.day.dow] : a.day.kind) : ""} → show it in ${a.places.length ? nice(a.places[0]) : "your time"}`; }
  const bits = [];
  if (a.places.length) bits.push(a.replace ? `show ${a.places.map(nice).join(", ")}` : `add ${a.places.map(nice).join(", ")}`);
  if (a.time) { const t = `${String(a.time.h).padStart(2, "0")}:${String(a.time.m).padStart(2, "0")}`; bits.push(`at ${t} ${a.timeFor != null && a.places[a.timeFor] ? "in " + nice(a.places[a.timeFor]) : "your first place's time"}`); }
  else bits.push("find the best time");
  if (a.day) bits.push(a.day.kind === "weekday" ? (a.day.next ? "next " : "on ") + ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][a.day.dow] : a.day.kind);
  if (a.durMin) bits.push(`for ${a.durMin} min`);
  return bits.join(" · ");
}
const myTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } };
/** The instant the typed time means: in a zone {tz | offsetMin} on the asked day (today when none); a time already past with no day named is the next one. */
function askInstant(a, z, durMin, nowMs = Date.now()) {
  const midZ = k => {
    let kk = k + (a.day && a.day.kind === "tomorrow" ? 1 : 0);
    const parts = z.tz ? partsAt(z.tz, nowMs) : (d => ({ y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }))(new Date(nowMs + z.offsetMin * 60000));
    if (a.day && a.day.kind === "weekday") { kk += a.day.next ? 1 : 0; while (new Date(Date.UTC(parts.y, parts.mo - 1, parts.d + kk)).getUTCDay() !== a.day.dow) kk++; }
    const t = new Date(Date.UTC(parts.y, parts.mo - 1, parts.d + kk));
    return z.tz ? zonedMidnight(z.tz, t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) : t.getTime() - z.offsetMin * 60000;
  };
  let ms = midZ(0) + (a.time.h * 60 + a.time.m) * 60000;
  if (!a.day && ms + (durMin || 60) * 60000 <= nowMs) ms = midZ(1) + (a.time.h * 60 + a.time.m) * 60000;
  return Math.round(ms / STEP) * STEP;
}
/** Before Enter: "= 08:00, Fri 4 Dec at you", for the place or zone the time was typed in. */
async function previewAtMe(a, li) {
  const me = myTz(); if (!me || !a.time || a.now) return;
  let z = a.zone || null;
  if (!z || a.places.length) {                                    // a place was named: the time is its clock (a named zone, if any, is the time's own)
    const name = a.places[a.timeFor != null ? a.timeFor : 0]; if (!name) return;
    if (!z) { const r = await findPlaces(name, { apiBase: API_BASE, seed, limit: 1 }); if (!r.places[0]) return; z = { tz: r.places[0].timeZone }; }
  }
  if (!li.isConnected || picks[0]?.ask !== a) return;
  const ms = askInstant(a, z, state.durMin);
  if (z.tz && z.tz === me) return;                        // the same zone as mine says nothing new
  const sh = dayDiff(me, z, ms), box = el("div", "atme");
  box.append(el("span", "lbl", "At you"), el("strong", "big", clock(me, ms)), el("span", "dy", fmtDay(me, ms)));
  if (sh) { const c = el("span", "dw s" + (sh > 0 ? "p" : "m"), sh > 0 ? `+${sh} day` : `−${-sh} day`); c.title = `${sh > 0 ? "Already" : "Still"} ${sh > 0 ? "the next day" : "the day before"} for you, compared with there`; box.append(c); }
  li.querySelector(".atme")?.remove(); li.append(box);
}
/** How many calendar days ahead (+) or behind (−) `tz` is of the zone z at this instant. */
function dayDiff(tz, z, ms) {
  const a = partsAt(tz, ms), b = z.tz ? partsAt(z.tz, ms) : (d => ({ y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }))(new Date(ms + z.offsetMin * 60000));
  return Math.round((Date.UTC(a.y, a.mo - 1, a.d) - Date.UTC(b.y, b.mo - 1, b.d)) / 86400000);
}
function renderAsk(a) {
  const ul = $("results"); ul.replaceChildren(); picks = [{ ask: a }]; active = 0;
  const li = el("li"); li.setAttribute("role", "option"); li.id = "r0"; li.setAttribute("aria-selected", "true");
  li.append(el("span", "nm", a.now ? "Time now" : a.zone ? "Convert" : "Plan it"), el("span", "sub", describeAsk(a) + " · press Enter"));
  li.addEventListener("pointerdown", e => { e.preventDefault(); choose(0); });
  ul.append(li); ul.hidden = false; $("q").setAttribute("aria-expanded", "true"); setSource("");
  previewAtMe(a, li).catch(() => {});
}
async function runAsk(a) {
  setSource(a.places.length ? `Looking up ${a.places.map(nice).join(", ")}…` : "");
  const found = await Promise.all(a.places.map(q => findPlaces(q, { apiBase: API_BASE, seed, limit: 8 })));
  const chosen = found.map(r => r.places[0] || null), notes = [], shared = [];
  let nsText = "";
  found.forEach((r, i) => {
    if (!r.places[0]) notes.push(`Could not find "${nice(a.places[i])}" in the Record Atlas (that does not mean it does not exist).`);
    else if (r.places[0].match === "country") notes.push(`${r.places[0].countryName} is a country: I used ${r.places[0].name}, its largest city${r.places[0].zonesInCountry > 1 ? " (it has several time zones, so search a city to pick another)" : ""}.`);
    else {                                                   // only a real namesake (the same name in another country) is worth saying
      const exact = r.places.filter(p => p.match === "name" || p.match === "other name");
      if (new Set(exact.map(p => p.country)).size > 1) shared.push(`${r.places[0].name}, ${r.places[0].country}`);
    }
  });
  if (shared.length) nsText = `Several places share the name${shared.length > 1 ? "s" : ""}; I used the largest: ${shared.join("; ")}. Search it by name to pick another.`;
  const picked = chosen.filter(Boolean), toPlace = p => ({ name: p.name, country: p.country || "", timeZone: p.timeZone, lat: p.lat ?? null, lon: p.lon ?? null });
  const undo = { places: state.places.map(p => ({ ...p })), startMs: state.startMs, live: state.live, durMin: state.durMin };
  const sameP = (x, y) => x.timeZone === y.timeZone && x.name === y.name && (x.country || "") === (y.country || "");
  if (a.replace && picked.length >= 2) state.places = picked.filter((p, i) => picked.findIndex(q => sameP(q, p)) === i).map(toPlace).slice(0, MAX_PLACES);
  else for (const p of picked) if (state.places.length < MAX_PLACES && !state.places.some(q => sameP(q, p))) state.places.push(toPlace(p));
  if (!state.places.length) { setSource(notes.join(" ")); return; }
  if (a.now) {                                              // just look at the clock there: now, and how far it is from the first place
    state.live = true; syncLive(); chooseStart(); renderBoard();
    const tz0n = state.places[0].timeZone, nowN = Date.now();
    const lines = picked.map(pk => {
      const sp = state.places.find(q => sameP(q, pk)) || pk, tz = sp.timeZone, rel = sp === state.places[0] ? "your reference clock" : relation(tz, tz0n, state.places[0].name, nowN).text;
      return `${sp.name}: ${clock(tz, nowN)}, ${fmtDay(tz, nowN)} ${zlabel(tz, cc(sp), nowN)} · ${rel}.`;
    });
    const un = el("button", "linkbtn", "Undo"); un.type = "button";
    un.addEventListener("click", () => { state.places = undo.places; state.startMs = undo.startMs; state.durMin = undo.durMin; $("dur").value = String(undo.durMin); state.live = undo.live; syncLive(); setSource(""); renderBoard(); });
    $("source").replaceChildren(document.createTextNode(`${lines.join(" ")} ${notes.join(" ")} `), un);
    return;
  }
  if (a.zone && a.time) {                                   // "11am gmt", "11am mountain time in tokyo": that time in the named zone, shown where it falls for me and for the place named
    const nowZ = Date.now(), z = a.zone;
    const ms = askInstant(a, z, state.durMin, nowZ);
    const ti = a.places.length && chosen[0] ? Math.max(0, state.places.findIndex(q => sameP(q, chosen[0]))) : 0;
    state.live = false; syncLive();
    if (a.durMin) { state.durMin = a.durMin; $("dur").value = String(a.durMin); }
    state.startMs = ms; renderBoard();
    const tzA = state.places[0].timeZone, tzB = state.places[ti].timeZone, hhmm = `${String(a.time.h).padStart(2, "0")}:${String(a.time.m).padStart(2, "0")}`;
    const at = (pl, tz) => `${clock(tz, ms)}, ${fmtDay(tz, ms)} in ${pl.name}`;
    const parts = [`${hhmm} ${z.label} is ${at(state.places[ti], tzB)}${ti === 0 ? " (your first place)" : ""}`];
    if (ti !== 0) parts.push(`${at(state.places[0], tzA)} (your first place)`);
    const meZ = myTz(); if (meZ && meZ !== tzA && meZ !== tzB) parts.push(`${clock(meZ, ms)}, ${fmtDay(meZ, ms)} at you`);
    const unZ = el("button", "linkbtn", "Undo"); unZ.type = "button";
    unZ.addEventListener("click", () => { state.places = undo.places; state.startMs = undo.startMs; state.durMin = undo.durMin; $("dur").value = String(undo.durMin); state.live = undo.live; syncLive(); setSource(""); renderBoard(); });
    $("source").replaceChildren(document.createTextNode(`${parts.join("; ")}. ${notes.join(" ")} `), unZ);
    return;
  }
  const target = a.timeFor != null && chosen[a.timeFor] ? Math.max(0, state.places.findIndex(q => sameP(q, chosen[a.timeFor]))) : 0;
  const tz0 = state.places[0].timeZone, tzT = state.places[target].timeZone, nowMs = Date.now();
  state.live = false; syncLive();
  if (a.durMin) { state.durMin = a.durMin; $("dur").value = String(a.durMin); }
  // the day: the one asked for, else the day on screen (today when it was live)
  const baseMs = undo.live || undo.startMs == null ? nowMs : undo.startMs;
  const dayOf = (tz, shift) => {
    const p = partsAt(tz, baseMs); let k = shift;
    if (a.day && a.day.kind === "tomorrow") k += 1;
    if (a.day && a.day.kind === "weekday") { k += a.day.next ? 1 : 0; while (new Date(Date.UTC(p.y, p.mo - 1, p.d + k)).getUTCDay() !== a.day.dow) k++; }
    const t = new Date(Date.UTC(p.y, p.mo - 1, p.d + k)); return zonedMidnight(tz, t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  };
  const over = ms => ms + state.durMin * 60000 <= nowMs;
  if (a.time) {
    let ms = dayOf(tzT, 0) + (a.time.h * 60 + a.time.m) * 60000;
    if (!a.day && over(ms)) ms = dayOf(tzT, 1) + (a.time.h * 60 + a.time.m) * 60000;   // "at 8pm" said after 8pm means the next one
    state.startMs = ms;
  } else {
    const ds = dayOf(tz0, 0), list = bestStarts(zones(), ds, state.durMin, 12, bestOpts());
    state.startMs = (list.find(b => !over(b.startMs)) || list[0] || { startMs: ds + 18 * STEP }).startMs;
  }
  renderBoard();
  const src = $("source"), undoBtn = el("button", "linkbtn", "Undo"); undoBtn.type = "button";
  undoBtn.addEventListener("click", () => { state.places = undo.places; state.startMs = undo.startMs; state.durMin = undo.durMin; $("dur").value = String(undo.durMin); state.live = undo.live; syncLive(); setSource(""); renderBoard(); });
  const when = `${fmtDay(tz0, state.startMs)}, ${clock(tz0, state.startMs)} ${state.places[0].name}`;
  const me = myTz(), atMe = a.time && me && me !== tz0 ? ` (${clock(me, state.startMs)}, ${fmtDay(me, state.startMs)} at you${(d => d ? (d > 0 ? `, +${d} day` : `, −${-d} day`) : "")(dayDiff(me, { tz: tz0 }, state.startMs))})` : "";
  src.replaceChildren(document.createTextNode(`${a.time ? "Meeting set to" : "Best fit:"} ${when}${atMe}. ${notes.join(" ")} `));
  if (nsText) src.append(el("span", "nsnote", nsText + " "));          // the namesake note is for a wide screen: on a phone it would cover the map
  src.append(undoBtn);
  document.querySelector(".best") && document.querySelector(".best").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/* ---------- controls ---------- */
/** "It is 15:00 in this zone": move the meeting so that place's clock reads that, on the date it already has there. */
function setLocalTime(tz, h, m) {
  if (!anchor() || state.startMs == null) return;
  const p = partsAt(tz, state.startMs), before = dayStart();
  state.live = false; syncLive();
  state.startMs = zonedMidnight(tz, p.y, p.mo, p.d) + (h * 60 + m) * 60000;
  if (computeWin() !== before) renderBoard(); else renderMeet();   // the same window keeps the box you are typing in
}
function stepHours(n) {
  if (state.startMs == null) return;
  state.live = false; syncLive();
  const before = dayStart(); state.startMs += n * 3600000;
  if (computeWin() !== before) renderBoard(); else renderMeet();
}
$("earlier").addEventListener("click", () => stepHours(-1));
$("later").addEventListener("click", () => stepHours(1));
$("dur").addEventListener("change", () => { state.durMin = +$("dur").value; renderMeet(); });
$("day").addEventListener("change", () => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($("day").value);
  if (!m || !anchor()) return;
  const mins = minuteOfDay(anchor(), state.startMs);
  state.live = false; syncLive(); manualExtra = baseExtra();
  state.startMs = zonedMidnight(anchor(), +m[1], +m[2], +m[3]) + mins * 60000;
  renderBoard();
});
$("copy").addEventListener("click", async () => {
  const out = $("copied");
  try { await navigator.clipboard.writeText(location.href); out.textContent = "Link copied."; }
  catch { out.textContent = "Copy the address from the bar: it holds this meeting."; }
  setTimeout(() => { out.textContent = ""; }, 3000);
});
function syncMode() { /* the working-day wording lives in the colour key in the footer */ }
$("copymsg").addEventListener("click", async () => {
  const out = $("copiedmsg");
  try { await navigator.clipboard.writeText($("msg").textContent); out.textContent = "Message copied."; }
  catch { out.textContent = "Select the text above and copy it."; }
  setTimeout(() => { out.textContent = ""; }, 3000);
});
$("ics").addEventListener("click", () => {
  if (!state.places.length) return;
  const names = state.places.map(p => p.name), startMs = state.startMs, endMs = startMs + state.durMin * 60000;
  const text = buildIcs({ title: `Call: ${names.slice(0, 3).join(", ")}${names.length > 3 ? " +" + (names.length - 3) : ""}`, startMs, durMin: state.durMin,
    description: messageFor(state.places, startMs, endMs, state.durMin, null), url: location.href });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  a.download = "awake-meeting.ics"; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

/* ---------- the story of each place (optional; from the Atlas's era maps and flag histories) ---------- */
let storyDoc = null;
function flagImg(art, alt, cls) {
  const img = el("img", cls); img.alt = alt; img.loading = "lazy"; img.decoding = "async";
  img.src = svgDataUrl(art); return img;
}
function storyCard(p, st) {
  const card = el("article", "scard"), cname = p.country || p.wording || "";
  const head = el("div", "shead");
  const era = st.flags ? flagTimeline(st.flags)[0] : null;
  if (era && era.art) head.append(flagImg(era.art, `The flag of ${st.flags.name} today`, "sflag"));
  const ht = el("div", "stitle");
  ht.append(el("h3", "", p.name), el("span", "fine", cname || "No country on record"));
  head.append(ht); card.append(head);

  const main = st.regions[0];
  if (main) {
    const rulers = rulersOf(main);
    card.append(el("p", "ssum", summary(p.name, rulers)));
    const tl = el("ol", "rulers");
    for (const r of rulers) {
      const li = el("li", r.to >= 2026 ? "cur" : "");
      li.append(el("span", "ryrs", r.years), el("span", "rpol", r.polity));
      tl.append(li);
    }
    card.append(el("p", "slabel", `Who ruled the ground · ${main.label}`), tl);
    const more = st.regions.slice(1, 4).map(r => r.label);
    if (more.length) card.append(el("p", "fine", "Also within: " + more.join("; ") + "."));
  } else {
    card.append(el("p", "fine", "The Atlas has no era map covering this spot yet. That is a gap in the Atlas, not a finding about the place."));
  }

  if (st.flags && st.flags.eras.length) {
    const eras = flagTimeline(st.flags);
    card.append(el("p", "slabel", `Flags of ${st.flags.name}, newest first`));
    const strip = el("ul", "flags");
    for (const e of eras) {
      const li = el("li", "flagera" + (e.present ? " cur" : ""));
      if (e.art) li.append(flagImg(e.art, `Flag of ${e.polity}, ${e.dates}`, "fimg"));
      const tx = el("span", "ftx"); tx.append(el("b", "", e.polity), " ", el("span", "fdates", e.dates));
      li.append(tx);
      const tags = (e.tags || []).slice(0, 3);
      li.title = `${e.polity}, ${e.dates}${tags.length ? ". " + tags.join(" · ") : ""}`;
      strip.append(li);
    }
    strip.setAttribute("aria-label", `Flags of ${st.flags.name}`);
    card.append(strip);
    if (st.flags.page && /^https:\/\/recordatlas\.org\//.test(st.flags.page)) {
      const a = el("a", "slink", "All the flags on Record Atlas"); a.href = st.flags.page; a.target = "_blank"; a.rel = "noopener";
      card.append(a);
    }
  } else if (/^[A-Za-z]{2}$/.test(p.country || "")) {
    card.append(el("p", "fine", "The Atlas has no flag page for this country yet. That is a gap in the Atlas, not a finding."));
  }
  return card;
}
/** The story of one place in a popup: the story card for the place whose flag icon was tapped. */
async function openStory(i) {
  const p = state.places[i]; if (!p) return;
  const dlg = $("storydlg"), body = $("story-body");
  $("story-title").textContent = p.name;
  body.replaceChildren(el("p", "fine", "Reading the Atlas…"));
  if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
  const st = await loadStory(p, { regionsDoc: storyDoc });
  storyDoc = st.regionsDoc || storyDoc;
  body.replaceChildren(storyCard(p, st), el("p", "fine sfoot", "History from the Record Atlas's era maps and flag pages; dates are the Atlas's own words and the borders are drawn loosely."));
}
$("story-close").addEventListener("click", () => $("storydlg").close());
$("storydlg").addEventListener("click", e => { if (e.target === $("storydlg")) $("storydlg").close(); });


/* ---------- saved groups (this device only) ---------- */
const store = () => { try { return window.localStorage; } catch { return null; } };
function renderGroups(note) {
  const ul = $("grouplist"), s = store(); ul.replaceChildren();
  $("groupmsg").textContent = note || "";
  if (!s) { $("groupmsg").textContent = "This browser will not keep groups (storage is blocked)."; return; }
  const groups = listGroups(s);
  if (!groups.length) { ul.append(el("li", "fine", "Nothing saved yet. Set up the places, then save them here to come back to.")); return; }
  for (const g of groups) {
    const li = el("li", "group"), head = el("div", "ghead");
    head.append(el("b", "", g.name), el("span", "gmeta", `${g.durMin} min`));
    const pills = el("div", "gpl"); for (const p of g.places) pills.append(el("span", "pill t0", p.name));
    const act = el("div", "gact"), load = el("button", "ghost", "Load"), del = el("button", "ghost", "Delete");
    load.type = del.type = "button";
    load.addEventListener("click", () => {
      state.places = g.places.map(p => ({ ...p })); state.durMin = g.durMin;
      for (const p of state.places) if (!p.country) { tagZone(p); }
      syncMode(); chooseStart(); renderBoard(); window.scrollTo({ top: 0, behavior: "smooth" });
    });
    del.addEventListener("click", () => { deleteGroup(s, g.id); renderGroups(`Deleted "${g.name}".`); });
    act.append(load, del); li.append(head, pills, act); ul.append(li);
  }
}
$("groupform").addEventListener("submit", e => {
  e.preventDefault();
  const s = store(); if (!s) return renderGroups();
  const r = saveGroup(s, { name: $("groupname").value, places: state.places, mode: state.mode, durMin: state.durMin, routines: state.routines });
  if (r.ok) $("groupname").value = "";
  renderGroups(r.ok ? "Saved on this device." : r.reason);
});

$("theme").addEventListener("click", () => {
  const root = document.documentElement, dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = root.dataset.theme || (dark ? "dark" : "light"), next = cur === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("samesun-theme", next); } catch { /* private window */ }
});
try { const t = localStorage.getItem("samesun-theme"); if (t === "dark" || t === "light") document.documentElement.dataset.theme = t; } catch { /* ignore */ }

/* ---------- right now: the clocks tick ---------- */
function syncLive() {
  const b = $("nowbtn");
  b.setAttribute("aria-pressed", String(state.live));
  const t = state.live ? "Live now" : "Back to now";
  b.querySelector(".nl").textContent = t; b.setAttribute("aria-label", t);
  b.classList.toggle("on", state.live);
}
$("nowbtn").addEventListener("click", () => {
  if (state.live) return;
  state.live = true; syncLive(); manualExtra = baseExtra(); chooseStart(); renderBoard();
});
/* Scroll the timeline to its right end and it grows by a day, up to two weeks. (A render and the scrolling it causes are not the reader's doing, so they are ignored for a moment.) */
document.querySelector(".scroller").addEventListener("scroll", e => {
  const sc = e.currentTarget;
  if (boardView !== "rows" || !state.places.length || manualExtra >= MAX_EXTRA || performance.now() - lastRender < 600) return;
  if (sc.scrollWidth > sc.clientWidth + 8 && sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 24) { const x = sc.scrollLeft; extendDays(1); sc.scrollLeft = x; }
}, { passive: true });
/** Each second the corner clock moves; each minute the meeting moves to the new minute and the pins, shadow and lists follow. */
function tick() {
  if (state.places.length && state.startMs != null && !state.live && computeWin() !== WIN) renderBoard();     // the window rolls on every half hour
  if (!state.live || !state.places.length || state.startMs == null) return;
  const s = nowStart();
  if (s !== state.startMs) {
    const before = dayStart();
    state.startMs = s;
    if (computeWin() !== before) renderBoard(); else renderMeet();
    const ds = dayStart(), n = document.querySelector(".tracks .now"), nf = nowFrac(ds);
    if (n) { n.style.display = nf === null ? "none" : ""; if (nf !== null) n.style.left = (nf / SM.n * 100) + "%"; }
  }
  chipText();
}
setInterval(tick, 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

/* ---------- start ---------- */
function load() {
  const from = decode(location.hash), q = new URLSearchParams(location.hash.replace(/^#/, ""));
  // A link with places is the plan. A bare address reopens on the places you last used on this device, then where you are.
  const last = from.places.length ? null : readLast(store()), keep = last && !q.has("m") && !q.has("d");
  state.durMin = keep ? last.durMin : DURATIONS.includes(from.durMin) ? from.durMin : 60;
  state.mode = "work"; state.routines = { ...DEFAULT_ROUTINES }; syncMode();          // links and saved groups from the old family mode open as plain work meetings
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  state.me = last ? last.me : from.me !== false;
  state.places = from.places.length ? from.places : last ? last.places : [hereFromBrowser(tz)];
  if (last && state.me) {          // the saved places never include your own clock (it is where you are NOW), so put it first again
    state.places = [hereFromBrowser(tz), ...state.places.filter(p => p.timeZone !== tz)].slice(0, MAX_PLACES);
  }
  for (const p of state.places) if (!p.country) { tagZone(p); }
  state.live = from.startMs == null;                    // a link with a time is that meeting; a bare address is "right now"
  syncLive();
  chooseStart(from.startMs);
  if (from.startMs == null) chooseStart();
  renderBoard();
}
// replaceState (our own writes) never fires hashchange; a pasted or edited link does, and is read as a new plan.
window.addEventListener("hashchange", load);
/* Start-up puts the page first. The board (with your own clock) is drawn straight away; the 3 MB list of places that the search falls back on,
 * and that tells a place its country and position, is fetched once the page has painted, parsed in one go and its names folded a slice at a time
 * behind the scenes, so the search box is usable immediately and never waits for it. */
initMap();
load();
renderGroups();
performance.mark("awake-board");
async function loadSeed() {
  try { seed = expandSeedRaw(await (await fetch(SEED_URL)).json()); } catch { seed = []; }
  performance.mark("awake-seed");
  for (const p of state.places) if (!p.country) tagZone(p);          // what needed the list (a country, a position) can now be filled in
  if (state.places.length && state.startMs != null) renderBoard();
  foldSeedInChunks(seed);                                            // the search index fills in behind, a slice at a time
}
if (window.requestIdleCallback) requestIdleCallback(() => loadSeed(), { timeout: 1500 }); else setTimeout(loadSeed, 400);

/* ---------- the visit count: GoatCounter's public total (a number only, no cookies, nothing about anyone) ---------- */
fetch("https://awake.goatcounter.com/counter/TOTAL.json").then(r => (r.ok ? r.json() : null)).then(j => {
  const n = j && parseInt(String(j.count).replace(/[^\d]/g, ""), 10);
  if (!n) return;
  const t = `${n.toLocaleString("en-GB")} visit${n === 1 ? "" : "s"} so far`;
  $("visits").textContent = t + " (counted without cookies)"; $("visits2").textContent = t;
}).catch(() => { /* offline or blocked: the count is only a courtesy */ });

/* ---------- "new version available": a quiet pill when the published build is newer than the page that is open ---------- */
function showUpdatePill() {
  if ($("updpill")) return;
  const pill = el("div", "updpill"); pill.id = "updpill"; pill.setAttribute("role", "status");
  const go = el("button", "updgo", "New version available · Update"), later = el("button", "updx", "×");
  go.type = later.type = "button"; later.setAttribute("aria-label", "Not now"); later.title = "Not now";
  go.addEventListener("click", () => location.reload());
  later.addEventListener("click", () => pill.remove());
  pill.append(go, later); document.body.append(pill);
}
const updates = createUpdateWatcher({
  current: versionFromUrl(import.meta.url),
  fetchLatest: async () => { const r = await fetch("./version.json?t=" + Date.now(), { cache: "no-store" }); return r.ok ? (await r.json()).v : null; },
  onNew: showUpdatePill,
});
setTimeout(() => updates.check({ force: true }), 15000);                     // soon after opening (a tab left open for days is the usual case, so also on return and on a timer)
document.addEventListener("visibilitychange", () => { if (!document.hidden) updates.check(); });
setInterval(() => updates.check(), 600000);
