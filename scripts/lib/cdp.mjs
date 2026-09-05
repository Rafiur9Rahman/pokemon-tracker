// Minimal Chrome DevTools Protocol driver. No dependencies: Node 22 provides
// both fetch and a global WebSocket, which is all a CDP session needs.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

export function findBrowser() {
  const found = CANDIDATES.find((p) => existsSync(p));
  if (!found)
    throw new Error(
      "No Chrome or Edge found. Set CHROME_PATH to a browser executable.",
    );
  return found;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForEndpoint(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      /* browser still starting */
    }
    await wait(120);
  }
  throw new Error(`Browser debugging port ${port} never became ready.`);
}

// Connects to a browser or WebView that is already listening on a debugging
// port. `owned` decides whether close() also stops the process.
async function session(endpoint, { onClose } = {}) {
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id !== undefined) {
      const slot = pending.get(msg.id);
      if (!slot) return;
      pending.delete(msg.id);
      if (msg.error)
        slot.reject(new Error(`${msg.error.message} (${slot.method})`));
      else slot.resolve(msg.result);
      return;
    }
    for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
  });

  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject, method });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method).delete(fn);
  };

  const once = (method) =>
    new Promise((resolve) => {
      const off = on(method, (params) => {
        off();
        resolve(params);
      });
    });

  async function close() {
    if (onClose) await onClose(send);
    socket.close();
    await wait(200);
  }

  return { send, on, once, close };
}

// Attaches to something already running, such as a Tauri window started with
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port>. It
// connects to the page target rather than the browser one, because only a page
// answers Runtime.evaluate. Leaves the process alone on close.
export async function attach({ port = 9222, timeoutMs = 30000 } = {}) {
  await waitForEndpoint(port, timeoutMs);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const targets = await (
      await fetch(`http://127.0.0.1:${port}/json/list`)
    ).json();
    const page = targets.find(
      (t) => t.type === "page" && t.webSocketDebuggerUrl,
    );
    if (page) return session(page.webSocketDebuggerUrl);
    await wait(300);
  }
  throw new Error(`No page target appeared on port ${port}.`);
}

export async function launch({ port = 9333, headless = true } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "pkmn-audit-"));
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--force-device-scale-factor=1",
    "--hide-scrollbars",
    "about:blank",
  ];
  if (headless) args.unshift("--headless=new", "--disable-gpu");

  const child = spawn(findBrowser(), args, { stdio: "ignore" });
  const version = await waitForEndpoint(port);

  const socket = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id !== undefined) {
      const slot = pending.get(msg.id);
      if (!slot) return;
      pending.delete(msg.id);
      if (msg.error)
        slot.reject(new Error(`${msg.error.message} (${slot.method})`));
      else slot.resolve(msg.result);
      return;
    }
    for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
  });

  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject, method });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method).delete(fn);
  };

  const once = (method) =>
    new Promise((resolve) => {
      const off = on(method, (params) => {
        off();
        resolve(params);
      });
    });

  async function close() {
    try {
      await send("Browser.close");
    } catch {
      child.kill();
    }
    socket.close();
    await wait(200);
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      /* Windows sometimes holds the profile briefly; harmless. */
    }
  }

  return { send, on, once, close };
}

// A page wrapper with the handful of verbs the audit needs.
export async function newPage(browser, { width, height, mobile = false }) {
  const { targetId } = await browser.send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await browser.send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const send = (method, params) => browser.send(method, params, sessionId);

  await send("Page.enable");
  await send("Runtime.enable");
  await setViewport({ width, height, mobile });

  async function setViewport({ width, height, mobile: isMobile }) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: Boolean(isMobile),
      screenWidth: width,
      screenHeight: height,
    });
    if (isMobile)
      await send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 5,
      });
  }

  async function goto(url) {
    const loaded = new Promise((resolve) => {
      const off = browser.on("Page.loadEventFired", () => {
        off();
        resolve();
      });
    });
    await send("Page.navigate", { url });
    await loaded;
  }

  async function evaluate(fn, ...args) {
    const expression = `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`;
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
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

  async function screenshot({ fullPage = false } = {}) {
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: fullPage,
    });
    return Buffer.from(data, "base64");
  }

  return { send, goto, evaluate, screenshot, setViewport, wait };
}
