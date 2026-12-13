// Scroll the continuous catalogue and measure it.
//   node scripts/scroll.mjs [--url http://127.0.0.1:9050/games] [--seconds 60]
// Writes audit/scroll.json and prints the summary.
//
// Records: cards after 30 s and 60 s, memory after 500 cards, longest long task,
// fps during a 5 s window and in 1 s buckets, duplicate ids, API concurrency.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const HERE = path.resolve(import.meta.dirname, '..');
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args[at + 1];
};
const URL_BASE = flag('url', 'http://127.0.0.1:9050/games');
const SECONDS = Number(flag('seconds', 60));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9700 + Math.floor(Math.random() * 200);

function getJson(target) {
  return new Promise((resolve, reject) => {
    http.get(target, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'osmium-scroll-'));
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--mute-audio',
  '--enable-precise-memory-info',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore' });

let version = null;
for (let i = 0; i < 100 && !version; i += 1) {
  try { version = await getJson(`http://127.0.0.1:${port}/json/version`); } catch { await sleep(200); }
}
if (!version) throw new Error('chrome did not start');

const socket = new WebSocket(version.webSocketDebuggerUrl);
const waiting = new Map();
let id = 1;
let session = null;
const send = (method, params = {}, useSession = true) => new Promise((resolve, reject) => {
  const callId = id++;
  waiting.set(callId, resolve);
  socket.send(JSON.stringify({ id: callId, method, params, ...(useSession && session ? { sessionId: session } : {}) }));
  setTimeout(() => { if (waiting.has(callId)) { waiting.delete(callId); reject(new Error(`${method} timed out`)); } }, 60000);
});

let apiInFlight = 0;
let apiMax = 0;
let apiTotal = 0;
const apiIds = new Set();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
  if (message.method === 'Network.requestWillBeSent' && message.params.request.url.includes('/api/games')) {
    apiInFlight += 1;
    apiTotal += 1;
    apiMax = Math.max(apiMax, apiInFlight);
    apiIds.add(message.params.requestId);
  }
  if (message.method === 'Network.loadingFinished' && apiIds.has(message.params.requestId)) {
    apiIds.delete(message.params.requestId);
    apiInFlight = Math.max(0, apiInFlight - 1);
  }
  if (message.method === 'Network.loadingFailed' && apiIds.has(message.params.requestId)) {
    apiIds.delete(message.params.requestId);
    apiInFlight = Math.max(0, apiInFlight - 1);
  }
});
await new Promise((resolve) => socket.addEventListener('open', resolve));
const created = await send('Target.createTarget', { url: 'about:blank' }, false);
const attached = await send('Target.attachToTarget', { targetId: created.result.targetId, flatten: true }, false);
session = attached.result.sessionId;
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__lt = [];
    window.__frames = 0;
    window.__sec = {};
    try {
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__lt.push([e.startTime, e.duration]); })
        .observe({ type: 'longtask', buffered: true });
    } catch (e) {}
    (function tick(t) {
      window.__frames += 1;
      var s = Math.floor(t / 1000);
      window.__sec[s] = (window.__sec[s] || 0) + 1;
      requestAnimationFrame(tick);
    })(0);
  `,
});

async function evaluate(expression) {
  const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (answer.result?.exceptionDetails) throw new Error(answer.result.exceptionDetails.text);
  return answer.result?.result?.value;
}

const loadStart = Date.now();
await send('Page.navigate', { url: URL_BASE });
for (let i = 0; i < 120; i += 1) {
  await sleep(250);
  if (await evaluate('document.readyState') === 'complete') break;
}
await sleep(800);
const initialCards = await evaluate('document.querySelectorAll(".game-card").length');
const initialTitle = await evaluate('document.title');

const started = Date.now();
const scrollStartMs = await evaluate('performance.now()');
let cards30 = null;
let cards60 = null;
let fpsWindow = null;
let worstBucket = 0;
let bestBucket = 999;
let lastCount = 0;
let lastGrowth = Date.now();
let stallSeconds = 0;
let heapAt500MB = null;

let fpsStartFrame = null;
let fpsEndFrame = null;
let fpsStart = 0;

while (Date.now() - started < SECONDS * 1000) {
  await evaluate('window.scrollBy(0, 60)');
  const elapsed = (Date.now() - started) / 1000;
  const count = await evaluate('document.querySelectorAll(".game-card").length');
  if (count !== lastCount) { lastCount = count; lastGrowth = Date.now(); }
  if (heapAt500MB === null && count >= 500) {
    const usage = await send('Runtime.getHeapUsage');
    heapAt500MB = Math.round((usage.result?.usedSize || 0) / 1048576 * 10) / 10;
  }
  if (elapsed >= 8 && elapsed < 9) { fpsStartFrame = await evaluate('window.__frames'); fpsStart = Date.now(); }
  if (elapsed >= 13 && fpsEndFrame === null) {
    fpsEndFrame = await evaluate('window.__frames');
    fpsWindow = (fpsEndFrame - fpsStartFrame) / ((Date.now() - fpsStart) / 1000);
  }
  if (cards30 === null && elapsed >= 30) {
    cards30 = count;
  }
  await sleep(100);
}
stallSeconds = Math.round((Date.now() - lastGrowth) / 1000);
if (cards30 === null) cards30 = await evaluate('document.querySelectorAll(".game-card").length');
cards60 = await evaluate('document.querySelectorAll(".game-card").length');
if (fpsWindow === null) {
  fpsEndFrame = await evaluate('window.__frames');
  fpsWindow = (fpsEndFrame - fpsStartFrame) / ((Date.now() - fpsStart) / 1000);
}

const bucketsRaw = await evaluate('JSON.stringify(window.__sec)');
const buckets = JSON.parse(bucketsRaw);
const firstScrollSecond = Math.floor(scrollStartMs / 1000) + 2;
const bucketValues = Object.keys(buckets)
  .filter((key) => Number(key) >= firstScrollSecond)
  .map((key) => buckets[key]);
for (const value of bucketValues) { worstBucket = Math.max(worstBucket, value); bestBucket = Math.min(bestBucket, value); }

// Keep going until 500 cards, then read the heap.
let reach500 = Date.now();
let cardsNow = cards60;
while (cardsNow < 500 && Date.now() - reach500 < 120000) {
  await evaluate('window.scrollBy(0, 900)');
  await sleep(120);
  cardsNow = await evaluate('document.querySelectorAll(".game-card").length');
  if (await evaluate('document.querySelectorAll(".card").length') === 0 && cardsNow === cards60) {
    // no growth for this tick; keep waiting for the sentinel batch
    await sleep(400);
  }
}
const heapUsage = await send('Runtime.getHeapUsage');
const memory = await evaluate(`(() => {
  const m = performance.memory || {};
  return JSON.stringify({
    usedHeapMB: m.usedJSHeapSize ? Math.round(m.usedJSHeapSize / 1048576 * 10) / 10 : null,
    totalHeapMB: m.totalJSHeapSize ? Math.round(m.totalJSHeapSize / 1048576 * 10) / 10 : null,
    cards: document.querySelectorAll('.game-card').length,
    unique: new Set(Array.from(document.querySelectorAll('.game-card')).map((n) => n.dataset.id)).size,
    scrollHeight: document.documentElement.scrollHeight,
    endLine: (document.getElementById('feed-end') || {}).hidden === false,
    errorLine: (document.getElementById('feed-error') || {}).hidden === false,
    loading: (document.getElementById('feed-loading') || {}).hidden === false,
  });
})()`);
const final = JSON.parse(memory);
const longTasks = JSON.parse(await evaluate('JSON.stringify(window.__lt)'));
let longest = 0;
let longestAt = 0;
let scrollTasks = 0;
for (const [start, duration] of longTasks) {
  if (start < scrollStartMs) continue;
  scrollTasks += 1;
  if (duration > longest) { longest = duration; longestAt = start - scrollStartMs; }
}
const scrollTimeTo500 = Math.round((Date.now() - reach500) / 1000);

const result = {
  url: URL_BASE,
  at: new Date().toISOString(),
  title: initialTitle,
  initialCards,
  cards30,
  cards60,
  scrollSeconds: SECONDS,
  reached500: final.cards >= 500,
  stallSeconds,
  cards: final.cards,
  uniqueCards: final.unique,
  duplicateCards: final.cards - final.unique,
  endLine: final.endLine,
  errorLine: final.errorLine,
  loadingStuck: final.loading,
  memoryMB: final.usedHeapMB,
  heapUsedMB: Math.round((heapUsage.result?.usedSize || 0) / 1048576 * 10) / 10,
  heap500MB: heapAt500MB,
  totalHeapMB: final.totalHeapMB,
  scrollHeight: final.scrollHeight,
  secondsTo500: scrollTimeTo500,
  longestTaskMs: Math.round(longest * 10) / 10,
  longestTaskAtMs: Math.round(longestAt),
  longTaskCount: scrollTasks,
  fps: Math.round(fpsWindow * 10) / 10,
  fpsWorstSecond: worstBucket,
  fpsBestSecond: bestBucket,
  fpsBuckets: bucketValues,
  apiRequests: apiTotal,
  apiMaxConcurrent: apiMax,
  wallSeconds: Math.round((Date.now() - loadStart) / 1000),
};

fs.mkdirSync(path.join(HERE, 'audit'), { recursive: true });
fs.writeFileSync(path.join(HERE, 'audit/scroll.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
socket.close();
spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
process.exit(0);
