// 3D 特效层浏览器验收脚本（规格 2026-10-31 §12 验收标准 / 计划 Task 6）。
// 零依赖：Node 22+ 自带全局 fetch 与 WebSocket，直接用 Chrome DevTools Protocol 驱动本机 Chrome。
// 前置：① 在仓库根目录跑 `npx --yes http-server . -p 8082`（index.json 的媒体地址是根相对 /media/...，
//          所以服务的必须是仓库根，站点在 /site/ 下）；② 本机有 Chrome（可用 FX_CHROME 覆盖路径）。
// 四阶段：P1 桌面 1280×900（首屏零成本 / 层叠 / 可点击 / 在动）
//        P2 手机 375×812（窄档画布 / 全屏播放页唱片 / 转与停 / 卸载还原）
//        P3 prefers-reduced-motion（A1 与 D1 都不出现）
//        P4 vendor 缺失降级（临时改名库文件，finally 无条件复原，收尾复核 670681 字节）
// 用法：node tools/fx3d-cdp-acceptance.mjs   → 全部通过时退出码 0。
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, renameSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.FX_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9336;
const BASE = process.env.FX3D_BASE || 'http://127.0.0.1:8082/site/';
const VENDOR = 'site/vendor/three.module.min.js';
const VENDOR_BAK = 'site/vendor/_tmp-three.module.min.js.bak';
const VENDOR_BYTES = 670681;
const PROFILE = mkdtempSync(join(tmpdir(), 'fx3d-cdp-'));

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 生成 0.4s / 8kHz / 8bit 单声道静音 WAV 的 data URL：给真实 #audio-el 一个不会 404 的音源。 */
function silentWavDataUrl() {
  const rate = 8000, samples = Math.round(rate * 0.4);
  const buf = Buffer.alloc(44 + samples, 0);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples, 40);
  buf.fill(128, 44);
  return 'data:audio/wav;base64,' + buf.toString('base64');
}
const WAV = silentWavDataUrl();

class CDP {
  constructor(ws) {
    this.ws = ws; this.seq = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', e => {
      const m = JSON.parse(e.data);
      if (m.id != null) {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        clearTimeout(p.timer);
        m.error ? p.reject(new Error(`${p.method} 失败: ${JSON.stringify(m.error)}`)) : p.resolve(m.result);
      } else {
        for (const h of this.handlers) h(m);
      }
    });
  }
  on(fn) { this.handlers.push(fn); }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} 超时`)); }, 20000);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function waitJson(url, timeout = 25000) {
  const t0 = Date.now();
  let last = '';
  while (Date.now() - t0 < timeout) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
      last = 'HTTP ' + r.status;
    } catch (e) { last = e.message; }
    await sleep(250);
  }
  throw new Error(`等待 ${url} 超时（最后错误：${last}）`);
}

const results = [];
function check(label, ok, actual) {
  results.push({ label, ok });
  console.log(`  ${ok ? 'OK  ' : 'BAD '} | ${label} | 实际: ${JSON.stringify(actual)}`);
}
const phase = t => console.log(`\n===== ${t} =====`);

let proc = null, cdp = null, vendorMoved = false;

try {
  if (!existsSync(CHROME)) throw new Error('未找到 Chrome: ' + CHROME);
  try {
    const head = await fetch(BASE, { method: 'HEAD' });
    if (!head.ok) throw new Error('HTTP ' + head.status);
  } catch (e) {
    throw new Error(`打不开 ${BASE}（${e.message}）—— 请先在仓库根跑 npx --yes http-server . -p 8082`);
  }

  proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', '--window-size=1280,900', 'about:blank'
  ], { stdio: 'ignore' });

  await waitJson(`http://127.0.0.1:${PORT}/json/version`);
  const list = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const target = list.find(x => x.type === 'page');
  if (!target || !target.webSocketDebuggerUrl) throw new Error('未找到 page target: ' + JSON.stringify(list));

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', () => res(), { once: true });
    ws.addEventListener('error', () => rej(new Error('DevTools WebSocket 连接失败')), { once: true });
  });
  cdp = new CDP(ws);

  // ---- 页面错误收集 ----
  const exceptions = [], consoleErrors = [], networkErrors = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') {
      exceptions.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      networkErrors.push(`${m.params.entry.url || ''} ${m.params.entry.source}: ${m.params.entry.text}`.trim());
    }
  });
  const mark = () => ({ exceptions: exceptions.length, consoleErrors: consoleErrors.length, networkErrors: networkErrors.length });
  const snapshot = mk => ({
    新增异常: exceptions.slice(mk.exceptions),
    新增consoleError: consoleErrors.slice(mk.consoleErrors)
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  // load 时刻探针：用来证明 three.js 不在首屏关键路径上（规格 §5.4）
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__loadAt = -1; window.addEventListener("load", () => { window.__loadAt = performance.now(); }, { once: true });'
  });

  async function ev(expr, gesture = false) {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: gesture });
    if (r.exceptionDetails) throw new Error('页面求值异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async function waitTrue(expr, timeout = 15000, label = expr) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await ev(`!!(${expr})`) === true) return true;
      await sleep(120);
    }
    throw new Error(`等待条件超时: ${label}`);
  }
  async function shot() {
    return (await cdp.send('Page.captureScreenshot', { format: 'png' })).data;
  }
  async function load(wait = "document.querySelectorAll('.card').length > 0") {
    await cdp.send('Page.navigate', { url: BASE });
    await waitTrue("document.readyState === 'complete'", 20000, 'document.readyState complete');
    await waitTrue(wait, 15000, wait);
    await sleep(300);
  }

  // ============ P1 桌面 ============
  phase('P1 桌面 1280×900：首屏零成本 / 层叠正确 / 不抢点击 / 确实在动');
  let mk = mark();
  await load();
  await waitTrue("document.querySelector('.fx3d-canvas')", 20000, '3D 背景画布出现');

  // three 的下载必须在 load 之后才开始
  const cost = await ev(`(() => {
    const r = performance.getEntriesByType('resource').find(x => x.name.indexOf('three.module') >= 0);
    return { loadAt: window.__loadAt, threeStart: r ? r.startTime : null, threeBytes: r ? r.transferSize : null };
  })()`);
  check('P1-1 页面仍完整渲染（条目卡存在）',
    await ev(`document.querySelectorAll('.card').length > 0`), await ev(`document.querySelectorAll('.card').length`));
  check('P1-2 three.js 请求起点晚于 load（不在首屏关键路径）',
    cost.threeStart !== null && cost.loadAt >= 0 && cost.threeStart > cost.loadAt, cost);

  const layer = await ev(`(() => {
    const cv = document.querySelector('.fx3d-canvas');
    const s = getComputedStyle(cv);
    const r = cv.getBoundingClientRect();
    return { position: s.position, zIndex: s.zIndex, pointerEvents: s.pointerEvents,
             w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight };
  })()`);
  check('P1-3 画布铺满视口且 position:fixed',
    layer.position === 'fixed' && Math.abs(layer.w - layer.vw) <= 1 && Math.abs(layer.h - layer.vh) <= 1, layer);
  check('P1-4 画布压在内容之下（z-index:-1）且不抢点击（pointer-events:none）',
    layer.zIndex === '-1' && layer.pointerEvents === 'none', layer);
  check('P1-5 画布不遮挡顶栏：顶栏区域命中的是顶栏自身而不是 canvas',
    await ev(`(() => {
      const el = document.elementFromPoint(600, 30);
      return !!el && el.tagName !== 'CANVAS' && !!el.closest('.topbar');
    })()`), true);

  const f1 = await shot();
  await sleep(500);
  const f2 = await shot();
  check('P1-6 相隔 500ms 两帧不同（背景确实在动）', f1 !== f2, { same: f1 === f2 });
  check('P1-7 桌面阶段无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));

  // ============ P2 手机 ============
  phase('P2 手机 375×812：窄档画布 / 全屏播放页唱片 / 转与停 / 收起还原');
  mk = mark();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await load();
  await waitTrue("document.querySelector('.fx3d-canvas')", 20000, '窄档 3D 背景画布出现');
  const mob = await ev(`(() => {
    const cv = document.querySelector('.fx3d-canvas');
    return { narrow: matchMedia('(max-width: 780px)').matches, canvas: !!cv,
             scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  })()`);
  check('P2-1 窄档媒体查询命中且背景画布存在（点数 350 由 fx3d.test.js 单测保证）',
    mob.narrow && mob.canvas, mob);
  check('P2-2 画布不撑出横向滚动', mob.scrollW <= mob.vw, mob);

  // 真实 audio（避免媒体 404 触发 player.js 的失败 alert），再展开全屏播放页
  await ev(`(async () => {
    const a = document.getElementById('audio-el');
    a.loop = true;
    a.src = ${JSON.stringify(WAV)};
    await a.play().catch(() => {});
    const bar = document.getElementById('player-bar');
    bar.classList.remove('hidden');
    document.getElementById('pb-title').textContent = '贵妃醉酒-严凤英-0008';
    document.getElementById('pb-meta').textContent = '京剧';
    bar.classList.add('expanded');
    document.body.classList.add('pb-expanded');
    return true;
  })()`, true);
  await waitTrue("document.querySelector('.fx3d-disc')", 20000, '唱片画布挂载');

  const disc = await ev(`(() => {
    const cv = document.querySelector('.fx3d-disc');
    const r = cv.getBoundingClientRect();
    const cover = document.getElementById('pb-cover');
    const bar = document.getElementById('player-bar');
    return {
      w: Math.round(r.width), h: Math.round(r.height),
      expect: Math.round(Math.min(innerWidth * 0.62, 250)),
      inside: !!cv.closest('#pf-cover-wrap'),
      coverVisibility: getComputedStyle(cover).visibility,
      bgCanvas: !!document.querySelector('.fx3d-canvas'),
      audioPaused: document.getElementById('audio-el').paused
    };
  })()`);
  check('P2-3 唱片画布尺寸 = 原封面占位（min(62vw, 250)）且挂进 #pf-cover-wrap',
    disc.inside && Math.abs(disc.w - disc.expect) <= 2 && Math.abs(disc.h - disc.expect) <= 2, disc);
  check('P2-4 原封面被隐藏（visibility:hidden，保留占位不跳布局）',
    disc.coverVisibility === 'hidden', disc.coverVisibility);

  const s1 = await shot();
  await sleep(600);
  const s2 = await shot();
  check('P2-5 播放中相隔 600ms 两帧不同（唱片在转）', !disc.audioPaused && s1 !== s2, { paused: disc.audioPaused, same: s1 === s2 });

  await ev(`document.getElementById('audio-el').pause()`, true);
  await sleep(1800);   // 约 0.35s 停转 + 约 0.4s 戏牌回正
  const p1 = await shot();
  await sleep(700);
  const p2 = await shot();
  check('P2-6 暂停后两帧完全相同（停稳且戏牌已回正）', p1 === p2, { same: p1 === p2 });

  await ev(`document.getElementById('pb-collapse').click()`, true);
  await sleep(800);
  const off = await ev(`(() => {
    const cover = document.getElementById('pb-cover');
    return { disc: !!document.querySelector('.fx3d-disc'),
             coverVisibility: getComputedStyle(cover).visibility,
             bgCanvas: !!document.querySelector('.fx3d-canvas') };
  })()`);
  check('P2-7 收起后唱片画布移除、封面恢复可见、背景画布仍在',
    !off.disc && off.coverVisibility === 'visible' && off.bgCanvas, off);
  check('P2-8 手机阶段无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));

  // ============ P3 reduced-motion ============
  phase('P3 prefers-reduced-motion：A1 与 D1 都不出现');
  mk = mark();
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await load();
  await sleep(1200);
  const rm = await ev(`(() => ({
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    canvas: !!document.querySelector('.fx3d-canvas'),
    csDisplay: (() => { const cv = document.querySelector('.fx3d-canvas'); return cv ? getComputedStyle(cv).display : null; })()
  }))()`);
  check('P3-1 媒体查询命中 reduce', rm.reduced === true, rm.reduced);
  check('P3-2 不渲染背景画布', rm.canvas === false, rm);

  await ev(`(async () => {
    const a = document.getElementById('audio-el');
    a.loop = true; a.src = ${JSON.stringify(WAV)};
    await a.play().catch(() => {});
    const bar = document.getElementById('player-bar');
    bar.classList.remove('hidden');
    document.getElementById('pb-title').textContent = '贵妃醉酒-严凤英-0008';
    bar.classList.add('expanded');
    return true;
  })()`, true);
  await sleep(1500);
  const rmDisc = await ev(`(() => ({
    disc: !!document.querySelector('.fx3d-disc'),
    coverVisibility: getComputedStyle(document.getElementById('pb-cover')).visibility
  }))()`);
  check('P3-3 全屏播放页不挂唱片，保留占位圆图', rmDisc.disc === false && rmDisc.coverVisibility === 'visible', rmDisc);
  check('P3-4 reduced-motion 下无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));

  // ============ P4 vendor 缺失降级 ============
  phase('P4 vendor 缺失降级：页面与播放页正常，仅 3D 静默消失');
  mk = mark();
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  renameSync(VENDOR, VENDOR_BAK);
  vendorMoved = true;
  await load();
  await sleep(1200);
  const degraded = await ev(`({ cards: document.querySelectorAll('.card').length,
                               canvas: !!document.querySelector('.fx3d-canvas') })`);
  check('P4-1 库缺失时首页仍完整渲染', degraded.cards > 0, degraded);
  check('P4-2 背景层静默消失（无画布、页面不报错）', degraded.canvas === false, degraded);
  check('P4-3 库文件确实请求失败（证明降级场景成立，非缓存命中）',
    networkErrors.slice(mk.networkErrors).some(t => t.indexOf('three.module') >= 0),
    networkErrors.slice(mk.networkErrors));
  check('P4-4 降级静默：无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));

  renameSync(VENDOR_BAK, VENDOR);
  vendorMoved = false;
  mk = mark();
  await load();
  await waitTrue("document.querySelector('.fx3d-canvas')", 20000, '复原后背景画布恢复');
  check('P4-5 复原库文件后背景层恢复', await ev(`!!document.querySelector('.fx3d-canvas')`), true);
  check('P4-6 全程未出现未捕获异常', exceptions.length === 0, exceptions);
  check('P4-7 vendor 库文件字节数 670681', statSync(VENDOR).size === VENDOR_BYTES, statSync(VENDOR).size);
} catch (err) {
  console.log('\n脚本中断:', err.message);
  results.push({ label: '脚本完整执行', ok: false });
} finally {
  if (vendorMoved && existsSync(VENDOR_BAK)) {
    try { renameSync(VENDOR_BAK, VENDOR); console.log('\n[vendor 已复原]'); } catch (e) { console.log('\n[vendor 复原失败]', e.message); }
  }
  try { if (cdp) cdp.ws.close(); } catch { }
  try { if (proc) proc.kill(); } catch { }
  await sleep(500);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch { }
  console.log('\n===== 汇总 =====');
  for (const r of results) if (!r.ok) console.log('  未通过:', r.label);
  console.log(`  检查项 ${results.length}，通过 ${results.filter(r => r.ok).length}，未通过 ${results.filter(r => !r.ok).length}`);
  console.log('  vendor 字节数:', existsSync(VENDOR) ? statSync(VENDOR).size : '文件缺失');
  process.exit(results.some(r => !r.ok) ? 1 : 0);
}
