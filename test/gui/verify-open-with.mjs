#!/usr/bin/env node
/**
 * verify-open-with.mjs — dependency-free Chrome DevTools Protocol harness that opens a
 * session row's menu in the DSH Web UI and reports the state of the "打开方式 / Open with"
 * row (and, when that row is enabled, the entries of its submenu).
 *
 * Why this exists: on Windows the row is disabled whenever the host returns an empty
 * application list (see docs/WINDOWS.md). This script produces honest before/after
 * evidence of the rendered UI instead of reasoning about the code.
 *
 * Usage (Node 22+; uses the built-in global fetch and WebSocket):
 *   node verify-open-with.mjs "<url>" [--label before] [--expect disabled]
 *
 * Exit codes: 0 = the row was observed (and --expect matched, when given);
 *             1 = the page / menu / row could not be reached;
 *             2 = the row was observed but --expect enabled|disabled did not match.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const VIEWPORT = { width: 1200, height: 900 };
const ARTIFACTS_DIR = path.join(import.meta.dirname, 'artifacts');
const OPEN_WITH_PATTERN = /^(打开方式|Open with)$/i;

const log = (message) => { process.stderr.write('[verify] ' + message + '\n'); };
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function parseArgs(argv) {
  const options = {
    url: '',
    label: 'before',
    outDir: ARTIFACTS_DIR,
    expect: null,
    target: '打开方式',
    chrome: process.env.DSH_VERIFY_CHROME || DEFAULT_CHROME,
    port: 0,
    debugEndpoint: null,
    timeoutMs: 60000,
    clickEntry: 0,
    launchShot: null,
    postClickWaitMs: 4000,
    keepProfile: false,
  };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      const next = argv[i + 1];
      if (next === undefined) throw new Error('missing value for ' + arg);
      i += 1;
      return next;
    };
    if (arg === '--label') options.label = value();
    else if (arg === '--out-dir') options.outDir = path.resolve(value());
    else if (arg === '--expect') options.expect = value();
    else if (arg === '--target') options.target = value();
    else if (arg === '--chrome') options.chrome = value();
    else if (arg === '--port') options.port = Number(value());
    else if (arg === '--debug-endpoint') options.debugEndpoint = value().replace(/\/+$/, '');
    else if (arg === '--timeout') options.timeoutMs = Number(value());
    else if (arg === '--click-entry') options.clickEntry = Number(value());
    else if (arg === '--launch-shot') options.launchShot = value();
    else if (arg === '--post-click-wait') options.postClickWaitMs = Number(value());
    else if (arg === '--keep-profile') options.keepProfile = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg.startsWith('--')) throw new Error('unknown option ' + arg);
    else positional.push(arg);
  }
  options.url = positional[0] || '';
  if (options.expect !== null && !['enabled', 'disabled'].includes(options.expect)) {
    throw new Error('--expect must be "enabled" or "disabled"');
  }
  return options;
}

function usage() {
  return [
    'Usage: node verify-open-with.mjs <dsh-web-url> [options]',
    '',
    '  --label <name>            artifact prefix (default: before)',
    '  --expect <enabled|disabled>  fail with exit 2 when the row state differs',
    '  --target <text>           menu row to inspect (default: 打开方式 / Open with)',
    '  --out-dir <dir>           artifact directory (default: test/gui/artifacts)',
    '  --chrome <path>           Chrome executable',
    '  --port <port>             fixed debugging port (default: a free port)',
    '  --debug-endpoint <url>    reuse http://127.0.0.1:<port> instead of launching Chrome',
    '  --timeout <ms>            overall budget for page + menu (default: 60000)',
    '  --click-entry <n>         click the n-th (1-based) submenu entry for real, then report the UI reaction',
    '  --launch-shot <file>      screenshot name for the launch probe (default: <label>-launch.png)',
    '  --post-click-wait <ms>    how long to watch for a failure toast after the click (default: 4000)',
    '  --keep-profile            keep the throwaway Chrome profile for debugging',
  ].join('\n');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      server.close(() => { resolve(port); });
    });
  });
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + url);
  return response.json();
}

async function waitForJson(url, timeoutMs, pick) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await fetchJson(url);
      const picked = pick ? pick(value) : value;
      if (picked) return picked;
    } catch (error) {
      lastError = error;
    }
    await sleep(150);
  }
  throw new Error('timed out waiting for ' + url + (lastError ? ' (' + lastError.message + ')' : ''));
}

/** Minimal CDP client: one request id, one promise, no event handling needed here. */
class Cdp {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    socket.addEventListener('message', (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (typeof message.id !== 'number') return;
      const entry = this.pending.get(message.id);
      if (!entry) return;
      this.pending.delete(message.id);
      if (message.error) entry.reject(new Error(entry.method + ': ' + JSON.stringify(message.error)));
      else entry.resolve(message.result);
    });
    socket.addEventListener('close', () => {
      for (const entry of this.pending.values()) entry.reject(new Error('websocket closed during ' + entry.method));
      this.pending.clear();
    });
  }

  send(method, params = {}) {
    this.nextId += 1;
    const id = this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.socket.close(); } catch { /* already closed */ }
  }
}

async function connectCdp(wsUrl) {
  let lastError = null;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const socket = new WebSocket(wsUrl);
      await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true });
        socket.addEventListener('error', () => { reject(new Error('websocket error')); }, { once: true });
      });
      return new Cdp(socket);
    } catch (error) {
      lastError = error;
      await sleep(200);
    }
  }
  throw new Error('could not connect to ' + wsUrl + ': ' + (lastError ? lastError.message : 'unknown'));
}

async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
    userGesture: true,
  });
  if (exceptionDetails) {
    const detail = exceptionDetails.exception && (exceptionDetails.exception.description || exceptionDetails.exception.value);
    throw new Error('page evaluate failed: ' + (detail || exceptionDetails.text));
  }
  return result ? result.value : undefined;
}

async function waitForValue(cdp, expression, timeoutMs, what) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await evaluate(cdp, expression);
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(200);
  }
  throw new Error('timed out waiting for ' + what + (lastError ? ' (' + lastError.message + ')' : ''));
}

async function launchChrome({ chromePath, port, profileDir }) {
  if (!fs.existsSync(chromePath)) throw new Error('Chrome not found at ' + chromePath + ' (use --chrome)');
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=' + VIEWPORT.width + ',' + VIEWPORT.height,
    '--user-data-dir=' + profileDir,
    '--remote-debugging-port=' + port,
    'about:blank',
  ];
  const child = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const stderr = { text: '' };
  child.stderr.on('data', (chunk) => {
    stderr.text = (stderr.text + String(chunk)).slice(-20000);
  });
  return { child, stderr };
}

function killTree(pid) {
  if (!pid) return;
  try {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  } catch {
    /* best effort */
  }
}

// ---- page-side expressions -------------------------------------------------

/** Session rows are the only tree items whose row key starts with "session:". */
const SESSION_ROWS_SCRIPT = `(() => {
  const rows = [...document.querySelectorAll('[role="treeitem"][data-row-key^="session:"]')];
  return rows.map((row) => {
    const rect = row.getBoundingClientRect();
    return {
      key: row.getAttribute('data-row-key'),
      text: (row.innerText || '').replace(/\\n/g, ' | ').trim(),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    };
  }).filter((row) => row.width > 0 && row.height > 0);
})()`;

/** The first-run preview notice is a full-screen overlay above the sidebar; dismiss it. */
const NOTICE_SCRIPT = `(() => {
  const buttons = [...document.querySelectorAll('button')];
  const button = buttons.find((item) => /^(继续|Continue)$/.test((item.textContent || '').trim()));
  if (!button) return null;
  const rect = button.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, text: (button.textContent || '').trim() };
})()`;

function rowActionsScript(rowKey) {
  return `(() => {
  const key = ${JSON.stringify(rowKey)};
  const row = document.querySelector('[role="treeitem"][data-row-key="' + key + '"]');
  if (!row) return null;
  const actions = row.querySelector('[class*="rowActions"]');
  const buttons = [...row.querySelectorAll('button')].map((button) => {
    const rect = button.getBoundingClientRect();
    return {
      ariaLabel: button.getAttribute('aria-label'),
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      visible: rect.width > 0 && rect.height > 0,
    };
  });
  const rect = row.getBoundingClientRect();
  return {
    rowRect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    actionsDisplay: actions ? getComputedStyle(actions).display : null,
    buttons,
  };
})()`;
}

const MENU_PRESENT_SCRIPT = `(() => {
  const menus = [...document.querySelectorAll('[role="menu"]')].filter((menu) => !menu.classList.contains('dsm-submenu'));
  return menus.length;
})()`;

const MENU_READ_SCRIPT = `(() => {
  const mains = [...document.querySelectorAll('[role="menu"]')].filter((menu) => !menu.classList.contains('dsm-submenu'));
  const menu = mains[mains.length - 1];
  if (!menu) return null;
  const norm = (value) => (value || '').replace(/\\s+/g, ' ').trim();
  const rect = menu.getBoundingClientRect();
  const items = [...menu.querySelectorAll('[role="menuitem"]')].map((item) => {
    const labelEl = item.querySelector('.dsm-menu-label');
    const text = norm(item.innerText);
    const label = labelEl ? norm(labelEl.textContent) : (item.innerText || '').split('\\n')[0].trim();
    const style = getComputedStyle(item);
    const box = item.getBoundingClientRect();
    return {
      label,
      text,
      disabled: item.disabled === true,
      ariaDisabled: item.getAttribute('aria-disabled'),
      ariaHasPopup: item.getAttribute('aria-haspopup'),
      ariaExpanded: item.getAttribute('aria-expanded'),
      className: String(item.className || ''),
      opacity: style.opacity,
      cursor: style.cursor,
      rect: { x: box.x, y: box.y, width: box.width, height: box.height },
    };
  });
  return { rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, items };
})()`;

const SUBMENU_READ_SCRIPT = `(() => {
  const mains = [...document.querySelectorAll('[role="menu"]')].filter((menu) => menu.querySelector('.dsm-menu-row'));
  const panels = [...document.querySelectorAll('[role="menu"]')].filter((menu) => !mains.includes(menu));
  const panel = panels[panels.length - 1];
  if (!panel) return { open: false, entries: [] };
  const norm = (value) => (value || '').replace(/\\s+/g, ' ').trim();
  const rect = panel.getBoundingClientRect();
  const entries = [...panel.querySelectorAll('[role="menuitem"]')].map((entry) => {
    const box = entry.getBoundingClientRect();
    return {
      label: (entry.innerText || '').split('\\n')[0].trim(),
      text: norm(entry.innerText),
      disabled: entry.disabled === true,
      ariaLabel: entry.getAttribute('aria-label'),
      className: String(entry.className || ''),
      icon: (() => {
        const appIcon = entry.querySelector('.dsm-app-icon');
        if (appIcon) {
          const src = appIcon.getAttribute('src') || '';
          const kind = src.startsWith('data:') ? 'data-url' : (src === '' ? 'empty' : 'url');
          return { appIcon: true, tag: appIcon.tagName.toLowerCase(), srcKind: kind };
        }
        const fallback = entry.querySelector('svg, img');
        return { appIcon: false, tag: fallback ? fallback.tagName.toLowerCase() : 'none', srcKind: null };
      })(),
      rect: { x: box.x, y: box.y, width: box.width, height: box.height },
    };
  }).filter((entry) => entry.text !== '');
  return {
    open: true,
    className: String(panel.className || ''),
    rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    entries,
  };
})()`;

/** Fallback for kernels that bind a contextmenu handler on the row element itself. */
function dispatchContextMenuScript(rowKey) {
  return `(() => {
  const key = ${JSON.stringify(rowKey)};
  const row = document.querySelector('[role="treeitem"][data-row-key="' + key + '"]');
  if (!row) return false;
  const rect = row.getBoundingClientRect();
  const clientX = rect.x + rect.width / 2;
  const clientY = rect.y + rect.height / 2;
  const options = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX,
    clientY,
    screenX: clientX,
    screenY: clientY,
    button: 2,
    buttons: 2,
    relatedTarget: null,
  };
  row.dispatchEvent(new MouseEvent('contextmenu', options));
  return true;
})()`;
}

// ---- CDP input helpers -----------------------------------------------------

async function mouseMove(cdp, x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
}

async function clickAt(cdp, x, y, button = 'left') {
  await mouseMove(cdp, x, y);
  await sleep(120);
  const buttons = button === 'right' ? 2 : 1;
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount: 1 });
  await sleep(70);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
}

async function pressEscape(cdp) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
}

async function menuOpen(cdp) {
  return (await evaluate(cdp, MENU_PRESENT_SCRIPT).catch(() => 0)) > 0;
}

/** Close anything left open by a previous probe so the next attempt starts from a known state. */
async function closeMenus(cdp) {
  for (let round = 0; round < 4; round += 1) {
    if (!(await menuOpen(cdp))) return true;
    await pressEscape(cdp);
    await mouseMove(cdp, VIEWPORT.width - 80, 120);
    await sleep(250);
  }
  return !(await menuOpen(cdp));
}

async function waitForMenu(cdp, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await menuOpen(cdp)) return true;
    await sleep(150);
  }
  return false;
}


// ---- menu opening attempts -------------------------------------------------

/** Right-click through the real input pipeline (pointer events, hit testing). */
async function attemptInputRightClick(cdp, row) {
  const x = row.x + row.width / 2;
  const y = row.y + row.height / 2;
  await mouseMove(cdp, x, y);
  await sleep(150);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 });
  await sleep(70);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 });
  return waitForMenu(cdp, 2500);
}

/** Fallback for kernels that bind a React contextmenu handler on the row. */
async function attemptDomContextMenu(cdp, row) {
  await evaluate(cdp, dispatchContextMenuScript(row.key));
  return waitForMenu(cdp, 2500);
}

/**
 * The real trigger of this kernel's session menu: the row's "..." button. The row actions
 * are CSS-hidden until the row is hovered, so the row has to be hovered first.
 */
async function attemptEllipsisButton(cdp, row) {
  await mouseMove(cdp, row.x + 60, row.y + row.height / 2);
  await sleep(400);
  const actions = await evaluate(cdp, rowActionsScript(row.key));
  if (!actions) return false;
  const visible = actions.buttons.filter((button) => button.visible);
  const trigger = visible.find((button) => /(会话|Session)/.test(button.ariaLabel || '') && /(操作|actions)/i.test(button.ariaLabel || ''))
    || visible.find((button) => !/(归档|Archive|置顶|Pin)/i.test(button.ariaLabel || ''));
  if (!trigger) return false;
  await clickAt(cdp, trigger.x + trigger.width / 2, trigger.y + trigger.height / 2);
  return waitForMenu(cdp, 5000);
}

async function attemptMenu(cdp, row) {
  const attempts = [];
  if (await attemptInputRightClick(cdp, row)) {
    attempts.push({ method: 'input-right-click', opened: true });
    return { method: 'input-right-click', attempts };
  }
  attempts.push({ method: 'input-right-click', opened: false });
  log('right-click did not open a menu; trying a DOM contextmenu event');
  await closeMenus(cdp);

  if (await attemptDomContextMenu(cdp, row)) {
    attempts.push({ method: 'dom-contextmenu', opened: true });
    return { method: 'dom-contextmenu', attempts };
  }
  attempts.push({ method: 'dom-contextmenu', opened: false });
  log('DOM contextmenu did not open a menu; falling back to the row "..." button');
  await closeMenus(cdp);

  if (await attemptEllipsisButton(cdp, row)) {
    attempts.push({ method: 'row-ellipsis-button', opened: true });
    return { method: 'row-ellipsis-button', attempts };
  }
  attempts.push({ method: 'row-ellipsis-button', opened: false });
  await closeMenus(cdp);
  return { method: null, attempts };
}

// ---- submenu ---------------------------------------------------------------

async function readSubmenu(cdp) {
  const value = await evaluate(cdp, SUBMENU_READ_SCRIPT).catch(() => null);
  return value || { open: false, entries: [] };
}

async function waitSubmenu(cdp, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let last = { open: false, entries: [] };
  while (Date.now() < deadline) {
    last = await readSubmenu(cdp);
    if (last.open) return last;
    await sleep(200);
  }
  return last;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Read the target row, giving the host application list a moment to arrive: the menu can mount
 * before `workspaceApplications()` resolves, and the plugin keeps the row disabled while its
 * list is empty. Polling here keeps an enabled build from being recorded as still broken.
 */
async function waitForTargetRow(cdp, matcher, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    const menu = await evaluate(cdp, MENU_READ_SCRIPT).catch(() => null);
    if (!menu || !Array.isArray(menu.items) || menu.items.length === 0) break;
    const item = menu.items.find((candidate) => matcher.test(candidate.label));
    if (item) {
      last = { menu, item };
      if (item.disabled !== true) return last;
    }
    await sleep(300);
  }
  return last;
}


/** aria-expanded of the trigger row after its panel opened (the first read happens before hover). */
function triggerExpandedScript(label) {
  return `(() => {
  const menus = [...document.querySelectorAll('[role="menu"]')].filter((menu) => !menu.classList.contains('dsm-submenu'));
  const menu = menus[menus.length - 1];
  if (!menu) return null;
  const target = ${JSON.stringify(label)};
  const row = [...menu.querySelectorAll('[role="menuitem"]')].find((item) => {
    const labelEl = item.querySelector('.dsm-menu-label');
    return ((labelEl ? labelEl.textContent : item.innerText) || '').trim() === target;
  });
  return row ? row.getAttribute('aria-expanded') : null;
})()`;
}
// ---- capture ---------------------------------------------------------------

async function capture(cdp, filePath) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
  return filePath;
}

function artifactName(label, suffix) {
  const safe = String(label).replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'shot';
  return safe + '-' + suffix + '.png';
}

/** State the launch probe reads after clicking a submenu entry: menus, toasts, dialogs, failure text. */
const LAUNCH_STATE_SCRIPT = `(() => {
  const norm = (value) => (value || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
  };
  const live = [...document.querySelectorAll('[role="status"],[role="alert"],[aria-live],[class*="toast"],[class*="Toast"],[class*="notification"],[class*="snackbar"]')]
    .filter(visible)
    .map((el) => ({ tag: el.tagName.toLowerCase(), className: String(el.className || '').slice(0, 100), text: norm(el.innerText).slice(0, 400) }))
    .filter((item) => item.text !== '');
  const dialogs = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')]
    .filter(visible)
    .map((el) => ({ className: String(el.className || '').slice(0, 100), text: norm(el.innerText).slice(0, 600) }));
  const failureTexts = [];
  if (/打开失败|Could not open/.test(document.body.innerText || '')) {
    for (const el of document.body.querySelectorAll('*')) {
      const text = el.innerText || '';
      if (!/打开失败|Could not open/.test(text)) continue;
      if ([...el.children].some((child) => /打开失败|Could not open/.test(child.innerText || ''))) continue;
      if (!visible(el)) continue;
      failureTexts.push({ className: String(el.className || '').slice(0, 100), text: norm(text).slice(0, 400) });
      if (failureTexts.length >= 5) break;
    }
  }
  const menus = [...document.querySelectorAll('[role="menu"]')].filter(visible).length;
  return { menus, live, dialogs, failureTexts };
})()`;

function pickFailure(state) {
  if (!state) return null;
  if (Array.isArray(state.failureTexts) && state.failureTexts.length > 0) return state.failureTexts[0];
  const toast = (state.live || []).find((item) => /打开失败|Could not open|失败|failed/i.test(item.text));
  return toast || null;
}

/**
 * Click one submenu entry for real and report what the UI did: an entry click closes the menu and
 * calls the host, so a rejected path or a failed launch shows up as a "打开失败：…" toast.
 * Note: this launches a real application on the host machine — only use it for harmless targets.
 * @returns the launch evidence block of the summary.
 */
async function launchProbe(cdp, { submenu, options, outDir }) {
  const index = options.clickEntry;
  const entry = submenu.entries[index - 1];
  if (!entry) {
    throw new Error('--click-entry ' + index + ' is out of range (the submenu has ' + submenu.entries.length + ' entries)');
  }
  log('launch probe: clicking submenu entry ' + index + ' "' + entry.label + '"');
  const before = await evaluate(cdp, LAUNCH_STATE_SCRIPT).catch(() => null);
  await clickAt(cdp, entry.rect.x + entry.rect.width / 2, entry.rect.y + entry.rect.height / 2);

  /* The failure toast auto-dismisses, so poll through the whole window and keep the first hit. */
  const startedAt = Date.now();
  const deadline = startedAt + options.postClickWaitMs;
  let firstFailure = null;
  let firstFailureAtMs = null;
  let last = before;
  while (Date.now() < deadline) {
    await sleep(250);
    const state = await evaluate(cdp, LAUNCH_STATE_SCRIPT).catch(() => null);
    if (state) last = state;
    if (firstFailure === null) {
      const hit = pickFailure(state);
      if (hit) {
        firstFailure = hit;
        firstFailureAtMs = Date.now() - startedAt;
      }
    }
  }

  const shotName = options.launchShot || artifactName(options.label, 'launch');
  const screenshot = await capture(cdp, path.join(outDir, shotName));
  log('launch screenshot: ' + screenshot);

  return {
    launchedEntry: entry.label,
    index,
    errorToast: firstFailure ? firstFailure.text : null,
    errorToastClass: firstFailure ? String(firstFailure.className || '') : null,
    errorToastSeenAtMs: firstFailureAtMs,
    menuClosed: last ? last.menus === 0 : null,
    remainingMenus: last ? last.menus : null,
    screenshot,
    visibleToasts: last ? last.live : [],
    dialogs: last ? last.dialogs : [],
    waitedMs: options.postClickWaitMs,
  };
}

// ---- main ------------------------------------------------------------------

async function main() {
  const startedAt = Date.now();
  const options = parseArgs(process.argv.slice(2));
  if (options.help || options.url === '') {
    process.stdout.write(usage() + '\n');
    return 0;
  }

  const outDir = options.outDir || ARTIFACTS_DIR;
  fs.mkdirSync(outDir, { recursive: true });

  const summary = {
    url: options.url,
    label: options.label,
    generatedAt: new Date().toISOString(),
    viewport: VIEWPORT,
    openMethod: null,
    attempts: [],
    welcomeNoticeDismissed: false,
    sessionRow: null,
    menuItems: [],
    openWith: null,
    launch: null,
    screenshots: { menu: null, submenu: null },
    observed: false,
    expect: options.expect,
    expectMatched: null,
    durationMs: 0,
    error: null,
    diagnostics: null,
    chromeStderrTail: null,
  };
  let exitCode = 1;
  let cdp = null;
  let chrome = null;
  let profileDir = null;

  try {
    let endpoint = options.debugEndpoint;
    if (endpoint) {
      log('reusing existing debugging endpoint ' + endpoint);
      if (options.port === 0) {
        try { options.port = Number(new URL(endpoint).port) || 0; } catch { /* keep 0 */ }
      }
    } else {
      const port = options.port || await getFreePort();
      profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsm-verify-chrome-'));
      log('launching headless Chrome on debugging port ' + port);
      chrome = await launchChrome({ chromePath: options.chrome, port, profileDir });
      endpoint = 'http://127.0.0.1:' + port;
    }

    // 1. debugging endpoint is up
    await waitForJson(endpoint + '/json/version', Math.min(options.timeoutMs, 30000));
    const target = await waitForJson(endpoint + '/json/list', 20000, (list) => {
      if (!Array.isArray(list)) return null;
      return list.find((item) => item.type === 'page' && typeof item.webSocketDebuggerUrl === 'string' && item.webSocketDebuggerUrl !== '') || null;
    });
    log('page target: ' + target.id + ' (' + target.url + ')');

    // 2. drive it
    cdp = await connectCdp(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    log('navigating to the DSH web UI');
    await cdp.send('Page.navigate', { url: options.url });
    await waitForValue(cdp, 'document.readyState === "complete"', 30000, 'page load');

    // 3. sidebar session rows
    log('waiting for sidebar session rows');
    await waitForValue(
      cdp,
      'document.querySelectorAll(\'[role="treeitem"][data-row-key^="session:"]\').length > 0',
      options.timeoutMs,
      'sidebar session rows',
    );
    await sleep(1500);
    const rows = await evaluate(cdp, SESSION_ROWS_SCRIPT);
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('no session rows in the sidebar');
    summary.sessionRow = { key: rows[0].key, text: rows[0].text, count: rows.length };

    // 4. dismiss the first-run preview notice (a full-screen overlay above the sidebar)
    const notice = await waitForValue(cdp, NOTICE_SCRIPT, 4000, 'first-run notice (optional)').catch(() => null);
    if (notice) {
      log('dismissing the first-run preview notice');
      await clickAt(cdp, notice.x, notice.y);
      await sleep(700);
      summary.welcomeNoticeDismissed = true;
    }

    // 5. open the session menu; prefer a normal (non-blank) row
    const blank = /^(新会话|New session)$/i;
    const candidates = rows.filter((row) => !blank.test(row.text)).concat(rows.filter((row) => blank.test(row.text)));
    let opened = null;
    let usedRow = null;
    for (const row of candidates.slice(0, 3)) {
      const result = await attemptMenu(cdp, row);
      summary.attempts.push(...result.attempts.map((attempt) => ({ row: row.key, ...attempt })));
      if (result.method) {
        opened = result.method;
        usedRow = row;
        break;
      }
    }
    if (!opened) throw new Error('could not open the session menu with any of: right-click, DOM contextmenu, row "..." button');
    summary.openMethod = opened;
    summary.sessionRow = { key: usedRow.key, text: usedRow.text, count: rows.length };
    log('session menu opened via ' + opened);

    // 6. read the menu
    const menu = await evaluate(cdp, MENU_READ_SCRIPT);
    if (!menu || !Array.isArray(menu.items) || menu.items.length === 0) throw new Error('session menu is open but has no items');
    summary.menuItems = menu.items.map((item) => ({
      label: item.label,
      text: item.text,
      disabled: item.disabled,
      ariaDisabled: item.ariaDisabled,
      ariaHasPopup: item.ariaHasPopup,
      ariaExpanded: item.ariaExpanded,
      className: item.className,
      opacity: item.opacity,
    }));

    const targetMatcher = options.target === '打开方式'
      ? OPEN_WITH_PATTERN
      : new RegExp('^' + escapeRegExp(options.target) + '$', 'i');
    // The host application list may arrive after the menu mounts; poll briefly before recording
    // "disabled" for good, so an enabled build is never reported as still broken.
    const settled = await waitForTargetRow(cdp, targetMatcher, 6000);
    if (!settled) {
      throw new Error('the menu has no "' + options.target + '" row; saw: ' + menu.items.map((item) => item.label).join(', '));
    }
    const liveMenu = settled.menu;
    const openWith = settled.item;
    summary.observed = true;

    const openWithSummary = {
      label: openWith.label,
      disabled: openWith.disabled,
      ariaDisabled: openWith.ariaDisabled,
      ariaHasPopup: openWith.ariaHasPopup,
      ariaExpanded: openWith.ariaExpanded,
      className: openWith.className,
      opacity: openWith.opacity,
      cursor: openWith.cursor,
      grayed: openWith.disabled === true || Number(openWith.opacity) < 1,
      submenuOpenedBy: null,
      entries: [],
    };
    summary.openWith = openWithSummary;

    summary.screenshots.menu = await capture(cdp, path.join(outDir, artifactName(options.label, 'menu')));
    log('menu screenshot: ' + summary.screenshots.menu);

    // 7. when the row is enabled, open its submenu and read the entries
    if (openWith.disabled !== true) {
      const centerX = openWith.rect.x + openWith.rect.width / 2;
      const centerY = openWith.rect.y + openWith.rect.height / 2;
      await mouseMove(cdp, liveMenu.rect.x + 4, liveMenu.rect.y + 4);
      await sleep(200);
      await mouseMove(cdp, centerX, centerY);
      let submenu = await waitSubmenu(cdp, 4000);
      if (submenu.open) {
        openWithSummary.submenuOpenedBy = 'hover';
      } else {
        await clickAt(cdp, centerX, centerY);
        submenu = await waitSubmenu(cdp, 4000);
        if (submenu.open) openWithSummary.submenuOpenedBy = 'click';
      }
      if (submenu.open) {
        openWithSummary.ariaExpandedAfterOpen = await evaluate(cdp, triggerExpandedScript(openWith.label)).catch(() => null);
        openWithSummary.entries = submenu.entries.map((entry) => ({
          label: entry.label,
          text: entry.text,
          disabled: entry.disabled,
          className: entry.className,
          icon: entry.icon,
        }));
        openWithSummary.submenuRect = submenu.rect;
        summary.screenshots.submenu = await capture(cdp, path.join(outDir, artifactName(options.label, 'submenu')));
        log('submenu screenshot: ' + summary.screenshots.submenu);
      }
      log('open-with submenu opened by ' + String(openWithSummary.submenuOpenedBy) + ' with ' + openWithSummary.entries.length + ' entries');

      // 8. optional live launch probe: click one submenu entry for real (--click-entry)
      if (options.clickEntry > 0) {
        if (!submenu.open) throw new Error('--click-entry needs an open submenu to click in');
        summary.launch = await launchProbe(cdp, { submenu, options, outDir });
        log('launch probe: ' + JSON.stringify({ entry: summary.launch.launchedEntry, errorToast: summary.launch.errorToast, menuClosed: summary.launch.menuClosed }));
      }
    } else {
      log('open-with row is disabled, no submenu to open');
    }

    // 8. verdict
    exitCode = 0;
    if (options.expect) {
      const wantDisabled = options.expect === 'disabled';
      summary.expectMatched = openWithSummary.disabled === wantDisabled;
      if (!summary.expectMatched) {
        exitCode = 2;
        log('expected openWith.disabled === ' + wantDisabled + ' but saw ' + openWithSummary.disabled);
      }
    }
  } catch (error) {
    summary.error = error.message;
    log('FAILED: ' + error.message);
    // Leave a breadcrumb: without this a dead server only reads as "timed out".
    if (cdp) {
      try {
        summary.diagnostics = await evaluate(cdp, `(() => ({
          title: document.title,
          readyState: document.readyState,
          href: location.href,
          bodyText: ((document.body && document.body.innerText) || "").slice(0, 600),
          treeItems: document.querySelectorAll('[role="treeitem"]').length,
        }))()`);
        summary.screenshots.failure = await capture(cdp, path.join(outDir, artifactName(options.label, 'failure')));
      } catch (diagnosticError) {
        summary.diagnostics = { error: String(diagnosticError.message) };
      }
    }
    if (chrome) {
      summary.chromeStderrTail = chrome.stderr.text.slice(-4000);
      if (summary.chromeStderrTail.trim() !== '') {
        process.stderr.write('--- chrome stderr tail ---\n' + summary.chromeStderrTail + '\n--- end chrome stderr ---\n');
      }
    }
    exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    if (chrome) {
      killTree(chrome.child.pid);
      await sleep(600);
    }
    if (profileDir && !options.keepProfile) {
      try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* profile lock */ }
    }
    summary.durationMs = Date.now() - startedAt;
    const json = JSON.stringify(summary, null, 2);
    log('done in ' + summary.durationMs + 'ms (exit ' + exitCode + ')');
    process.stdout.write(json + '\n', () => { process.exit(exitCode); });
    setTimeout(() => { process.exit(exitCode); }, 5000).unref();
  }
  return exitCode;
}

main().catch((error) => {
  process.stderr.write('[verify] unexpected failure: ' + (error && error.stack ? error.stack : String(error)) + '\n');
  process.stdout.write(JSON.stringify({ error: String(error && error.message ? error.message : error) }, null, 2) + '\n');
  process.exit(1);
});
