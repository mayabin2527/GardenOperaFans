// 手机全屏播放页 3D 唱片 D1（规格 2026-10-31 §6）。
// 职责：在 .player-bar.expanded（手机全屏播放页）的中心画一张会转的黑胶唱片，转停跟音频联动。
// 三条铁律（与 bgfx.js 一致）：
//   1. 零侵入 player.js —— 只读三处 DOM 信号（#player-bar 的 class、#pb-title 文本、#pb-cover 的 src），
//      player.js 一行不改，也就不碰它满地的竞态防护；
//   2. 只换视觉不换布局 —— #pb-cover 用 visibility 隐藏（保留占位），画布绝对定位盖在原位；
//   3. 任何一步失败都静默退出，全屏页照旧显示占位圆图（与 cardsfx 的容错策略一致）。
// 回滚：删除本文件 + fx3d.css 里的 .fx3d-disc，并移除 main.js 里对 ./discfx.js 的调度。

import { readFxEnv, shouldRunFx, discLabel } from './fx3d.js';
import { pauseBgFx, resumeBgFx } from './bgfx.js';

/** three.js 模块缓存：与 bgfx.js 各自持有，动态 import 同一 URL 由浏览器缓存兜底。 */
let threeModule = null;

/** 单例。{mounted, stop} —— 重复 start 返回同一实例，避免挂出两套观察器。 */
let session = null;

/**
 * 按需加载 three.js。加载失败（vendor 缺失、网络中断）返回 null 而不是抛错。
 * @returns {Promise<object|null>}
 */
async function loadThree() {
  if (threeModule) return threeModule;
  try {
    threeModule = await import('../vendor/three.module.min.js');
    return threeModule;
  } catch (err) {
    console.warn('[discfx] three.js 加载失败，3D 唱片已跳过：', err);
    return null;
  }
}

/**
 * 画中心戏牌贴图（零素材：全部程序化）。数据现实是 23 条作品 cover 全为 null，
 * 所以中心不能贴封面，只能用分类首字 + 曲名前几字当戏牌（规格 §6.3）。
 * @param {object} THREE
 * @param {string} big 大字（分类首字）
 * @param {string} small 小字（曲名截断）
 */
function discTexture(THREE, big, small) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  c.fillStyle = '#f2e6cf';
  c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#c9a35a';
  c.lineWidth = S * 0.035;
  c.beginPath(); c.arc(S / 2, S / 2, S * 0.44, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#8a2b28';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `bold ${S * 0.42}px "Microsoft YaHei", serif`;
  c.fillText(big, S / 2, S * 0.43);
  c.font = `${S * 0.1}px "Microsoft YaHei", sans-serif`;
  c.fillText(small, S / 2, S * 0.72);
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}

/**
 * 建唱片场景并挂到 #pf-cover-wrap 里。
 * @param {object} THREE
 * @param {object} win
 * @param {{cover: HTMLElement, wrap: HTMLElement}} nodes
 * @param {{big: string, small: string}} text
 * @returns {{setSpeed: Function, setLabel: Function, stop: Function}|null}
 */
function build(THREE, win, nodes, text) {
  const { cover, wrap } = nodes;
  // 尺寸取原封面的真实占位（手机下为 min(62vw, 250px)），保证画布与占位完全重合
  const size = Math.round(cover.getBoundingClientRect().width) || Math.round(wrap.clientWidth);
  if (!size) return null;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  cam.position.z = 6.05;

  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(2.5, 3.5, 5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc9c3f0, 0.45);
  fill.position.set(-3, -1, 3);
  scene.add(fill);

  const root = new THREE.Group();
  const platter = new THREE.Group();   // 只有盘体自转，唱臂留在 root 上不动

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.42, 2.42, 0.12, 80),
    new THREE.MeshStandardMaterial({ color: 0x14141b, roughness: 0.42, metalness: 0.3 }));
  disc.rotation.x = Math.PI / 2;
  platter.add(disc);

  for (let i = 1; i <= 8; i++) {
    const r = 1.0 + i * 0.155;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.014, 96),
      new THREE.MeshBasicMaterial({ color: 0x9d92f0, transparent: true, opacity: 0.16, side: THREE.DoubleSide }));
    ring.position.z = 0.062;
    platter.add(ring);
  }

  const labelMat = new THREE.MeshBasicMaterial({ map: discTexture(THREE, text.big, text.small) });
  const label = new THREE.Mesh(new THREE.CircleGeometry(0.93, 72), labelMat);
  label.position.z = 0.064;
  platter.add(label);

  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.055, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  hole.position.z = 0.066;
  platter.add(hole);

  root.add(platter);

  const metal = new THREE.MeshStandardMaterial({ color: 0xc3c6d6, metalness: 0.85, roughness: 0.28 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 16), metal);
  rod.position.set(1.5, 1.34, 0.34);
  rod.rotation.z = -Math.PI / 3.2;
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.18, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x8b7cf6, metalness: 0.4, roughness: 0.4 }));
  head.position.set(2.34, 0.62, 0.34);
  head.rotation.z = -Math.PI / 3.2;
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 20), metal);
  pivot.rotation.x = Math.PI / 2;
  pivot.position.set(2.05, 2.24, 0.34);
  root.add(rod, head, pivot);

  root.rotation.set(0.1, -0.34, 0);   // 略侧转，露出盘体厚度与唱臂
  scene.add(root);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 2));
  renderer.setSize(size, size);
  const cv = renderer.domElement;
  cv.className = 'fx3d-disc';
  // 内联定位：与原封面完全重合；pointer-events:none 让点封面播放/暂停仍由 wrap 的监听负责
  cv.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);` +
    `width:${size}px;height:${size}px;border-radius:50%;pointer-events:none;display:block;`;

  cover.style.visibility = 'hidden';   // 保留占位：布局零变化
  wrap.appendChild(cv);

  let target = 1;
  let speed = 0;
  let settled = false;   // 已停稳且戏牌已正立：后续帧不再重绘
  let raf = 0;
  let prev = 0;

  function frame(now) {
    raf = win.requestAnimationFrame(frame);
    const dt = Math.min((prev ? now - prev : 16) / 1000, 0.1);
    prev = now;
    // 朝目标转速插值：起转缓、停转快，约 0.35s 停稳（规格 §6.4）；按帧率归一，30/60fps 手感一致
    const ease = target > speed ? 0.94 : 0.88;
    speed += (target - speed) * (1 - Math.pow(ease, dt * 60));
    // 收敛到位就钉死：保留 1e-3 级残余速度会让画面永远亚像素抖动，既费电也看不出在动
    if (Math.abs(target - speed) < 0.002) speed = target;

    if (speed || target) {
      settled = false;
      platter.rotation.z -= speed * 1.6 * dt;   // 满速约 3.9 秒/圈（与前置预览一致）
      renderer.render(scene, cam);
      return;
    }

    // 停稳后让戏牌缓缓回正：唱针落下时唱片可以停在任意角度，但倒立的中文看不清（适老）
    const TAU = Math.PI * 2;
    const norm = ((platter.rotation.z % TAU) + TAU) % TAU;
    const delta = norm > Math.PI ? norm - TAU : norm;   // 归零的最近方向，取值 [-π, π)
    if (Math.abs(delta) < 0.002) {
      if (settled) return;                  // 已正立：不重绘，画面定住
      platter.rotation.z -= delta;
      settled = true;
      renderer.render(scene, cam);
      return;
    }
    platter.rotation.z -= delta * Math.min(1, dt * 8);   // 约 0.4s 回正，最多转半圈
    renderer.render(scene, cam);
  }

  function start() {
    if (raf) return;
    prev = 0;
    raf = win.requestAnimationFrame(frame);
  }

  function halt() {
    if (!raf) return;
    win.cancelAnimationFrame(raf);
    raf = 0;
  }

  // 页面不可见时彻底停帧：全屏播放页在后台继续跑 WebGL 是纯浪费
  const onVisible = () => { if (win.document.hidden) halt(); else start(); };
  win.document.addEventListener('visibilitychange', onVisible);

  start();

  return {
    setSpeed(v) { target = Math.max(0, Math.min(1, v)); },
    setLabel(t) {
      const old = labelMat.map;
      labelMat.map = discTexture(THREE, t.big, t.small);
      labelMat.needsUpdate = true;
      old?.dispose();
      // 已停稳时 frame 会早退不重绘，这里必须显式渲一次 —— 否则换曲后戏牌永远停在上一个曲名
      renderer.render(scene, cam);
    },
    stop() {
      halt();
      win.document.removeEventListener('visibilitychange', onVisible);
      // 展开/收起会来回很多次，必须逐个释放，否则反复使用会累积 GPU 资源
      scene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of list) { m.map?.dispose(); m.dispose(); }
        }
      });
      renderer.dispose();
      cv.remove();
      cover.style.visibility = '';
    }
  };
}

/**
 * 启动播放页唱片层。幂等：已启动时返回同一实例。
 * @param {{win?: object, env?: object}} [deps] 测试注入点；生产运行缺省回落真实 window
 * @returns {Promise<object|null>} 实例（含 mounted / stop）；未启动时返回 null
 */
export async function startDiscFx(deps = {}) {
  if (session) return session;
  try {
    const win = deps.win ?? (typeof window !== 'undefined' ? window : null);
    if (!win) return null;                            // 1. 非浏览器环境
    const env = deps.env ?? readFxEnv(win);
    if (!shouldRunFx(env)) return null;               // 2. reduced-motion / 省流量 / 无 WebGL / 低核心数
    const doc = win.document;
    const bar = doc.getElementById('player-bar');
    const cover = doc.getElementById('pb-cover');
    const wrap = doc.getElementById('pf-cover-wrap');
    const titleEl = doc.getElementById('pb-title');
    const metaEl = doc.getElementById('pb-meta');
    const audio = doc.getElementById('audio-el');
    if (!bar || !cover || !wrap || !audio) return null;   // 3. 页面结构不符（缺播放条）

    let live = null;        // 当前挂载的唱片实例
    let mounting = false;   // 挂载中（动态 import 期间）：避免重复进入

    const label = () => discLabel(titleEl?.textContent, metaEl?.textContent);

    async function mount() {
      if (live || mounting) return;
      mounting = true;
      try {
        // 全屏页的规则全在 @media (max-width:780px) 里；桌面态 wrap 是 display:contents，
        // 此时绝对定位会落到视口上，宁可不挂载
        const cs = win.getComputedStyle ? win.getComputedStyle(wrap) : null;
        if (!cs || cs.display === 'contents') return;
        const THREE = await loadThree();
        if (!THREE) return;                             // 4. vendor 缺失或加载失败
        // 等一帧：全屏层刚显示出来时 #pb-cover 还量不到尺寸
        await new Promise(done => win.requestAnimationFrame(() => done()));
        if (!bar.classList.contains('expanded')) return; // 等待期间用户已收起
        live = build(THREE, win, { cover, wrap }, label());
        if (!live) return;
        live.setSpeed(audio.paused ? 0 : 1);
        pauseBgFx();   // 全屏页不透明，背景层一个像素都看不见 —— 停掉省 GPU（规格 §6.5）
      } catch (err) {
        console.warn('[discfx] 3D 唱片初始化失败，已跳过：', err);
        live = null;
      } finally {
        mounting = false;
      }
    }

    function unmount() {
      if (!live) return;
      live.stop();
      live = null;
      resumeBgFx();
    }

    function sync() {
      if (bar.classList.contains('expanded')) {
        mount();
        if (live) live.setLabel(label());   // 已挂载时换曲：只换戏牌贴图，不重建场景
      } else {
        unmount();
      }
    }

    const onPlay = () => { if (live) live.setSpeed(1); };
    const onPause = () => { if (live) live.setSpeed(0); };

    // 只读 DOM 信号，不往 player.js 里加一行（规格 §6.1）
    const mo = new win.MutationObserver(sync);
    mo.observe(bar, { attributes: true, attributeFilter: ['class'] });
    // #pb-title 才是真正在变的信号：23 条作品 cover 全为 null，src 恒为同一张占位图
    if (titleEl) mo.observe(titleEl, { childList: true, characterData: true, subtree: true });
    mo.observe(cover, { attributes: true, attributeFilter: ['src'] });
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    session = {
      get mounted() { return !!live; },
      stop() {
        unmount();
        mo.disconnect();
        audio.removeEventListener('play', onPlay);
        audio.removeEventListener('pause', onPause);
        session = null;
      }
    };
    sync();   // 脚本迟到而全屏页已展开时，立刻补挂
    return session;
  } catch (err) {
    // 装饰性特效失败绝不能影响播放页既有行为
    console.warn('[discfx] 播放页唱片层初始化失败，已跳过：', err);
    return null;
  }
}
