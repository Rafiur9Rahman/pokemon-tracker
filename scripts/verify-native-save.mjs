// Proves the built Windows app actually keeps a collection, which browser
// tests cannot: the browser stores to localStorage, the app stores to a file
// through Rust. This launches the real executable, clicks real tiles, reads
// the file Rust wrote, restarts the app, and checks the collection came back.
//
//   npm run verify:native
//
// The app's own save file is snapshotted before the run and restored after, so
// a verification run never costs you your collection.
import { spawn, execSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  copyFileSync,
} from "node:fs";
import { join } from "node:path";
import { attach } from "./lib/cdp.mjs";

const IDENTIFIER = "com.rafiu.pokemontracker";
// Defaults to the build output; --exe points it at an installed copy instead,
// because "the build works" and "the thing you installed works" are different
// claims.
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const EXE = arg(
  "exe",
  join(process.cwd(), "src-tauri", "target", "release", "pokemon-tracker.exe"),
);
const DATA_DIR = join(process.env.APPDATA ?? "", IDENTIFIER);
const SAVE = join(DATA_DIR, "collection.json");
const BACKUP = join(DATA_DIR, "collection.backup.json");
const PORT = 9455;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Version 2 keys each species with its own timestamp; version 1 was a plain
// list. An older file can still be on disk, so read either shape.
const caughtFrom = (doc) => {
  if (doc?.version === 2 && doc.entries)
    return Object.entries(doc.entries)
      .filter(([, e]) => e?.c)
      .map(([id]) => Number(id))
      .sort((a, b) => a - b);
  return [...(doc?.caught ?? [])].sort((a, b) => a - b);
};
const say = (ok, message) =>
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${message}`);
let failures = 0;
const check = (ok, message) => {
  if (!ok) failures++;
  say(ok, message);
};

function startApp() {
  const child = spawn(EXE, [], {
    env: {
      ...process.env,
      // WebView2 reads this and opens the DevTools protocol, which is how we
      // can click things in a window that has no automation API of its own.
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
    stdio: "ignore",
    detached: false,
  });
  return child;
}

function stopApp(child) {
  try {
    execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
  } catch {
    child.kill("SIGKILL");
  }
}

async function connect() {
  const page = await attach({ port: PORT, timeoutMs: 40000 });
  // Wait for the catalogue to finish loading before touching anything.
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const ready = await evaluate(
      page,
      () => document.querySelectorAll(".pokemon-tile").length,
    );
    if (ready > 0) return page;
    await wait(400);
  }
  throw new Error("The app window never rendered its collection grid.");
}

async function evaluate(page, fn, ...args) {
  const expression = `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`;
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails)
    throw new Error(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    );
  return result.value;
}

// The welcome dialog appears on a first run and sits over the grid.
async function dismissIntro(page) {
  await evaluate(page, () => {
    const start = [...document.querySelectorAll(".intro-body button")].find(
      (b) => /start collecting/i.test(b.textContent ?? ""),
    );
    start?.click();
  });
  await wait(300);
}

async function main() {
  if (!existsSync(EXE))
    throw new Error(`No built executable at ${EXE}. Run: npm run tauri build`);

  // Snapshot whatever is already saved so the run is non-destructive.
  mkdirSync(DATA_DIR, { recursive: true });
  const snapshot = [SAVE, BACKUP]
    .filter(existsSync)
    .map((path) => ({ path, bytes: readFileSync(path) }));
  console.log(`Verifying: ${EXE}`);
  console.log(
    snapshot.length
      ? `Snapshotted ${snapshot.length} existing save file(s); they will be restored.`
      : "No existing save found; starting from empty.",
  );
  for (const { path } of snapshot) rmSync(path);
  if (existsSync(SAVE)) rmSync(SAVE);
  if (existsSync(BACKUP)) rmSync(BACKUP);

  const wanted = [1, 4, 7];
  let app = startApp();
  try {
    console.log("\nFirst run: mark a few species caught.");
    let page = await connect();
    await dismissIntro(page);
    check(
      (await evaluate(
        page,
        () => document.querySelectorAll(".pokemon-tile.is-caught").length,
      )) === 0,
      "a fresh install opens with an empty collection",
    );

    // Tile labels read "Bulbasaur, #0001, not caught", so the dex number
    // identifies a tile unambiguously.
    await evaluate(
      page,
      (ids) => {
        for (const id of ids) {
          const dex = `#${String(id).padStart(4, "0")}`;
          const tile = [...document.querySelectorAll(".pokemon-tile")].find(
            (t) => t.getAttribute("aria-label")?.includes(dex),
          );
          tile?.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              detail: 1,
            }),
          );
        }
      },
      wanted,
    );
    await wait(1500);

    check(
      existsSync(SAVE),
      "Rust wrote collection.json to the app data folder",
    );
    const onDisk = existsSync(SAVE)
      ? JSON.parse(readFileSync(SAVE, "utf8"))
      : {};
    const stored = caughtFrom(onDisk);
    check(
      onDisk.version === 2,
      `the file is written as version ${onDisk.version}`,
    );
    check(
      wanted.every((id) => stored.includes(id)),
      `the file contains the species that were clicked (${stored.join(", ")})`,
    );

    await page.close();
    stopApp(app);
    await wait(1500);

    console.log("\nSecond run: the collection should come back.");
    app = startApp();
    page = await connect();
    await dismissIntro(page);
    const restored = await evaluate(page, () =>
      [...document.querySelectorAll(".pokemon-tile.is-caught")].map((t) =>
        t.getAttribute("aria-label"),
      ),
    );
    check(
      restored.length === wanted.length,
      `${restored.length} of ${wanted.length} caught species survived a restart`,
    );
    await page.close();
  } finally {
    stopApp(app);
    await wait(500);
    for (const path of [SAVE, BACKUP]) if (existsSync(path)) rmSync(path);
    for (const { path, bytes } of snapshot) writeFileSync(path, bytes);
    if (snapshot.length) console.log("\nRestored your original save files.");
  }

  console.log(
    failures ? `\n${failures} check(s) failed.\n` : "\nNative save verified.\n",
  );
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
