// These functions are stringified and run inside the page by the visual audit.
// collectText() reports where every piece of visible text sits and what colour
// it is; the caller then samples the real painted pixels behind those boxes, so
// gradients, sprites and translucent layers are measured rather than guessed.

export function collectText() {
  const label = (el) => {
    const cls =
      el.className && typeof el.className === "string"
        ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".")
        : "";
    return el.tagName.toLowerCase() + cls;
  };

  const items = [];
  for (const el of document.querySelectorAll("body *")) {
    const textNodes = [...el.childNodes].filter(
      (n) => n.nodeType === 3 && n.textContent.trim(),
    );
    if (!textNodes.length) continue;

    const cs = getComputedStyle(el);
    if (
      cs.visibility === "hidden" ||
      cs.display === "none" ||
      +cs.opacity === 0
    )
      continue;
    // Decoration carries no meaning, so WCAG's text rules do not apply to it.
    if (el.closest('[aria-hidden="true"]')) continue;

    // Union of the glyph line boxes, clipped to the viewport.
    let box = null;
    for (const node of textNodes) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        box = box
          ? {
              left: Math.min(box.left, r.left),
              top: Math.min(box.top, r.top),
              right: Math.max(box.right, r.right),
              bottom: Math.max(box.bottom, r.bottom),
            }
          : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }
    }
    if (!box) continue;
    const left = Math.max(0, box.left);
    const top = Math.max(0, box.top);
    const right = Math.min(window.innerWidth, box.right);
    const bottom = Math.min(window.innerHeight, box.bottom);
    if (right - left < 2 || bottom - top < 2) continue;

    // Text sitting under a modal backdrop is dimmed on purpose and nobody is
    // reading it, so hit-test a few points and skip anything covered over.
    const visibleAt = ([px, py]) => {
      const hit = document.elementFromPoint(px, py);
      return hit === el || el.contains(hit);
    };
    const probes = [
      [(left + right) / 2, (top + bottom) / 2],
      [left + 2, (top + bottom) / 2],
      [right - 2, (top + bottom) / 2],
    ];
    if (!probes.some(visibleAt)) continue;

    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    items.push({
      selector: label(el),
      sample: textNodes
        .map((n) => n.textContent.trim())
        .join(" ")
        .slice(0, 40),
      color: cs.color,
      size,
      weight,
      required: size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5,
      rect: { x: left, y: top, width: right - left, height: bottom - top },
    });
  }
  return items;
}

// Blanks out glyphs so a screenshot shows only what is painted behind them.
export function hideText() {
  const style = document.createElement("style");
  style.id = "audit-hide-text";
  style.textContent =
    "*, *::before, *::after { color: transparent !important;" +
    " -webkit-text-fill-color: transparent !important;" +
    " text-shadow: none !important; caret-color: transparent !important; }";
  document.head.appendChild(style);
  return true;
}

export function showText() {
  document.getElementById("audit-hide-text")?.remove();
  return true;
}

export function layoutReport() {
  const doc = document.scrollingElement;
  const label = (el) =>
    el.tagName.toLowerCase() +
    (typeof el.className === "string" && el.className.trim()
      ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
      : "");
  return {
    horizontalScroll: doc.scrollWidth - doc.clientWidth,
    overflow: [...document.querySelectorAll("body *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > window.innerWidth + 1;
      })
      .slice(0, 8)
      .map((el) => label(el)),
    statBars: [...document.querySelectorAll(".stat i")].map(
      (i) => getComputedStyle(i).backgroundColor,
    ),
    focusRing: (() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      return {
        selector: label(el),
        outlineColor: cs.outlineColor,
        outlineWidth: cs.outlineWidth,
        outlineStyle: cs.outlineStyle,
      };
    })(),
  };
}
