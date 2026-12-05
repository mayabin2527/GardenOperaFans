// 通过 CDP 驱动无头 Chrome 抓取用户手册配图。仅开发工具，不进入交付物。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const BASE = 'http://127.0.0.1:8124/';
const outDir = path.join(import.meta.dirname, 'manual-shots');
const profile = path.join(os.tmpdir(), 'chrome-manual-cdp');
const ids = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'xmyd-manual', 'ids.json'), 'utf8'));

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(profile, { recursive: true, force: true });

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=1440,900'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitForChrome() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch { /* 尚未就绪 */ }
    await sleep(150);
  }
  throw new Error('Chrome CDP 未就绪');
}

const wsUrl = await waitForChrome();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0;
const pending = new Map();
ws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};

function send(method, params = {}, sessionId) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const s = (m, p) => send(m, p, sessionId);
await s('Page.enable');
await s('Runtime.enable');
await s('Network.enable');
// 屏蔽第三方统计脚本（无功能影响），并隐藏与操作手册无关的页脚
await s('Network.setBlockedURLs', { urls: ['*51.la*'] });
await s('Page.addScriptToEvaluateOnNewDocument', {
  source: `document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = '.site-footer{display:none!important}';
    document.head.appendChild(st);
  });`
});

async function evaluate(expression) {
  const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.text} :: ${expression}`);
  return r.result.value;
}

async function setViewport(width, height, mobile = false) {
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
}

let nav = 0;
async function goto(hash, wait = 1600) {
  // 带唯一查询参数：强制整页加载，清掉上一张图遗留的灯箱/播放等状态
  await s('Page.navigate', { url: `${BASE}?n=${++nav}#${hash}` });
  await sleep(wait);
}

async function shoot(name) {
  await sleep(300);
  const { data } = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(data, 'base64'));
  console.log('shot', name);
}

const playAndSeek = seconds => `(async () => {
  const el = document.getElementById('audio-el');
  if (!el.duration) await new Promise(r => {
    if (el.readyState >= 1) return r();
    el.addEventListener('loadedmetadata', r, { once: true });
    setTimeout(r, 3000);
  });
  await el.play().catch(() => {});
  if (el.duration) el.currentTime = Math.min(${seconds}, Math.max(1, el.duration - 3));
  await new Promise(r => setTimeout(r, 250));
  return el.currentTime;
})()`;

// 1. 首页
await setViewport(1440, 900);
await goto('/');
await shoot('01-home');

// 2. 分类页
await goto('/category/' + encodeURIComponent('京剧'));
await evaluate(`document.getElementById('search-input').value = ''`);
await shoot('02-category');

// 3. 搜索
await goto('/');
await evaluate(`(() => {
  const el = document.getElementById('search-input');
  el.value = '贵妃';
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.focus();
})()`);
await sleep(1000);
await shoot('03-search');

// 4. 播放中：首页"最近添加"卡片 + 播放条真实进度
await goto('/');
await evaluate(`document.querySelectorAll('.recent-row .card[data-id]')[3].click()`);
await sleep(1200);
console.log('seek ->', await evaluate(playAndSeek(12)));
await sleep(700);
await shoot('04-playing');

// 5. 收藏页
const favIds = ids.audio.filter((_, i) => i % 2 === 0).slice(0, 12);
await evaluate(`localStorage.setItem('xmyd.favorites', JSON.stringify(${JSON.stringify(favIds)}))`);
await goto('/favorites');
await shoot('05-favorites');

// 6. 断点续播：开关开启 + 已有进度（列表显示"已听 N%"徽标）
await goto('/category/' + encodeURIComponent('京剧'));
const firstId = await evaluate(`document.querySelector('.card[data-id]').dataset.id`);
await evaluate(`(() => {
  localStorage.setItem('xmyd.resume', 'true');
  localStorage.setItem('xmyd.progress', JSON.stringify({ [${JSON.stringify(firstId)}]: 280 }));
})()`);
await goto('/category/' + encodeURIComponent('京剧'));
await evaluate(`document.querySelector('.card[data-id]').click()`);
await sleep(1600);
await shoot('06-resume');

// 7. 图片灯箱
await goto('/category/' + encodeURIComponent('图片演示'));
await evaluate(`document.querySelector('.card[data-id]').click()`);
await sleep(1600);
await shoot('07-lightbox');

// 8. 手机首页
await setViewport(390, 844, true);
await goto('/');
await shoot('08-mobile-home');

// 9. 手机播放条（迷你态）
await evaluate(`document.querySelectorAll('.recent-row .card[data-id]')[3].click()`);
await sleep(1200);
console.log('seek ->', await evaluate(playAndSeek(9)));
await sleep(700);
await shoot('09-mobile-playing');

// 10. 手机全屏播放页
await evaluate(`document.getElementById('pb-expand').click()`);
await sleep(1000);
await shoot('10-mobile-expanded');

console.log('done');
ws.close();
chrome.kill();
