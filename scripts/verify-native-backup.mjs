// Does backup export and import actually work inside the desktop app?
//
// The browser path is covered by tests, but the app runs in a WebView2 where a
// download started by `<a download>` is a different mechanism entirely, and an
// import goes through a native file picker. Neither had ever been executed.
//
//   npm run verify:backup
//
// Export is checked by watching the download folder for a new file. Import is
// driven by handing the hidden file input a real file through the DevTools
// protocol, which exercises the same code path the picker would, without
// needing to drive a native dialog.
import { spawn, execSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { attach } from "./lib/cdp.mjs";

const IDENTIFIER = "com.rafiu.pokemontracker";
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const EXE = arg(
  "exe",
  join(process.cwd(), "src-tauri", "target", "release", "dexkeeper.exe"),
);
const DATA_DIR = join(process.env.APPDATA ?? "", IDENTIFIER);
const SAVE = join(DATA_DIR, "collection.json");
const BACKUP = join(DATA_DIR, "collection.backup.json");
const DOWNLOADS = join(process.env.USERPROFILE ?? "", "Downloads");
const SCRATCH = join(process.env.TEMP ?? ".", "dexkeeper-backup-check");
const PORT = 9471;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, message) => {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${message}`);
};

const caughtFrom = (doc) =>
  doc?.version === 2 && doc.entries
    ? Object.entries(doc.entries)
        .filter(([, e]) => e?.c)
        .map(([id]) => Number(id))
        .sort((a, b) => a - b)
    : [...(doc?.caught ?? [])].sort((a, b) => a - b);

const backupsIn = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).filter((f) => /^pokemon-collection-.*\.json$/.test(f))
    : [];

function startApp() {
  return spawn(EXE, [], {
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
    stdio: "ignore",
  });
}

function stopApp(child) {
  try {
    execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
  } catch {
    child.kill("SIGKILL");
  }
}

async function evaluate(page, fn, ...args) {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", {
    expression: `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails)
    throw new Error(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    );
  return result.value;
}

async function main() {
  if (!existsSync(EXE))
    throw new Error(`No built executable at ${EXE}. Run: npm run tauri build`);
  console.log(`Verifying: ${EXE}\n`);

  mkdirSync(DATA_DIR, { recursive: true });
  rmSync(SCRATCH, { recursive: true, force: true });
  mkdirSync(SCRATCH, { recursive: true });

  const snapshot = [SAVE, BACKUP]
    .filter(existsSync)
    .map((path) => ({ path, bytes: readFileSync(path) }));
  for (const { path } of snapshot) rmSync(path);
  const before = new Set(backupsIn(DOWNLOADS));

  const app = startApp();
  const exported = [];
  try {
    const page = await attach({ port: PORT, timeoutMs: 40000 });
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (
        await evaluate(
          page,
          () => document.querySelectorAll(".pokemon-tile").length,
        )
      )
        break;
      await wait(400);
    }
    await evaluate(page, () => {
      document.querySelector(".intro-body button")?.click();
    });
    await wait(400);

    // Something to export.
    await evaluate(page, () => {
      for (const dex of ["#0001", "#0004", "#0007"]) {
        const tile = [...document.querySelectorAll(".pokemon-tile")].find((t) =>
          t.getAttribute("aria-label")?.includes(dex),
        );
        tile?.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            detail: 1,
          }),
        );
      }
    });
    await wait(1200);

    console.log("Export");
    // The Export button lives inside Settings, so it is not in the DOM until
    // that dialog is open.
    await evaluate(page, () => {
      const nav = [...document.querySelectorAll(".nav-item")].find((b) =>
        /settings/i.test(b.textContent ?? ""),
      );
      nav?.click();
    });
    await wait(700);
    const sawButton = await evaluate(page, () => {
      const btn = [...document.querySelectorAll("button")].find((b) =>
        /export collection/i.test(b.textContent ?? ""),
      );
      btn?.click();
      return Boolean(btn);
    });
    check(sawButton, "the export button was reachable");
    await wait(4000);
    const banner = await evaluate(page, () => {
      const text = document.body.innerText;
      const line = text
        .split(String.fromCharCode(10))
        .find((l) => /backup|export|could not/i.test(l));
      return line ? line.trim() : "";
    });
    if (banner) console.log(`  app said: ${banner}`);

    const fresh = backupsIn(DOWNLOADS).filter((f) => !before.has(f));
    check(
      fresh.length > 0,
      `a backup file was written (${fresh.join(", ") || "none"})`,
    );
    if (fresh.length) {
      const path = join(DOWNLOADS, fresh[0]);
      exported.push(path);
      const doc = JSON.parse(readFileSync(path, "utf8"));
      check(doc.version === 2, `the exported file is version ${doc.version}`);
      check(
        JSON.stringify(caughtFrom(doc)) === JSON.stringify([1, 4, 7]),
        `it holds what was marked caught (${caughtFrom(doc).join(", ")})`,
      );
      check(statSync(path).size > 0, "the file is not empty");
    }

    console.log("\nImport");
    // Clear the collection so the import has something to restore.
    await evaluate(page, () => {
      for (const dex of ["#0001", "#0004", "#0007"]) {
        const tile = [...document.querySelectorAll(".pokemon-tile")].find((t) =>
          t.getAttribute("aria-label")?.includes(dex),
        );
        tile?.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            detail: 1,
          }),
        );
      }
    });
    await wait(1000);
    check(
      (await evaluate(
        page,
        () => document.querySelectorAll(".pokemon-tile.is-caught").length,
      )) === 0,
      "collection cleared before importing",
    );

    const source = exported[0] ?? join(SCRATCH, "fallback.json");
    if (!exported.length)
      writeFileSync(
        source,
        JSON.stringify({
          version: 2,
          entries: {
            1: { c: true, t: 1 },
            4: { c: true, t: 1 },
            7: { c: true, t: 1 },
          },
          updatedAt: new Date().toISOString(),
        }),
      );

    // Hand the hidden input a real file, which is what the picker would do.
    await page.send("DOM.enable");
    const { root } = await page.send("DOM.getDocument", { depth: -1 });
    const { nodeId } = await page.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: 'input[type="file"]',
    });
    check(nodeId > 0, "the import file input exists in the app");
    if (nodeId > 0) {
      await page.send("DOM.setFileInputFiles", { nodeId, files: [source] });
      await wait(1500);
      const dialog = await evaluate(page, () =>
        document.body.innerText.includes("Import collection"),
      );
      check(dialog, "the import confirmation appeared");
      // Replace, not Merge. Merging is the wrong operation for restoring a
      // backup after clearing: the un-catches are newer than anything in the
      // file, so a per-species merge correctly keeps them and the collection
      // stays empty. That is the merge rule working, not a bug.
      await evaluate(page, () => {
        const btn = [...document.querySelectorAll("button")].find((b) =>
          /replace current collection/i.test(b.textContent ?? ""),
        );
        btn?.click();
      });
      await wait(1500);
      const restored = await evaluate(page, () =>
        [...document.querySelectorAll(".pokemon-tile.is-caught")]
          .map((t) =>
            Number((t.getAttribute("aria-label") || "").match(/#(\d+)/)?.[1]),
          )
          .sort((a, b) => a - b),
      );
      check(
        JSON.stringify(restored) === JSON.stringify([1, 4, 7]),
        `the collection came back from the file (${restored.join(", ")})`,
      );
    }
    await page.close();
  } finally {
    stopApp(app);
    await wait(600);
    for (const path of [SAVE, BACKUP]) if (existsSync(path)) rmSync(path);
    for (const { path, bytes } of snapshot) writeFileSync(path, bytes);
    for (const path of exported) rmSync(path, { force: true });
    rmSync(SCRATCH, { recursive: true, force: true });
    console.log("\nRestored the original save; removed the test export.");
  }

  console.log(
    failures
      ? `\n${failures} check(s) failed.\n`
      : "\nNative backup verified.\n",
  );
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
