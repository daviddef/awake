/* The examples typed out, one at a time, in the empty search box. Each one is something the box really understands (a test parses every one),
 * so the examples teach the box rather than promise what it cannot do. The first is the plain invitation; the rest are plans and lists. */
export const HINTS = [
  "Add places: Pazin, Brisbane, Harare…",
  "meet with someone in Montreal at 8pm",
  "best time for Montreal, Brisbane, Singapore",
  "call Pazin and Harare tomorrow at 9:30am for 30 min",
  "Johannesburg and Nairobi",
  "Zagreb, Nairobi, Lima",
  "Tokyo and London next Tuesday at 10am",
  "what time is it in Lima",
  "India and Japan",
  "3pm Sydney on Friday for 30 min",
  "best time for Cairo, Mumbai and Toronto",
  "Paris and Dubai at 6pm",
  "Reykjavik, Singapore, Santiago",
  "Montreal time now",
  "8am tomorrow in Auckland",
  "call Lima and Manila on Monday for 90 min",
];

/** Types the examples into an element's placeholder, one letter at a time, holds each, rubs it out, and moves to the next. It stands still while
 *  the box has text in it, has focus, or the page is hidden, and it returns a function that stops it. `step(text)` receives what to show. */
export function typeHints(step, { hints = HINTS, typeMs = 42, eraseMs = 16, holdMs = 2000, pauseMs = 350, idle = () => false, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let h = 0, n = 0, phase = "type", t = null, stopped = false;
  const wait = ms => { if (!stopped) t = setTimer(tick, ms); };
  function tick() {
    if (idle()) { step(hints[h]); return wait(500); }                // someone is typing or reading: show the whole example, still
    const full = hints[h];
    if (phase === "type") {
      n++; step(full.slice(0, n) + (n < full.length ? "|" : ""));
      if (n >= full.length) { phase = "hold"; return wait(holdMs); }
      return wait(typeMs + (full[n - 1] === " " ? 20 : 0));
    }
    if (phase === "hold") { phase = "erase"; return wait(0); }
    n = Math.max(0, n - 2); step(full.slice(0, n) + "|");
    if (n === 0) { phase = "type"; h = (h + 1) % hints.length; return wait(pauseMs); }
    wait(eraseMs);
  }
  wait(600);
  return () => { stopped = true; clearTimer(t); };
}
