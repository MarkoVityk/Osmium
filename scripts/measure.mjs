// Measure a page over CDP with a throttled network and CPU.
//   node scripts/measure.mjs <url> <label> [--action "js"] [--width 1440]
// Prints one JSON line: requests, transfer bytes, FCP, DCL, load, TTI, CLS, renderMs.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = process.argv.slice(2);
const url = args[0];
const label = args[1] || 'page';
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args[at + 1];
};
const action = flag('action', '');
const width = Number(flag('width', 1440));
const height = Number(flag('height', 1000));
const port = 9600 + Math.floor(Math.random() * 300);

function getJson(target) {
  return new Promise((resolve, reject) => {
    http.get(target, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'osmium-measure-'));
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--mute-audio',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  `--window-size=${width},${height}`, 'about:blank',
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
const send = (method, params = {}, useSession = true) =>
  new Promise((resolve, reject) => {
    const callId = id++;
    waiting.set(callId, resolve);
    socket.send(JSON.stringify({ id: callId, method, params, ...(useSession && session ? { sessionId: session } : {}) }));
    setTimeout(() => {
      if (waiting.has(callId)) { waiting.delete(callId); reject(new Error(`${method} timed out`)); }
    }, 60000);
  });
const requests = new Set();
const bytesByType = {};
let transfer = 0;
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
  if (message.method === 'Network.requestWillBeSent') {
    const type = message.params.type;
    if (type !== 'Other' && !/^(data|blob|about):/.test(message.params.request.url)) {
      requests.add(`${message.params.requestId}:${message.params.request.url}`);
    }
  }
  if (message.method === 'Network.loadingFinished') {
    const size = message.params.encodedDataLength || 0;
    transfer += size;
  }
  if (message.method === 'Network.responseReceived') {
    const type = message.params.type;
    bytesByType[type] = (bytesByType[type] || 0) + 1;
  }
});
await new Promise((resolve) => socket.addEventListener('open', resolve));
const created = await send('Target.createTarget', { url: 'about:blank' }, false);
const attached = await send('Target.attachToTarget', { targetId: created.result.targetId, flatten: true }, false);
session = attached.result.sessionId;
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Performance.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
// Slow 4G: 1.6 Mbit/s down, 150 ms RTT, 4x CPU slowdown.
await send('Emulation.setCPUThrottlingRate', { rate: Number(flag('cpu', 4)) });
await send('Network.emulateNetworkConditions', {
  offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 100000,
  connectionType: 'cellular3g',
});
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__lt = [];
    try {
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__lt.push([e.startTime, e.duration]); })
        .observe({ type: 'longtask', buffered: true });
    } catch (e) {}
    try {
      window.__cls = 0;
      window.__clsList = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.hadRecentInput) continue;
          window.__cls += e.value;
          window.__clsList.push({
            v: Number(e.value.toFixed(4)),
            s: (e.sources || []).slice(0, 3).map((x) => ({
              n: x.node ? (x.node.className || x.node.tagName) : '?',
              p: x.previousRect ? [Math.round(x.previousRect.x), Math.round(x.previousRect.y)] : null,
              c: x.currentRect ? [Math.round(x.currentRect.x), Math.round(x.currentRect.y)] : null,
            })),
          });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch (e) {}
  `,
});

const started = Date.now();
await send('Page.navigate', { url });
for (let i = 0; i < 200; i += 1) {
  await sleep(250);
  const ready = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
  if (ready.result?.result?.value === 'complete') break;
}
await sleep(1200);

let renderMs = null;
if (action) {
  const answer = await send('Runtime.evaluate', {
    expression: `(async () => { const t0 = performance.now(); ${action}; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - t0); })()`,
    awaitPromise: true, returnByValue: true,
  });
  renderMs = answer.result?.result?.value ?? null;
  await sleep(800);
}

const metrics = await send('Runtime.evaluate', {
  expression: `(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    const lt = (window.__lt || []).slice().sort((a, b) => a[0] - b[0]);
    let tti = nav ? nav.domContentLoadedEventEnd : 0;
    if (fcp) {
      let t = fcp.startTime;
      for (const [start, dur] of lt) {
        if (start < t) continue;
        if (start - t > 5000) break;
        if (dur > 50) t = start + dur;
      }
      tti = Math.round(t);
    }
    return JSON.stringify({
      fcp: fcp ? Math.round(fcp.startTime) : null,
      dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load: nav ? Math.round(nav.loadEventEnd) : null,
      responseEnd: nav ? Math.round(nav.responseEnd) : null,
      tti,
      cls: Number((window.__cls || 0).toFixed(4)),
      clsSources: (window.__clsList || []).sort((a, b) => b.v - a.v).slice(0, 3),
      tasks: (window.__lt || []).map(([s, d]) => [Math.round(s), Math.round(d)]),
      nodes: document.getElementsByTagName('*').length,
      htmlBytes: document.documentElement.outerHTML.length,
      longTasks: lt.length,
      canvas: document.querySelectorAll('canvas').length,
    });
  })()`,
  returnByValue: true,
});
const page = JSON.parse(metrics.result.result.value);
const perf = await send('Performance.getMetrics');
const raw = Object.fromEntries((perf.result?.metrics || []).map((m) => [m.name, m.value]));
const cpu = Math.round(((raw.ScriptDuration || 0) + (raw.LayoutDuration || 0) + (raw.RecalcStyleDuration || 0)) * 1000);
const result = {
  label, url, width,
  requests: requests.size,
  transferKB: Math.round(transfer / 1024),
  ...page,
  cpuMs: cpu,
  scriptMs: Math.round((raw.ScriptDuration || 0) * 1000),
  layoutMs: Math.round((raw.LayoutDuration || 0) * 1000),
  styleMs: Math.round((raw.RecalcStyleDuration || 0) * 1000),
  renderMs,
  wallMs: Date.now() - started,
  types: bytesByType,
};
console.log(JSON.stringify(result));
socket.close();
spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
process.exit(0);
