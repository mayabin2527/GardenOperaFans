// 临时脚本：截图 tools/scifibg-preview.html 的 2×2 方案对比（零依赖 CDP，同 fx-cdp-acceptance.mjs 套路）。
// 前置：仓库根目录跑 `npx --yes http-server . -p 8081 -c-1`。用法：node tools/_tmp-shot-preview.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.FX_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9334;
const W = 1400;
const PREVIEW = 'http://127.0.0.1:8081/tools/scifibg-preview.html';
const OUT_FULL = 'e:\\Projects\\GardenOperaFans\\verify-scifibg-preview.png';
const OUT_A = 'e:\\Projects\\GardenOperaFans\\verify-scifibg-preview-A-fullsize.png';
const OUT_A2 = 'e:\\Projects\\GardenOperaFans\\verify-scifibg-preview-Aplus-fullsize.png';
const PROFILE = mkdtempSync(join(tmpdir(), 'scifibg-shot-'));

const sleep = ms => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.seq = 0; this.pending = new Map();
    ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.id == null) return;
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      clearTimeout(p.timer);
      m.error ? p.reject(new Error(`${p.method} 失败: ${JSON.stringify(m.error)}`)) : p.resolve(m.result);
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} 超时`)); }, 25000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function waitJson(url, timeout = 25000) {
  const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < timeout) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); last = 'HTTP ' + r.status; }
    catch (e) { last = e.message; }
    await sleep(250);
  }
  throw new Error(`等待 ${url} 超时（${last}）`);
}

let proc = null, cdp = null;
try {
  if (!existsSync(CHROME)) throw new Error('未找到 Chrome: ' + CHROME);
  proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu',
    '--hide-scrollbars', `--window-size=${W},1100`, 'about:blank'
  ], { stdio: 'ignore' });

  await waitJson(`http://127.0.0.1:${PORT}/json/version`);
  const list = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const target = list.find(x => x.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', () => res(), { once: true });
    ws.addEventListener('error', () => rej(new Error('DevTools WS 连接失败')), { once: true });
  });
  cdp = new CDP(ws);

  async function ev(expr) {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('求值异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async function waitTrue(expr, timeout, label) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await ev(expr)) return; } catch (e) { /* 页面切换中，重试 */ }
      await sleep(200);
    }
    throw new Error('等待超时: ' + label);
  }

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 1100, deviceScaleFactor: 1, mobile: false });

  // ---- 1) 2×2 对比整页截图 ----
  await cdp.send('Page.navigate', { url: PREVIEW });
  await waitTrue("document.querySelectorAll('.panel iframe').length >= 4", 15000, '面板已挂载');
  await waitTrue(`[...document.querySelectorAll('.panel iframe')].every(f => {
       try { return f.contentDocument && f.contentDocument.querySelectorAll('.cat-card').length > 0; } catch (e) { return false; }
     })`, 25000, '所有 iframe 内剧种卡渲染');
  await waitTrue(`[...document.querySelectorAll('.panel iframe')].every(f => {
       try { const h = f.contentDocument.head; return h && h.dataset.cfxTheme; } catch (e) { return false; }
     })`, 15000, '各面板主题注入完成');
  await sleep(900);

  const diag = await ev(`(() => {
    const out = [];
    document.querySelectorAll('.panel').forEach((p, i) => {
      const f = p.querySelector('iframe'), d = f.contentDocument, w = f.contentWindow;
      const cs = (el, prop) => el ? w.getComputedStyle(el)[prop] : null;
      const body = d.body;
      const card = d.querySelector('.cat-card');
      const band = d.querySelector('.scifiband');
      out.push({
        panel: i, theme: d.head.dataset.cfxTheme || '(未注入)',
        cards: d.querySelectorAll('.cat-card').length,
        bodyBgColor: cs(body, 'backgroundColor'),
        bodyBgHasRadial: (cs(body, 'backgroundImage') || '').includes('radial-gradient'),
        cardBgColor: cs(card, 'backgroundColor'),
        bandHeight: band ? band.offsetHeight : null,
        bandTitle: band ? (band.querySelector('h2') || {}).textContent : null
      });
    });
    return { panels: document.querySelectorAll('.panel').length, scrollH: document.documentElement.scrollHeight, frames: out };
  })()`);
  console.log('实测（外层注入结果）:', JSON.stringify(diag, null, 2));

  const height = Math.min(Math.max(diag.scrollH, 800), 4000);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height, deviceScaleFactor: 1, mobile: false });
  await sleep(700);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT_FULL, Buffer.from(shot.data, 'base64'));
  console.log('已写出对比图:', OUT_FULL, '尺寸', W + 'x' + height);

  // ---- 2) 方案 A 全尺寸（100%）截图 ----
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: PREVIEW + '?t=A' });
  await waitTrue(`(() => { const f = document.querySelector('#single iframe'); try { return !!f && f.contentDocument.querySelectorAll('.cat-card').length > 0; } catch (e) { return false; } })()`, 25000, 'A 全尺寸页剧种卡');
  await waitTrue(`(() => { const f = document.querySelector('#single iframe'); try { return f.contentDocument.head.dataset.cfxTheme === 'A'; } catch (e) { return false; } })()`, 15000, 'A 主题注入');
  await sleep(900);
  const shotA = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT_A, Buffer.from(shotA.data, 'base64'));
  console.log('已写出 A 全尺寸图:', OUT_A, '尺寸', W + 'x1000');

  // ---- 3) 方案 A+ 全尺寸（100%）截图 ----
  await cdp.send('Page.navigate', { url: PREVIEW + '?t=A2' });
  await waitTrue(`(() => { const f = document.querySelector('#single iframe'); try { return !!f && f.contentDocument.querySelectorAll('.cat-card').length > 0; } catch (e) { return false; } })()`, 25000, 'A+ 全尺寸页剧种卡');
  await waitTrue(`(() => { const f = document.querySelector('#single iframe'); try { return f.contentDocument.head.dataset.cfxTheme === 'A2'; } catch (e) { return false; } })()`, 15000, 'A+ 主题注入');
  await sleep(900);
  const shotA2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT_A2, Buffer.from(shotA2.data, 'base64'));
  console.log('已写出 A+ 全尺寸图:', OUT_A2, '尺寸', W + 'x1000');
} finally {
  try { if (cdp) cdp.ws.close(); } catch {}
  try { if (proc) proc.kill(); } catch {}
  await sleep(500);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
}
