// Drives the running preview in a headless browser, walks the app through the
// states milestone 1 asks about, saves a screenshot of each, and reports every
// piece of text that fails its WCAG AA contrast requirement.
//
//   npm run audit                      (against http://127.0.0.1:1420)
//   npm run audit -- --url=... --show  (custom server, visible browser)
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { launch, newPage } from "./lib/cdp.mjs";
import {
  collectText,
  hideText,
  showText,
  layoutReport,
} from "./lib/contrast-probe.mjs";
import { decodePng, sampleRect } from "./lib/png.mjs";

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const URL_BASE = arg("url", "http://127.0.0.1:1420/");
const OUT = arg("out", join(process.cwd(), ".cache", "audit"));
const HEADLESS = !process.argv.includes("--show");

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, mobile: false },
  { name: "phone", width: 390, height: 844, mobile: true },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Small click helper: finds a node by aria-label or selector and clicks it the
// way a person would, including the ctrl-click that opens species details.
const clickIn = (selector, { ctrl = false, index = 0 } = {}) => {
  const nodes = [...document.querySelectorAll(selector)];
  const el = nodes[index];
  if (!el) return false;
  el.scrollIntoView({ block: "center" });
  el.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      detail: 1,
      ctrlKey: ctrl,
    }),
  );
  return true;
};

const parseColor = (value) => {
  const m = String(value).match(
    /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?/i,
  );
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
};
const composite = (fg, bg) =>
  [0, 1, 2].map((i) => Math.round(fg[i] * fg[3] + bg[i] * (1 - fg[3])));
const luminance = ([r, g, b]) => {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const STEPS = [
  { id: "00-welcome", async run() {}, keepIntro: true },
  { id: "01-home", async run() {} },
  {
    id: "02-caught",
    // Mark a few species so caught vs uncaught vs selected can be compared.
    async run(page) {
      await page.evaluate((fn) => {
        const click = eval(`(${fn})`);
        for (const i of [0, 1, 4, 5, 8, 12, 13])
          click(".pokemon-tile", { index: i });
      }, clickIn.toString());
      await sleep(350);
    },
  },
  {
    id: "03-details",
    async run(page) {
      await page.evaluate(
        (fn) => eval(`(${fn})`)(".pokemon-tile", { ctrl: true, index: 5 }),
        clickIn.toString(),
      );
      await sleep(500);
    },
    close: true,
  },
  {
    id: "04-details-shiny-forms",
    async run(page) {
      await page.evaluate(
        (fn) => eval(`(${fn})`)(".pokemon-tile", { ctrl: true, index: 25 }),
        clickIn.toString(),
      );
      await sleep(400);
      await page.evaluate(
        (fn) => eval(`(${fn})`)(".form-tabs button", { index: 1 }),
        clickIn.toString(),
      );
      await sleep(300);
    },
    close: true,
  },
  {
    id: "05-game-notes",
    async run(page) {
      await page.evaluate(
        (fn) => eval(`(${fn})`)(".pokemon-tile", { ctrl: true, index: 5 }),
        clickIn.toString(),
      );
      await sleep(400);
      // Scope to the modal: the sidebar preview renders its own badge set,
      // and on phone widths that copy is hidden.
      await page.evaluate(
        (fn) => eval(`(${fn})`)(".modal .game", { index: 0 }),
        clickIn.toString(),
      );
      await sleep(300);
      await page.evaluate(() => {
        const note = document.querySelector(".modal .game-detail");
        if (note) note.scrollIntoView({ block: "center" });
      });
      await sleep(200);
    },
    close: true,
  },
  {
    id: "06-box-overview",
    async run(page) {
      await page.evaluate(
        (fn) => eval(`(${fn})`)(".nav-item", { index: 1 }),
        clickIn.toString(),
      );
      await sleep(400);
    },
    close: true,
  },
  {
    id: "07-settings",
    async run(page) {
      await page.evaluate(() => {
        const el = [...document.querySelectorAll(".nav-item")].find((b) =>
          /settings/i.test(b.textContent),
        );
        el?.click();
      });
      await sleep(400);
    },
    close: true,
  },
  {
    id: "08-search-filter",
    async run(page) {
      await page.evaluate(() => {
        const input = document.querySelector(
          'input[aria-label="Search Pokémon"]',
        );
        if (!input) return;
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        ).set;
        setter.call(input, "char");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await sleep(400);
    },
  },
  {
    id: "11-mobile-nav",
    // The drawer was never captured before, which is exactly how a sidebar
    // that could not scroll to its own Settings button reached production.
    async run(page) {
      await openMobileNav(page);
      await sleep(400);
      const reach = await page.evaluate(() => {
        const sidebar = document.querySelector(".sidebar");
        if (!sidebar || getComputedStyle(sidebar).visibility === "hidden")
          return null;
        const items = [...sidebar.querySelectorAll(".nav-item")];
        const settings = items.find((b) =>
          /settings/i.test(b.textContent ?? ""),
        );
        if (!settings) return { found: false };
        const r = settings.getBoundingClientRect();
        const style = getComputedStyle(sidebar);
        return {
          found: true,
          bottom: Math.round(r.bottom),
          viewport: window.innerHeight,
          visibleWithoutScrolling: r.bottom <= window.innerHeight + 1,
          scrollable: /auto|scroll/.test(style.overflowY),
          scrollHeight: sidebar.scrollHeight,
          clientHeight: sidebar.clientHeight,
        };
      });
      return reach;
    },
  },
  {
    id: "10-footer",
    // The disclaimer sits below the fold, and only what is on screen gets
    // measured, so scroll it into view before judging it.
    async run(page) {
      await page.evaluate(() => {
        document
          .querySelector(".page-footer")
          ?.scrollIntoView({ block: "end" });
      });
      await sleep(400);
    },
  },
  {
    id: "09-focus-ring",
    async run(page) {
      await page.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
      });
      await page.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
      });
      await page.evaluate(() => {
        const tile = document.querySelectorAll(".pokemon-tile")[3];
        tile?.focus();
      });
      await sleep(250);
    },
  },
];

const openMobileNav = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[aria-label="Open navigation"]');
    if (el && getComputedStyle(el).display !== "none") el.click();
  });

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const browser = await launch({ headless: HEADLESS });
  const failures = [];
  const notes = [];
  let checked = 0;

  for (const vp of VIEWPORTS) {
    const page = await newPage(browser, vp);
    for (const step of STEPS) {
      await page.goto(URL_BASE);
      await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));
      if (step.keepIntro) {
        // The browser profile persists across steps, so forget the dismissal
        // to see the first-run state again.
        await page.evaluate(() => {
          try {
            localStorage.removeItem("pokemon-tracker.intro.v1");
          } catch {}
          location.reload();
        });
        await sleep(1200);
      }
      if (!step.keepIntro) {
        await page.evaluate(() => {
          const start = [
            ...document.querySelectorAll(".intro-body button"),
          ].find((b) => /start collecting/i.test(b.textContent ?? ""));
          start?.click();
        });
        await sleep(250);
      }
      if (step.id === "06-box-overview" || step.id === "07-settings")
        await openMobileNav(page);
      const stepResult = await step.run(page);
      if (stepResult && step.id.startsWith("11")) {
        if (!stepResult.found) {
          notes.push(
            `${vp.name}/${step.id}: Settings is NOT in the navigation`,
          );
        } else {
          const overflows = stepResult.scrollHeight > stepResult.clientHeight;
          notes.push(
            `${vp.name}/${step.id}: Settings ends at ${stepResult.bottom}px of ` +
              `${stepResult.viewport}px` +
              (stepResult.visibleWithoutScrolling ? "" : " (below the fold)") +
              `; sidebar ${overflows ? "overflows" : "fits"} and is ` +
              `${stepResult.scrollable ? "scrollable" : "NOT SCROLLABLE"}`,
          );
        }
      }

      const shot = await page.screenshot();
      writeFileSync(join(OUT, `${vp.name}-${step.id}.png`), shot);

      const layout = await page.evaluate(
        (src) => eval(`(${src})`)(),
        layoutReport.toString(),
      );
      const items = await page.evaluate(
        (src) => eval(`(${src})`)(),
        collectText.toString(),
      );

      // Blank the glyphs and photograph what is actually painted behind them.
      await page.evaluate((src) => eval(`(${src})`)(), hideText.toString());
      const bare = decodePng(await page.screenshot());
      await page.evaluate((src) => eval(`(${src})`)(), showText.toString());

      checked += items.length;
      for (const item of items) {
        const bg = sampleRect(bare, item.rect);
        if (!bg) continue;
        const fg = parseColor(item.color);
        if (!fg || fg[3] === 0) continue;
        const solid = fg[3] >= 0.999 ? fg.slice(0, 3) : composite(fg, bg);
        const value = contrast(solid, bg);
        if (value < item.required)
          failures.push({
            view: `${vp.name}/${step.id}`,
            ...item,
            ratio: Math.round(value * 100) / 100,
            background: `rgb(${bg.join(", ")})`,
          });
      }

      if (layout.horizontalScroll > 1)
        notes.push(
          `${vp.name}/${step.id}: page scrolls sideways by ${layout.horizontalScroll}px` +
            (layout.overflow.length
              ? ` (widest: ${layout.overflow.join(", ")})`
              : ""),
        );
      if (step.id.startsWith("03") && layout.statBars.length)
        notes.push(
          `${vp.name}/${step.id}: ${layout.statBars.length} stat bars, ` +
            `${new Set(layout.statBars).size} distinct colours`,
        );
      if (step.id.startsWith("09") && layout.focusRing)
        notes.push(
          `${vp.name}/${step.id}: focus ring on ${layout.focusRing.selector} = ` +
            `${layout.focusRing.outlineWidth} ${layout.focusRing.outlineStyle} ${layout.focusRing.outlineColor}`,
        );
    }
    await page.send("Emulation.clearDeviceMetricsOverride");
  }

  await browser.close();

  // Collapse repeats: the same rule failing in six views is one thing to fix.
  const grouped = new Map();
  for (const f of failures) {
    const key = `${f.selector}|${f.color}|${f.background}`;
    if (!grouped.has(key)) grouped.set(key, { ...f, views: new Set() });
    grouped.get(key).views.add(f.view);
  }
  const rows = [...grouped.values()].sort((a, b) => a.ratio - b.ratio);

  console.log(`\nScreenshots: ${OUT}`);
  console.log(
    `Checked ${checked} rendered text elements across ${VIEWPORTS.length * STEPS.length} views.`,
  );
  for (const note of notes) console.log(`  note: ${note}`);
  if (!rows.length) {
    console.log("\nContrast: all rendered text meets WCAG AA.\n");
    return;
  }
  const jsonPath = arg("json", null);
  if (jsonPath) {
    writeFileSync(
      jsonPath,
      JSON.stringify(
        rows.map((r) => ({ ...r, views: [...r.views] })),
        null,
        2,
      ),
    );
    console.log(`JSON report: ${jsonPath}`);
  }
  console.log(`\n${rows.length} contrast problems (worst first):\n`);
  for (const r of rows) {
    console.log(
      `  ${r.ratio.toFixed(2)}:1 (needs ${r.required}) ${r.selector}\n` +
        `      "${r.sample}" ${r.color} on ${r.background} · ${r.size}px/${r.weight}\n` +
        `      seen in: ${[...r.views].slice(0, 4).join(", ")}`,
    );
  }
  console.log("");
  if (process.argv.includes("--strict")) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
