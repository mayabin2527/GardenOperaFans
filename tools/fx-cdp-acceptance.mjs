// 卡片科幻特效层浏览器验收脚本（规格 2026-09-22 §10 第 5～11 项 / 计划 Task F）。
// 零依赖：Node 22+ 自带全局 fetch 与 WebSocket，直接用 Chrome DevTools Protocol 驱动本机 Chrome。
// 前置：① 在仓库根目录跑 `npx --yes http-server site -p 8080`；② 本机有 Chrome（可用 FX_CHROME 环境变量覆盖路径）。
// 四阶段：P1 桌面 1280×900（倾斜/复位/回收/resize 监听不累积）P2 手机 375×812（门槛拦截/触摸滚动/:active）P3 reduced-motion
//        P4 vendor 缺失降级（临时改名库文件，finally 无条件复原，收尾复核 8887/1092 字节）。
// 用法：node tools/fx-cdp-acceptance.mjs   → 43 项全通过时退出码 0。
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, renameSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.FX_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const BASE = 'http://127.0.0.1:8080/';
const VENDOR = 'site/vendor/vanilla-tilt.min.js';
const VENDOR_BAK = 'site/vendor/_tmp-vanilla-tilt.min.js.bak';
const PROFILE = mkdtempSync(join(tmpdir(), 'fx-cdp-'));

const sleep = ms => new Promise(r => setTimeout(r, ms));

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
let cdpReady = false;

try {
  if (!existsSync(CHROME)) throw new Error('未找到 Chrome: ' + CHROME);
  proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu',
    '--window-size=1280,900', 'about:blank'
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
  cdpReady = true;

  // ---- 页面错误收集：未捕获异常 / console.error / 网络错误分开归类 ----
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

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); // 等价 Ctrl+F5：文档与子资源都不吃缓存

  async function ev(expr) {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('页面求值异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async function waitTrue(expr, timeout = 12000, label = expr) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await ev(`!!(${expr})`) === true) return true;
      await sleep(120);
    }
    throw new Error(`等待条件超时: ${label}`);
  }
  async function load() {
    await cdp.send('Page.navigate', { url: BASE });
    await waitTrue("document.readyState === 'complete'", 15000, 'document.readyState complete');
    await waitTrue("document.querySelectorAll('.cat-card').length > 0", 12000, '首页剧种卡渲染');
    await sleep(250);
  }
  async function hover(sel, index = 0) {
    const pt = await ev(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(sel)})[${index}];
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      return null;
    })()`);
    void pt;
    await sleep(250);
    const c = await ev(`(() => {
      const el = document.querySelectorAll(${JSON.stringify(sel)})[${index}];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!c) throw new Error('找不到元素: ' + sel);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y, buttons: 0 });
    await sleep(450);
    return c;
  }
  const snapshot = n => ({
    exceptions: exceptions.slice(n.exceptions),
    consoleErrors: consoleErrors.slice(n.consoleErrors),
    networkErrors: networkErrors.slice(n.networkErrors)
  });
  const mark = () => ({ exceptions: exceptions.length, consoleErrors: consoleErrors.length, networkErrors: networkErrors.length });

  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const add = window.addEventListener, remove = window.removeEventListener;
      const st = { add: 0, remove: 0 };
      window.__rsProbe = st;
      window.addEventListener = function (type, ...rest) { if (type === 'resize') st.add++; return add.call(this, type, ...rest); };
      window.removeEventListener = function (type, ...rest) { if (type === 'resize') st.remove++; return remove.call(this, type, ...rest); };
    })();`
  });

  // ============ P1 桌面 ============
  phase('P1 桌面 1280×900：倾斜 / 条目不倾斜 / 复位 / 切路由重建后重新生效 / resize 监听不累积');
  // 视口锁定为计划要求的桌面尺寸（headless 窗口含浏览器不占像素，须显式覆盖）
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  let mk = mark();
  const base = await ev(`(() => ({
    catCards: document.querySelectorAll('.cat-card').length,
    cards: document.querySelectorAll('.card').length,
    hoverHover: matchMedia('(hover: hover)').matches,
    pointerFine: matchMedia('(pointer: fine)').matches,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    innerW: innerWidth, innerH: innerHeight,
    rs: window.__rsProbe
  }))()`);
  check('P1-1 首页渲染剧种卡与条目卡', base.catCards > 0 && base.cards > 0, { catCards: base.catCards, cards: base.cards });
  check('P1-2 媒体门槛命中桌面（hover:hover + pointer:fine）',
    base.hoverHover === true && base.pointerFine === true && base.reducedMotion === false,
    { hoverHover: base.hoverHover, pointerFine: base.pointerFine, reducedMotion: base.reducedMotion, viewport: base.innerW + 'x' + base.innerH });
  check('P1-3 初始化后 resize 监听净增量 = 剧种卡数（每实例 1 个）',
    base.rs.add - base.rs.remove === base.catCards, { ...base.rs, net: base.rs.add - base.rs.remove, catCards: base.catCards });

  await hover('.cat-card');
  const tiltOn = await ev(`(() => {
    const el = document.querySelector('.cat-card');
    const g = el.querySelector('.js-tilt-glare');
    return { transform: el.style.transform, overflow: getComputedStyle(el).overflow,
             glareCount: el.querySelectorAll('.js-tilt-glare').length,
             glareRadius: g ? getComputedStyle(g).borderRadius : null,
             totalGlare: document.querySelectorAll('.js-tilt-glare').length };
  })()`);
  check('P1-4 剧种卡被倾斜（transform 含 perspective/rotateX/rotateY）',
    /perspective/.test(tiltOn.transform) && /rotateX/.test(tiltOn.transform) && /rotateY/.test(tiltOn.transform), tiltOn.transform);
  check('P1-5 随动高光存在且继承圆角、卡片矩形被裁剪',
    tiltOn.glareCount === 1 && tiltOn.glareRadius !== '0px' && tiltOn.overflow === 'hidden',
    { glareCount: tiltOn.glareCount, glareRadius: tiltOn.glareRadius, overflow: tiltOn.overflow, totalGlare: tiltOn.totalGlare });

  await hover('.card');
  const itemTilt = await ev(`(() => {
    const el = document.querySelector('.card');
    return { transform: el.style.transform, borderColor: getComputedStyle(el).borderColor };
  })()`);
  check('P1-6 条目卡不倾斜（transform 为空）', itemTilt.transform === '', itemTilt);

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 4, buttons: 0 });
  await sleep(600);
  const reset = await ev(`document.querySelector('.cat-card').style.transform`);
  check('P1-7 指针移出后倾斜复位（rotateX/rotateY 归零）', /rotateX\(0(deg)?\)/.test(reset) && /rotateY\(0(deg)?\)/.test(reset), reset);

  const probe0 = await ev(`(() => {
    const el = document.querySelector('.cat-card');
    window.__probe = { el, instance: el.vanillaTilt, transform: el.style.transform };
    return { hasInstance: el.vanillaTilt != null, transform: el.style.transform };
  })()`);
  check('P1-8 前置：当前剧种卡上确实挂着 tilt 实例', probe0.hasInstance === true, probe0);

  const trip = async () => {
    await ev(`location.hash = '#/favorites'`);
    await waitTrue("document.querySelectorAll('.cat-card').length === 0", 8000, '切到收藏页');
    await sleep(200);
    await ev(`location.hash = '#/'`);
    await waitTrue("document.querySelectorAll('.cat-card').length > 0", 8000, '切回首页');
    await sleep(300);
  };
  await trip();
  const rec1 = await ev(`(() => ({
    isConnected: window.__probe.el.isConnected,
    oldInstance: window.__probe.el.vanillaTilt == null,
    oldTransform: window.__probe.el.style.transform,
    newInstances: document.querySelectorAll('.js-tilt-glare').length,
    catCards: document.querySelectorAll('.cat-card').length,
    rs: window.__rsProbe
  }))()`);
  check('P1-9 切路由后旧元素脱离文档', rec1.isConnected === false, rec1.isConnected);
  check('P1-10 旧实例已被 destroy 回收（vanillaTilt == null）', rec1.oldInstance === true, rec1.oldInstance);
  check('P1-11 旧元素 transform 残留被清空', rec1.oldTransform === '', rec1.oldTransform);
  check('P1-12 重建后新 DOM 上 tilt 重新生效',
    rec1.newInstances === rec1.catCards && rec1.newInstances > 0,
    { newInstances: rec1.newInstances, catCards: rec1.catCards });

  await hover('.cat-card');
  const tiltNew = await ev(`(() => {
    const el = document.querySelector('.cat-card');
    return { transform: el.style.transform, glareCount: document.querySelectorAll('.js-tilt-glare').length };
  })()`);
  check('P1-13 新一轮悬停确实产生倾斜', /perspective/.test(tiltNew.transform) && /rotateX/.test(tiltNew.transform), tiltNew);

  await trip();
  const rec2 = await ev(`(() => ({
    isConnected: window.__probe.el.isConnected,
    oldInstance: window.__probe.el.vanillaTilt == null,
    oldTransform: window.__probe.el.style.transform,
    instances: document.querySelectorAll('.js-tilt-glare').length,
    catCards: document.querySelectorAll('.cat-card').length,
    rs: window.__rsProbe
  }))()`);
  check('P1-14 第二轮往返后旧实例仍被回收（不累积）',
    rec2.isConnected === false && rec2.oldInstance === true && rec2.oldTransform === '',
    { isConnected: rec2.isConnected, oldInstance: rec2.oldInstance, oldTransform: rec2.oldTransform });
  check('P1-15 两轮往返后 resize 监听净增量仍 = 剧种卡数（非 3 倍累积）',
    rec2.rs.add - rec2.rs.remove === rec2.catCards,
    { ...rec2.rs, net: rec2.rs.add - rec2.rs.remove, catCards: rec2.catCards, 若泄漏则为: rec2.catCards * 3 });
  check('P1-16 页面上 tilt 实例数恒等于剧种卡数',
    rec2.instances === rec2.catCards, { instances: rec2.instances, catCards: rec2.catCards });
  check('P1-17 桌面运行期无未捕获异常 / console.error',
    exceptions.length === 0 && consoleErrors.length === 0, snapshot(mk));

  // ============ P2 手机 375×812 ============
  phase('P2 手机 375×812：门槛拦截 / 无横向溢出 / :active 变色 / 滚动不跟随');
  mk = mark();
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 812, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: 'portraitPrimary', angle: 0 }
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await load();
  const mob = await ev(`(() => ({
    hoverHover: matchMedia('(hover: hover)').matches,
    pointerFine: matchMedia('(pointer: fine)').matches,
    hoverNone: matchMedia('(hover: none)').matches,
    pointerCoarse: matchMedia('(pointer: coarse)').matches,
    innerW: innerWidth, innerH: innerHeight,
    docScrollW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth,
    catCards: document.querySelectorAll('.cat-card').length,
    cards: document.querySelectorAll('.card').length,
    catGlare: document.querySelectorAll('.cat-card .js-tilt-glare').length,
    cardGlare: document.querySelectorAll('.card .js-tilt-glare').length,
    catTransform: document.querySelector('.cat-card').style.transform,
    cardTransform: document.querySelector('.card').style.transform,
    rs: window.__rsProbe
  }))()`);
  check('P2-1 媒体特性确实切到 (hover:none) + (pointer:coarse)',
    mob.hoverHover === false && mob.pointerFine === false && mob.hoverNone === true && mob.pointerCoarse === true,
    { hoverHover: mob.hoverHover, pointerFine: mob.pointerFine, hoverNone: mob.hoverNone, pointerCoarse: mob.pointerCoarse, viewport: mob.innerW + 'x' + mob.innerH });
  check('P2-2 无横向溢出（scrollWidth ≤ 375）', mob.docScrollW <= 375 && mob.bodyScrollW <= 375,
    { docScrollW: mob.docScrollW, bodyScrollW: mob.bodyScrollW });
  check('P2-3 剧种卡与条目卡均未初始化 tilt（无 glare、transform 为空）',
    mob.catGlare === 0 && mob.cardGlare === 0 && mob.catTransform === '' && mob.cardTransform === '',
    { catGlare: mob.catGlare, cardGlare: mob.cardGlare, catTransform: mob.catTransform, cardTransform: mob.cardTransform });
  check('P2-4 手机端不注册任何 resize 监听', mob.rs.add - mob.rs.remove === 0, mob.rs);

  async function centerOf(sel) {
    return await ev(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
  }

  // ---- 触摸拖动滚动：从非链接的 .section-label 起手，避免被识别成点击 ----
  const from = await centerOf('.section-label');
  await sleep(350);
  const scrollBefore = await ev('scrollY');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  for (const dy of [60, 120, 180, 240]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x, y: from.y - dy }] });
    await sleep(60);
  }
  const during = await ev(`({ y: scrollY, hash: location.hash, transform: document.querySelector('.cat-card').style.transform })`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(500);
  const scrollAfter = await ev('scrollY');
  check('P2-5 触摸拖动产生纵向滚动且未误触发导航',
    scrollAfter > scrollBefore && (during.hash === '' || during.hash === '#/'), { before: scrollBefore, during: during.y, after: scrollAfter, hash: during.hash });
  check('P2-6 滚动全程卡片未出现倾斜跟随（transform 恒为空）', during.transform === '', during.transform);

  // ---- :active 强调：合成触摸实测不上报 :active，改用 CSS.forcePseudoState 确定性验证级联 ----
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const doc = await cdp.send('DOM.getDocument', { depth: 1 });
  const catNode = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '.cat-card' });
  const itemNode = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '.card' });
  await cdp.send('CSS.forcePseudoState', { nodeId: catNode.nodeId, forcedPseudoClasses: ['active'] });
  await cdp.send('CSS.forcePseudoState', { nodeId: itemNode.nodeId, forcedPseudoClasses: ['active'] });
  await sleep(150);
  const activeStyle = await ev(`(() => {
    const a = getComputedStyle(document.querySelector('.cat-card'));
    const b = getComputedStyle(document.querySelector('.card'));
    return { cat: a.borderColor, catShadow: a.boxShadow, item: b.borderColor, itemShadow: b.boxShadow };
  })()`);
  check('P2-7 (hover:none) 下 :active 给剧种卡与条目卡加 --accent 边框与光晕',
    activeStyle.cat === 'rgb(106, 90, 224)' && activeStyle.item === 'rgb(106, 90, 224)' && activeStyle.catShadow !== 'none',
    activeStyle);

  // 反证：脱离 (hover: none) 后同一强制 :active 不再给强调 → 强调确实来自移动块
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await sleep(350);
  const desktopActive = await ev(`(() => {
    const a = getComputedStyle(document.querySelector('.cat-card'));
    return { hoverNone: matchMedia('(hover: none)').matches, cat: a.borderColor, shadow: a.boxShadow };
  })()`);
  check('P2-8 反证：脱离 (hover:none) 后强制 :active 不再强调',
    desktopActive.hoverNone === false && desktopActive.cat !== 'rgb(106, 90, 224)', desktopActive);

  // ---- 真实触摸点击：验证触摸目标有效（按住期间的边框色仅作观察，合成触摸不上报 :active）----
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 812, deviceScaleFactor: 2, mobile: true,
    screenOrientation: { type: 'portraitPrimary', angle: 0 }
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await load();
  const tapAt = await centerOf('.cat-card');
  await sleep(350);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tapAt.x, y: tapAt.y }] });
  await sleep(300);
  const pressed = await ev(`getComputedStyle(document.querySelector('.cat-card')).borderColor`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(800);
  const afterTap = await ev(`({ hash: location.hash, cards: document.querySelectorAll('.card').length, catCards: document.querySelectorAll('.cat-card').length })`);
  check('P2-9 真实触摸点击剧种卡成功跳转分类页（触摸目标有效）',
    afterTap.hash.indexOf('/category/') >= 0 && afterTap.cards > 0, afterTap);
  console.log(`  INFO | P2-10 真实触摸按住期间边框色: ${pressed}（合成触摸不上报 :active，仅供观察）`);
  check('P2-11 手机端无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));

  // ============ P3 prefers-reduced-motion: reduce ============
  phase('P3 prefers-reduced-motion:reduce：门槛拦截 + 关闭块生效 + CSSOM 退路断言');
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  mk = mark();
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await load();
  const beforeHover = await ev(`getComputedStyle(document.querySelector('.cat-card'), '::after').animationName`);
  await hover('.cat-card');
  const rm = await ev(`(() => {
    const el = document.querySelector('.cat-card');
    const af = getComputedStyle(el, '::after');
    const sheets = [];
    for (const s of document.styleSheets) if ((s.href || '').indexOf('cardsfx.css') >= 0) sheets.push(s);
    const sheet = sheets[0] || null;
    let totalRules = 0, rmBlocks = 0, rmAnimationName = null, kfNames = [], rmRuleTexts = [], hoverMedia = [];
    if (sheet) {
      for (const r of sheet.cssRules) {
        totalRules++;
        const t = r.cssText;
        if (t.indexOf('@keyframes') === 0) kfNames.push(t.slice(0, 34));
        if (r.type === CSSRule.MEDIA_RULE) {
          const cond = r.conditionText || r.media.mediaText;
          if (cond.indexOf('prefers-reduced-motion') >= 0) {
            rmBlocks++;
            rmRuleTexts.push(t.slice(0, 170));
            for (const inner of r.cssRules) {
              if ((inner.selectorText || '').indexOf('after') >= 0) rmAnimationName = inner.style.animationName;
            }
          }
          if (cond.indexOf('hover') >= 0) hoverMedia.push(cond);
        }
      }
    }
    return { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      hoverHover: matchMedia('(hover: hover)').matches,
      catTransform: el.style.transform,
      inlineTransition: el.style.transition, inlineWillChange: el.style.willChange,
      glare: document.querySelectorAll('.js-tilt-glare').length,
      afterAnimationName: af.animationName, afterOpacity: af.opacity,
      rs: window.__rsProbe,
      sheetFound: !!sheet, totalRules, rmBlocks, rmAnimationName, kfNames, rmRuleTexts, hoverMedia };
  })()`);
  check('P3-1 媒体查询命中 reduce', rm.reducedMotion === true, rm.reducedMotion);
  check('P3-2 未初始化 tilt（无 glare、无内联 transform/transition/willChange）',
    rm.glare === 0 && rm.catTransform === '' && rm.inlineTransition === '' && rm.inlineWillChange === '', rm);
  check('P3-3 悬停时 ::after 动画名为 none（关闭块生效，未悬停时也为 none）',
    rm.afterAnimationName === 'none' && beforeHover === 'none', { beforeHover, hovered: rm.afterAnimationName });
  check('P3-4 未注册任何 resize 监听', rm.rs.add - rm.rs.remove === 0, rm.rs);
  check('P3-5 退路断言：cardsfx.css 被加载且存在唯一 reduced-motion 关闭块',
    rm.sheetFound === true && rm.rmBlocks === 1, { sheetFound: rm.sheetFound, totalRules: rm.totalRules, rmBlocks: rm.rmBlocks });
  check('P3-6 退路断言：关闭块内声明 animationName = none（非字符串匹配原始简写）',
    rm.rmAnimationName === 'none', { rmAnimationName: rm.rmAnimationName, 关闭块原文: rm.rmRuleTexts[0] });
  check('P3-7 退路断言：@keyframes cfxSweep 存在、(hover: hover)/(hover: none) 两块都存在',
    rm.kfNames.some(t => t.indexOf('cfxSweep') >= 0) && rm.hoverMedia.length >= 2,
    { kfNames: rm.kfNames, hoverMedia: rm.hoverMedia });
  check('P3-8 reduced-motion 下无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));

  // ============ P4 vendor 缺失降级 ============
  phase('P4 vendor 缺失降级：页面与导航正常，仅倾斜失效');
  mk = mark();
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  renameSync(VENDOR, VENDOR_BAK);
  vendorMoved = true;
  await load();
  const degraded = await ev(`(() => ({
    catCards: document.querySelectorAll('.cat-card').length,
    cards: document.querySelectorAll('.card').length,
    catGlare: document.querySelectorAll('.cat-card .js-tilt-glare').length,
    catTransform: document.querySelector('.cat-card').style.transform,
    catBorder: getComputedStyle(document.querySelector('.cat-card')).borderColor,
    rs: window.__rsProbe
  }))()`);
  check('P4-1 库缺失时首页仍完整渲染（剧种卡与条目卡都在）',
    degraded.catCards > 0 && degraded.cards > 0, { catCards: degraded.catCards, cards: degraded.cards });
  check('P4-2 倾斜静默失效（无 glare、无内联 transform）',
    degraded.catGlare === 0 && degraded.catTransform === '', degraded);
  await ev(`(() => {
    const a = document.querySelector('.cat-card');
    const h = a.getAttribute('href') || '';
    location.hash = h.indexOf('#') === 0 ? h : '#/';
    return h;
  })()`);
  await waitTrue("document.querySelectorAll('.card').length > 0", 8000, '分类页条目卡渲染');
  const navOk = await ev(`({ cards: document.querySelectorAll('.card').length, hash: location.hash })`);
  check('P4-3 库缺失时导航与分类页仍可用', navOk.cards > 0, navOk);
  check('P4-4 降级静默：无未捕获异常 / console.error',
    exceptions.length === mk.exceptions && consoleErrors.length === mk.consoleErrors, snapshot(mk));
  check('P4-5 库文件确实请求失败（证明降级场景成立，非缓存命中）',
    networkErrors.slice(mk.networkErrors).some(t => t.indexOf('vanilla-tilt') >= 0),
    networkErrors.slice(mk.networkErrors));
  renameSync(VENDOR_BAK, VENDOR);
  vendorMoved = false;
  mk = mark();
  await ev(`location.hash = '#/'`);
  await load();
  const restored = await ev(`({ glare: document.querySelectorAll('.js-tilt-glare').length, catCards: document.querySelectorAll('.cat-card').length })`);
  check('P4-6 复原库文件后倾斜恢复（实例数 = 剧种卡数）',
    restored.glare === restored.catCards && restored.glare > 0, restored);
  check('P4-7 全程未出现未捕获异常', exceptions.length === 0, exceptions);
  check('P4-8 vendor 库文件字节数 8887', statSync(VENDOR).size === 8887, statSync(VENDOR).size);
} catch (err) {
  console.log('\n脚本中断:', err.message);
  results.push({ label: '脚本完整执行', ok: false });
} finally {
  if (vendorMoved && existsSync(VENDOR_BAK)) {
    try { renameSync(VENDOR_BAK, VENDOR); console.log('\n[vendor 已复原]'); } catch (e) { console.log('\n[vendor 复原失败]', e.message); }
  }
  try { if (cdp) cdp.ws.close(); } catch {}
  try { if (proc) proc.kill(); } catch {}
  await sleep(500);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  console.log('\n===== 汇总 =====');
  for (const r of results) if (!r.ok) console.log('  未通过:', r.label);
  console.log(`  检查项 ${results.length}，通过 ${results.filter(r => r.ok).length}，未通过 ${results.filter(r => !r.ok).length}`);
  console.log('  vendor 字节数:', existsSync(VENDOR) ? statSync(VENDOR).size : '文件缺失');
  process.exit(results.some(r => !r.ok) ? 1 : 0);
}
