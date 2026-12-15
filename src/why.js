// Why a start earned its numbered square: plain sentences built from the same scores the ranking used (see zones.js windowScore / rankedStarts).
// Pure functions, so they are tested without a page.
import { TIER_WORDS } from "./zones.js?v=1d9dc104aa";

/** "2 h 15 min", "45 min", "0 min" */
export function spanWords(min) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

const list = names => names.length <= 2 ? names.join(" and ") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];

/** The average minutes a person is away from working hours at this start (`far` adds it up over everyone and every quarter hour of the meeting). */
export function avgAway(pick, people, durMin) {
  const samples = Math.max(1, Math.ceil(durMin / 15));
  return pick.far / Math.max(1, people * samples);
}

/**
 * @param pick   {rank, worst, clashes, sum, far}   the start being explained
 *               (`prev.outside`, when prev is given: how many people were outside working hours at prev)
 * @param prev   the pick just above it (a lower rank), or null for the first
 * @param rows   [{name, tier}]  each person's worst band over the meeting at this start
 * @param opts   {durMin, tied}  tied: another pick shares this rank (the same hours on another day)
 * @returns {{headline:string, because:string[]}}
 */
export function whyRank(pick, prev, rows, { durMin = 60, tied = false } = {}) {
  const hardest = rows.filter(r => r.tier === pick.worst).map(r => r.name), outside = rows.filter(r => r.tier > 0).length, n = rows.length;
  const because = [];
  if (!prev) {
    because.push(pick.worst === 0 ? (n === 1 ? "You are in working hours." : "Everyone is in working hours.")
      : pick.worst === 1 ? `Nobody is asleep or up very early or late. The hardest hour is ${TIER_WORDS[1]} for ${list(hardest)}.`
      : pick.worst === 2 ? `No start in this period suits everyone. The hardest hour is ${TIER_WORDS[2]} for ${list(hardest)}, and no other start does better than that.`
      : `Someone is asleep at every start in this period. This is the least bad, with ${list(hardest)} asleep.`);
    if (pick.worst > 0 && n > 1) because.push(`${outside} of ${n} people are outside working hours.`);
    if (pick.clashes === 0 && pick.worst < 3) because.push("It misses school runs, dinner and bedtime.");
  } else {
    const p = prev.rank;
    if (pick.worst > prev.worst) because.push(`Someone has a harder hour than at #${p}: ${TIER_WORDS[pick.worst]} (for ${list(hardest)}) against ${TIER_WORDS[prev.worst]}.`);
    else if (pick.clashes > prev.clashes) because.push(`It lands on more school runs, dinners or bedtimes than #${p} (${pick.clashes} against ${prev.clashes}).`);
    else if (pick.sum > prev.sum) because.push(`The worst hour is the same as at #${p}, but more people are outside working hours (${outside} against ${prev.outside}).`);
    else if (pick.far > prev.far) because.push(`It ties with #${p} on who is awake, but sits further from working hours: ${spanWords(avgAway(pick, n, durMin))} on average against ${spanWords(avgAway(prev, n, durMin))}.`);
  }
  if (tied) because.push("Another start ties with it: the same hours on another day.");
  if (pick.far > 0 && !prev && n > 1) because.push(`On average people are ${spanWords(avgAway(pick, n, durMin))} from working hours.`);
  return { headline: `Best ${pick.rank}`, because };
}
