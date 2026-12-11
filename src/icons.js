/* Small line icons drawn as SVG from path data (no innerHTML, no images). The faces say how someone's hour is for a meeting:
 * happy (working hours), content (early or evening), tired (very early or late), asleep (night). */
const SVG_NS = "http://www.w3.org/2000/svg";
export const ICONS = {
  sun: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"],
  cloud: ["M6.5 19a4.5 4.5 0 0 1-.4-8.98A6 6 0 0 1 17.6 9.3 4.9 4.9 0 0 1 17.5 19z"],
  partly: ["M8.5 2.5v1.5M3.2 6H4.7M4.7 2.7l1 1M12.3 2.7l-1 1", "M7.2 9.2A3 3 0 1 1 12.6 7.5", "M7.5 20.5a3.8 3.8 0 0 1-.3-7.6A5 5 0 0 1 16.4 11.6a4.5 4.5 0 0 1 .6 8.9z"],
  fog: ["M4 8h16M3 12h18M5 16h14M8 20h8"],
  rain: ["M6.5 14a4.2 4.2 0 0 1-.4-8.4A5.5 5.5 0 0 1 16.7 4.8 4.4 4.4 0 0 1 17 14z", "M8 17l-1 3M12 17l-1 3M16 17l-1 3"],
  snow: ["M6.5 14a4.2 4.2 0 0 1-.4-8.4A5.5 5.5 0 0 1 16.7 4.8 4.4 4.4 0 0 1 17 14z", "M8 17.5h.01M12 17.5h.01M16 17.5h.01M10 20.5h.01M14 20.5h.01"],
  storm: ["M6.5 14a4.2 4.2 0 0 1-.4-8.4A5.5 5.5 0 0 1 16.7 4.8 4.4 4.4 0 0 1 17 14z", "M12.5 13l-2.5 4h3l-2 4"],
  moon: ["M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"],
  alert: ["M12 3.5 2.8 19.5h18.4L12 3.5z", "M12 10v4.2", "M12 17.2h.01"],
  sunrise: ["M17 18a5 5 0 0 0-10 0", "M12 3v6M9 6l3-3 3 3", "M2 18h20M4.9 11.1l1.4 1.4M19.1 11.1l-1.4 1.4"],
  sunset: ["M17 18a5 5 0 0 0-10 0", "M12 9V3M9 6l3 3 3-3", "M2 18h20M4.9 11.1l1.4 1.4M19.1 11.1l-1.4 1.4"],
  news: ["M4 5h13a1 1 0 0 1 1 1v12a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z", "M18 9h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2", "M7 9h7M7 12.5h7M7 16h4"],
  holiday: ["M4 6h16v14H4z", "M4 10h16", "M8 3v4M16 3v4", "M12 12.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z"],
  school: ["M2 9l10-5 10 5-10 5z", "M6 11.5V16c0 1.2 2.7 2.5 6 2.5s6-1.3 6-2.5v-4.5", "M22 9v5"],
  dropoff: ["M7 9a5 5 0 0 1 10 0v10a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z", "M10 4.2V3h4v1.2", "M9.5 14h5"],
  pickup: ["M4 5h16v11H4z", "M4 11h16", "M7 20v-4M17 20v-4", "M7.5 13.6h.01M16.5 13.6h.01"],
  dinner: ["M6 3v7a2 2 0 0 0 4 0V3", "M8 3v18", "M17 3c-2 1.5-3 4-3 6.5 0 1.8 1 2.5 3 2.5v9"],
  bed: ["M3 19V6", "M3 15h18v4", "M21 15v-2.5A2.5 2.5 0 0 0 18.5 10H11v5", "M7 13.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"],
  story: ["M5 21V4", "M5 4h12l-2.5 4L17 12H5"],
  star: ["M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"],
};
/** Which face for how someone's hour is: tier 0 working, 1 early or evening, 2 very early or late, 3 night. */
export const moodOf = tier => ["happy", "content", "tired", "asleep"][tier] || "content";
/* The faces are flat, filled and bright (a green, a yellow, a coral and an indigo) so they read at a glance on a satellite map. Each is a
 * list of [tag, attributes] drawn over a coloured disc. */
const INK = "#1b2442", BLUSH = "#ff7f7f";
const FACES = {
  happy: ["#3ccf7a", [
    ["ellipse", { cx: 8.3, cy: 9.6, rx: 1.5, ry: 2, fill: INK }], ["ellipse", { cx: 15.7, cy: 9.6, rx: 1.5, ry: 2, fill: INK }],
    ["circle", { cx: 5, cy: 14, r: 1.7, fill: BLUSH, opacity: 0.6 }], ["circle", { cx: 19, cy: 14, r: 1.7, fill: BLUSH, opacity: 0.6 }],
    ["path", { d: "M6.6 13.2Q12 21.6 17.4 13.2Z", fill: INK }], ["path", { d: "M9.4 17.4Q12 15.2 14.6 17.4Q12 19.6 9.4 17.4Z", fill: "#ff8a8a" }]]],
  content: ["#ffc93d", [
    ["ellipse", { cx: 8.3, cy: 9.8, rx: 1.4, ry: 1.9, fill: INK }], ["ellipse", { cx: 15.7, cy: 9.8, rx: 1.4, ry: 1.9, fill: INK }],
    ["circle", { cx: 5, cy: 14, r: 1.6, fill: BLUSH, opacity: 0.55 }], ["circle", { cx: 19, cy: 14, r: 1.6, fill: BLUSH, opacity: 0.55 }],
    ["path", { d: "M7.8 14.2Q12 18.6 16.2 14.2", fill: "none", stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }]]],
  tired: ["#ff7a5c", [
    ["path", { d: "M6.4 10.4h3.8M13.8 10.4h3.8", fill: "none", stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }],
    ["ellipse", { cx: 12, cy: 16.4, rx: 2.3, ry: 3, fill: INK }],
    ["path", { d: "M19.6 3.2Q22 6.2 19.6 8Q17.2 6.2 19.6 3.2Z", fill: "#8fdcff", stroke: INK, "stroke-width": 0.6 }]]],
  asleep: ["#5b6bdc", [
    ["path", { d: "M6.6 10.6Q8.4 12.6 10.2 10.6M13.8 10.6Q15.6 12.6 17.4 10.6", fill: "none", stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }],
    ["path", { d: "M10.4 16h3.2", fill: "none", stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }],
    ["path", { d: "M15.4 3.6h3.8l-3.8 4.2h3.8", fill: "none", stroke: "#fff", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round" }]]],
};
export function icon(name, cls = "ic") {
  const svg = document.createElementNS(SVG_NS, "svg"), face = FACES[name];
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", face ? cls + " face" : cls); svg.setAttribute("aria-hidden", "true");
  const add = (tag, attrs) => { const n = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); svg.append(n); };
  if (face) {
    add("circle", { cx: 12, cy: 12, r: 11, fill: face[0], stroke: "rgba(27,36,66,.35)", "stroke-width": 1 });
    for (const [tag, attrs] of face[1]) add(tag, attrs);
    return svg;
  }
  for (const d of ICONS[name] || ICONS.sun) add("path", { d });
  return svg;
}
