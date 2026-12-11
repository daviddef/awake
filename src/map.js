/* The map: satellite imagery with the sun's real shadow across it, a pin for each person (ringed by how their hour is for this
 * meeting), and dashed lines from the first place to the others (the map is centred on that first place, "me"). It is the Record Atlas look, drawn with Leaflet.
 *
 * Leaflet is loaded by index.html from a CDN. If it did not load (offline, blocked) createMap returns null and the page works
 * exactly as before without a map. Everything on the map is drawn from DOM nodes with textContent, never innerHTML, because place
 * names come from the link a visitor was sent. The map only DISPLAYS what the timeline already decided; it never decides an hour. */
import { sunAt, altitudeDeg, shadeAlpha } from "./sun.js?v=3796d8f3d4";
import { gcArc, coverBox } from "./geo.js?v=3796d8f3d4";
import { icon } from "./icons.js?v=3796d8f3d4";

const TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ATTRIBUTION = "Imagery &copy; Esri, Maxar, Earthstar Geographics";   // a fixed string of ours, not user text
const CELL = 8;                                                              // the shadow is drawn in 8-pixel cells
const COPIES = [-360, 0, 360];                                               // the world repeats; pins and lines are drawn in each copy

const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

export function createMap(host, { onPick, onRemoveMe, onStory } = {}) {
  const L = typeof window !== "undefined" && window.L;
  if (!L || !host) return null;
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // How far out it may zoom: far enough that a narrow phone can show the whole world (256 px at zoom 0), never so far out that a wide screen repeats it.
  const minZoomFor = () => Math.max(0, Math.min(1, Math.log2(Math.max(host.clientWidth, 1) / 256) - 1));
  const map = L.map(host, { zoomControl: false, minZoom: minZoomFor(), maxZoom: 12, worldCopyJump: true, zoomSnap: 0.25, attributionControl: true, zoomAnimation: !calm, fadeAnimation: !calm, markerZoomAnimation: !calm })
    .setView([25, 15], 2);
  L.tileLayer(TILES, { attribution: ATTRIBUTION, maxNativeZoom: 12, maxZoom: 12 }).addTo(map);

  map.on("resize", () => map.setMinZoom(minZoomFor()));

  /* ---- the shadow of the night ---- */
  map.createPane("night").style.zIndex = 250;
  map.getPane("night").style.pointerEvents = "none";
  let sun = sunAt(Date.now()), nightOn = true, raf = 0;
  const Night = L.Layer.extend({
    onAdd(m) {
      this._m = m; const c = this._c = document.createElement("canvas");
      c.style.cssText = "position:absolute;pointer-events:none"; c.setAttribute("aria-hidden", "true");
      m.getPane("night").appendChild(c); m.on("moveend zoomend resize viewreset", this.draw, this); this.draw();
    },
    onRemove(m) { m.off("moveend zoomend resize viewreset", this.draw, this); this._c.remove(); },
    draw() {
      const m = this._m, c = this._c, size = m.getSize(), w = Math.ceil(size.x / CELL), h = Math.ceil(size.y / CELL);
      if (!(w > 0 && h > 0)) return;                                         // the map has no size yet (still hidden or collapsed)
      L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0]));
      c.width = w; c.height = h; c.style.width = size.x + "px"; c.style.height = size.y + "px";
      const ctx = c.getContext("2d"), img = ctx.createImageData(w, h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const ll = m.containerPointToLatLng([i * CELL + CELL / 2, j * CELL + CELL / 2]), alt = altitudeDeg(ll.lat, ll.lng, sun), o = (j * w + i) * 4;
        const twilight = alt > -3 && alt < 4;                                // a faint warm-violet edge where the sun is setting
        img.data[o] = twilight ? 60 : 6; img.data[o + 1] = twilight ? 30 : 10; img.data[o + 2] = twilight ? 60 : 34;
        img.data[o + 3] = Math.round(shadeAlpha(alt) * 255);
      }
      ctx.putImageData(img, 0, 0);
    },
  });
  const night = new Night().addTo(map);
  const redraw = () => { if (!nightOn || raf) return; raf = requestAnimationFrame(() => { raf = 0; night.draw(); }); };   // dragging the meeting moves the shadow, at most once a frame

  /* ---- pins and lines ---- */
  const lines = L.layerGroup().addTo(map), pinLayer = L.layerGroup().addTo(map);
  let pins = [], built = "", points = [], lineSets = [];

  function pinNode(name) {
    const root = node("div", "pin t0 placed"), lead = node("span", "lead"), dot = node("span", "dot"), lab = node("span", "lab"), nm = node("b", "pn", name), tm = node("span", "pt"), zn = node("span", "pz"), dd = node("i", "pd"), mood = node("span", "mood"), nw = node("span", "nw"), wx = node("span", "pwx");
    const rm = node("button", "pmrm", "\u00d7"); rm.type = "button"; rm.hidden = true; rm.title = "Take me out: I am planning for other people"; rm.setAttribute("aria-label", "Remove me from this plan");
    rm.addEventListener("click", e => { e.stopPropagation(); if (onRemoveMe) onRemoveMe(); });
    rm.addEventListener("keydown", e => e.stopPropagation());
    const sty = node("button", "sty"); sty.type = "button"; sty.append(icon("story")); sty.title = `The story of ${name}: who ruled the ground, and its flags`; sty.setAttribute("aria-label", `The story of ${name}`);
    sty.addEventListener("keydown", e => e.stopPropagation());
    const sc = node("span", "sc"); sc.append(icon("school")); sc.hidden = true;
    const hd = node("span", "hd"); hd.append(icon("holiday")); hd.hidden = true;
    nw.append(icon("news")); nw.hidden = true; nw.title = "Headlines for this place: tap the card"; wx.hidden = true; const top = node("span", "ptop"), meta = node("span", "pmeta"); top.append(nm, wx); meta.append(zn, dd); lab.append(mood, top, tm, meta, nw, rm, sty, hd, sc); root.append(lead, dot, lab); root.setAttribute("role", "button"); root.tabIndex = 0;
    return { root, lab, lead, tm, zn, dd, mood, nw, rm, sty, hd, sc, wx };
  }

  function rebuild(places) {
    lines.clearLayers(); pinLayer.clearLayers(); pins = []; points = []; lineSets = [];
    places.forEach((p, i) => {
      if (!p.pt) { pins.push(null); return; }
      points.push(p.pt);
      const copies = COPIES.map(shift => {
        const parts = pinNode(p.name);
        parts.sty.addEventListener("click", e => { e.stopPropagation(); if (onStory) onStory(i); });
        if (onPick) {
          parts.root.addEventListener("click", () => onPick(i));
          parts.root.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(i); } });
        }
        parts.marker = L.marker([p.pt.lat, p.pt.lon + shift], { icon: L.divIcon({ html: parts.root, className: "", iconSize: [0, 0] }), keyboard: false, interactive: !!onPick, zIndexOffset: 1000 - i }).addTo(pinLayer);
        return parts;
      });
      pins.push(copies);
      if (i > 0 && places[0].pt && places[0].me) {         // lines run from "me"; with no me there is no centre to draw them from
        const arc = gcArc(places[0].pt, p.pt, 48);
        const mid = arc[Math.floor(arc.length / 2)][1];
        for (const shift of COPIES) lineSets.push({ mid: mid + shift, poly: L.polyline(arc.map(([la, lo]) => [la, lo + shift]), { color: "#ffffff", weight: 2, opacity: 0.75, dashArray: "2 7", lineCap: "round", interactive: false }).addTo(lines) });
      }
    });
  }

  /** A pin in the right half of the map writes its label to the left of the dot, so it is never cut off by the edge. */
  function flipPins() {
    const w = host.clientWidth;
    for (const copies of pins) for (const { root, marker } of copies || []) root.classList.toggle("flip", map.latLngToContainerPoint(marker.getLatLng()).x > w * 0.55);
  }
  /** A label is a card that can be wider than the gap between two places, so they cannot all sit beside their own dot. The dot always stays on
   *  the place; each label goes where it covers no other label, no dot and (softly) none of the map's buttons: beside its dot if there is
   *  room, else further out in one of eight directions, and a thin line joins it back to the dot. Run again whenever the view or the text changes. */
  const DIRS = [[1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [0, -1], [0, 1]];
  function spreadPins() {
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    const hr = host.getBoundingClientRect(), shown = [];
    pins.forEach((copies, i) => (copies || []).forEach(q => {
      if (q.root.style.display === "none") return;
      const pt = map.latLngToContainerPoint(q.marker.getLatLng());
      shown.push({ q, i, x: pt.x, y: pt.y, w: q.lab.offsetWidth, h: q.lab.offsetHeight });
    }));
    const walls = [...(host.parentElement ? host.parentElement.querySelectorAll(".rail,.chip,.edge,.finder") : [])]
      .map(e => { const r = e.getBoundingClientRect(); return { l: r.left - hr.left, t: r.top - hr.top, r: r.right - hr.left, b: r.bottom - hr.top }; })
      .filter(r => r.r > r.l && r.b > r.t);
    const dots = shown.map(s => ({ l: s.x - 9, t: s.y - 9, r: s.x + 9, b: s.y + 9 })), taken = [];
    const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    shown.sort((a, b) => a.i - b.i);          // the first place (me) chooses first
    for (const s of shown) {
      const preferRight = s.x <= W * 0.55; let best = null;
      for (const d of [14, 34, 60, 90]) for (const [dx, dy] of DIRS) {
        const cx = s.x + dx * d + (Math.abs(dx) > 0.2 ? Math.sign(dx) * s.w / 2 : 0), cy = s.y + dy * d + (Math.abs(dy) > 0.2 ? Math.sign(dy) * s.h / 2 : 0);
        const l0 = cx - s.w / 2, t0 = cy - s.h / 2;
        const l = Math.min(Math.max(l0, 4), Math.max(4, W - s.w - 4)), t = Math.min(Math.max(t0, 4), Math.max(4, H - s.h - 4));
        const r = { l, t, r: l + s.w, b: t + s.h };
        let cost = d * 0.6 + (Math.abs(l - l0) + Math.abs(t - t0)) * 3 + (dx === 0 || dx > 0 === preferRight ? 0 : 6) + (dy !== 0 ? 2 : 0);
        for (const o of taken) cost += area(r, o) * 10;
        for (const o of dots) cost += area(r, o) * 10;
        for (const o of walls) cost += area(r, o) * 2;
        if (!best || cost < best.cost) best = { cost, r };
      }
      taken.push(best.r);
      const { r } = best, nx = Math.min(Math.max(s.x, r.l), r.r), ny = Math.min(Math.max(s.y, r.t), r.b), dist = Math.hypot(nx - s.x, ny - s.y);
      s.q.lab.style.left = (r.l - s.x) + "px"; s.q.lab.style.top = (r.t - s.y) + "px";
      s.q.lead.style.display = dist < 9 ? "none" : "";
      if (dist >= 9) { s.q.lead.style.width = dist + "px"; s.q.lead.style.transform = `rotate(${Math.atan2(ny - s.y, nx - s.x)}rad)`; }
    }
  }
  /** The world repeats, but a person should appear once: of each pin's copies show only the one nearest the middle of the view
   *  (so with me in the middle, everyone is shown the short way round and no name is printed twice). Lines likewise. */
  function oneCopy() {
    const c = map.getCenter().lng;
    for (const copies of pins) {
      if (!copies) continue;
      let best = 0; copies.forEach((q, k) => { if (Math.abs(q.marker.getLatLng().lng - c) < Math.abs(copies[best].marker.getLatLng().lng - c)) best = k; });
      copies.forEach((q, k) => { q.root.style.display = k === best ? "" : "none"; });
    }
    // the three copies of one line are consecutive in lineSets
    for (let i = 0; i < lineSets.length; i += COPIES.length) {
      const grp = lineSets.slice(i, i + COPIES.length); let best = 0;
      grp.forEach((q, k) => { if (Math.abs(q.mid - c) < Math.abs(grp[best].mid - c)) best = k; });
      grp.forEach((q, k) => q.poly.setStyle({ opacity: k === best ? 0.75 : 0 }));
    }
  }
  map.on("moveend zoomend resize", () => { oneCopy(); flipPins(); spreadPins(); });

  /** The map is centred on the first place (the one the lines start from: "me") and zoomed so the farthest person is still in view,
   *  whichever way they lie, so everyone sits around me rather than the map being fitted to the pack. */
  function fit() {
    if (!points.length) { map.setView([25, 15], 2, { animate: false }); return; }
    const me = points[0], wide = host.clientWidth > 700;
    if (points.length === 1) { map.setView([me.lat, me.lon], 4, { animate: false }); return; }
    // Fit the places, not the world: the tightest box that holds them and their lines, centred in the frame. A box that is only a few degrees
    // across is given a little room so two neighbouring towns do not zoom to street level.
    // The box holds the dotted lines as well as the pins, so nothing runs off the edge: the line from the first place to each other
    // place takes the short way round the globe, which is not always the short way across a flat map.
    const shown = [...points]; if (lineSets.length) for (const o of points.slice(1)) for (const [la, lo] of gcArc(me, o, 24)) shown.push({ lat: la, lon: lo });
    const c = coverBox(shown), padLon = Math.max(0, (4 - c.lonSpan) / 2), padLat = Math.max(0, (4 - (c.north - c.south)) / 2);
    const box = L.latLngBounds([Math.max(-82, c.south - padLat), c.west - padLon], [Math.min(82, c.north + padLat), c.east + padLon]);
    // The room around it covers the search box above, the meeting chip below and the buttons at the side.
    // On a phone the search box is ABOVE the map (not over it) and the map is only about 210 to 280px tall, so the room kept clear is the
    // button row at the top and the chip at the bottom, and never more than about 60% of the height: with too much, the space left for the
    // places went to nothing and the map zoomed in on empty sea.
    const phone = window.matchMedia && window.matchMedia("(max-width:640px)").matches;
    const padX = wide ? 110 : phone ? 36 : 40;
    let padTop = wide ? 120 : phone ? 50 : 130, padBottom = wide ? 90 : phone ? 72 : 120;
    const maxPad = host.clientHeight * 0.6;
    if (padTop + padBottom > maxPad && host.clientHeight > 0) { const k = maxPad / (padTop + padBottom); padTop *= k; padBottom *= k; }
    const zoom = Math.min(6, Math.max(map.getMinZoom(), map.getBoundsZoom(box, false, L.point(padX * 2, padTop + padBottom))));
    const centre = box.getCenter();
    map.setView(map.unproject(map.project(centre, zoom).add([0, (padBottom - padTop) / 2]), zoom), zoom, { animate: false });
  }

  return {
    /** view = { places: [{ name, pt: {lat, lon, approx} | null, tier: 0-3, time, day, tip }], sunMs }. Rebuilds the pins when the set of places changed
     *  (and fits them in view), else only updates their text and the shadow, which is what dragging the meeting needs. */
    update(view) {
      const key = view.places.map(p => `${p.name}|${p.me ? "me" : ""}|${p.pt ? p.pt.lat + "," + p.pt.lon : "-"}`).join(";");
      const changed = key !== built;
      if (changed) { built = key; rebuild(view.places); fit(); }
      view.places.forEach((p, i) => (pins[i] || []).forEach(parts => {
        const { root, tm, zn, dd, mood, nw, rm, hd, sc, wx } = parts;
        wx.hidden = !p.wx; if (p.wx) { if (parts.wxIc !== p.wx.icon) { parts.wxIc = p.wx.icon; wx.replaceChildren(icon(p.wx.icon), node("b", "", "")); } wx.lastChild.textContent = p.wx.temp + "\u00b0"; wx.title = p.wx.title; }
        nw.hidden = !p.news; rm.hidden = !p.me; sc.hidden = !p.sch; if (p.sch) { sc.title = p.sch.title; sc.dataset.l = p.sch.level; } hd.hidden = !p.hol; if (p.hol) { hd.title = p.hol.title; hd.dataset.l = p.hol.level; }
        if (parts.face !== p.mood) { parts.face = p.mood; mood.replaceChildren(icon(p.mood || "content")); }
        root.className = `pin t${p.tier}${p.pt && p.pt.approx ? " approx" : ""}${p.me ? " me" : ""} placed`;
        tm.textContent = p.time; zn.textContent = p.zone || ""; dd.textContent = p.day || ""; dd.dataset.s = String(p.dshift || 0); root.setAttribute("aria-label", `${p.tip || `${p.name}, ${p.time}`}. Show it in other time zones`);
      }));
      oneCopy(); flipPins(); spreadPins(); sun = sunAt(view.sunMs); redraw();
    },
    fit, redraw,
    zoomIn() { map.zoomIn(); }, zoomOut() { map.zoomOut(); },
    setNight(on) { nightOn = !!on; if (nightOn) night.addTo(map); else map.removeLayer(night); return nightOn; },
    get night() { return nightOn; },
    invalidate() { map.invalidateSize(); },
    get hasPins() { return points.length > 0; },
  };
}
