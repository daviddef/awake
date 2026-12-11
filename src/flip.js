/* A split-flap ("flip") clock card: the old-school kind with a black card, white digits, a line across the middle and a small notch on top.
 * flipCard() returns { el, set(text) }; set() turns the card over to the new text (no animation the first time, or when motion is reduced). */
const make = (cls, tag = "div") => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const half = cls => { const h = make(cls), b = make("", "b"); h.append(b); return { h, b }; };

export function flipCard() {
  const root = make("fcard"), up = half("fh up"), dn = half("fh dn"), ft = half("fl top"), fb = half("fl bot"), lab = make("fam", "i");
  root.append(up.h, dn.h, ft.h, fb.h, lab);
  let cur = null, timer = 0;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const all = t => { up.b.textContent = dn.b.textContent = ft.b.textContent = fb.b.textContent = t; };
  const settle = () => { clearTimeout(timer); root.classList.remove("go"); dn.b.textContent = ft.b.textContent = fb.b.textContent = up.b.textContent; };
  function set(t, tag = "") {
    lab.textContent = tag; lab.hidden = !tag;
    if (t === cur) return;
    if (root.classList.contains("go")) settle();
    const old = cur; cur = t;
    if (old === null || reduced() || document.hidden) { all(t); return; }
    up.b.textContent = t; fb.b.textContent = t; dn.b.textContent = old; ft.b.textContent = old;
    void root.offsetWidth; root.classList.add("go");
    timer = setTimeout(settle, 620);
  }
  return { el: root, set };
}
