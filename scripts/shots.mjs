// Screenshot every screen at 390 and 1440, light and dark, into shots/.
//   node scripts/shots.mjs [baseUrl]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const BASE = process.argv[2] || 'http://127.0.0.1:9050';
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.resolve(import.meta.dirname, '..', 'shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 300);
fs.mkdirSync(OUT, { recursive: true });

function getJson(target) {
  return new Promise((resolve, reject) => {
    http.get(target, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'osmium-shots-'));
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`, '--window-size=1440,1000', 'about:blank',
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
  setTimeout(() => { if (waiting.has(callId)) { waiting.delete(callId); reject(new Error(`${method} timed out`)); } }, 45000);
});
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
});
await new Promise((resolve) => socket.addEventListener('open', resolve));
const created = await send('Target.createTarget', { url: 'about:blank' }, false);
const attached = await send('Target.attachToTarget', { targetId: created.result.targetId, flatten: true }, false);
session = attached.result.sessionId;
await send('Page.enable');
await send('Runtime.enable');

async function evaluate(expression) {
  const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return answer.result?.result?.value;
}

async function shoot(name, url, width, theme, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try{localStorage.setItem('osmium.settings', JSON.stringify({theme:'${theme}',text:'default',density:'comfortable',motion:'full',external:'frame',history:true}))}catch(e){}`,
  });
  await send('Page.navigate', { url: `${BASE}${url}` });
  for (let i = 0; i < 80; i += 1) {
    await sleep(150);
    const ready = await evaluate('document.readyState');
    if (ready === 'complete') break;
  }
  await sleep(700);
  const metrics = await send('Page.getLayoutMetrics');
  const content = metrics.result.cssContentSize;
  const full = Math.min(Math.max(content.height, height), 5200);
  await send('Emulation.setDeviceMetricsOverride', { width, height: Math.round(full), deviceScaleFactor: 1, mobile: width < 500 });
  await sleep(350);
  const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const folder = width === 768 ? path.join(OUT, 'tablet') : OUT;
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${name}-${theme}-${width}.png`), Buffer.from(image.result.data, 'base64'));
  console.log(`${name}-${theme}-${width}.png ${width}x${Math.round(full)}`);
}

const SCREENS = [
  ['home', '/'],
  ['games', '/games'],
  ['play', '/play/2048'],
  ['apps', '/apps'],
  ['proxy', '/proxy'],
  ['settings', '/settings'],
  ['privacy', '/privacy'],
  ['about', '/about'],
  ['404', '/this-page-does-not-exist'],
];

for (const width of [390, 768, 1440]) {
  for (const theme of ['light', 'dark']) {
    for (const [name, url] of SCREENS) {
      await shoot(name, url, width, theme, width === 390 ? 844 : 1000);
    }
  }
}
socket.close();
spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
console.log('done');
process.exit(0);
