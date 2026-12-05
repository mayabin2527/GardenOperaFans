// 全站 3D 背景层 A1（规格 2026-10-31 §5）。
// 职责：在页面最底层画一片缓慢漂移的星野 + 一张地平面网格，纯装饰、不改任何内容。
// 三条铁律：
//   1. 静态 import 会把 three.js（670KB）拖进首屏 → three 只在这里动态 import，且先过门槛再下载；
//   2. 画布必须 z-index:-1 且 pointer-events:none，才能既在内容之下又不抢点击；
//   3. 任何一步失败都静默返回 null，绝不影响既有页面行为（与 cardsfx 的容错策略一致）。
// 回滚：删除本文件 + fx3d.css + vendor/three*，并移除 main.js 末尾的调度块。

import { readFxEnv, shouldRunFx, qualityFor } from './fx3d.js';

/** three.js 模块缓存：多次 start 只解析一次，避免重复下载与求值。 */
let threeModule = null;

/** 单例状态。{canvas, pause, resume, stop} —— 已在运行时重复 start 直接返回同一实例。 */
let instance = null;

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
    console.warn('[bgfx] three.js 加载失败，3D 背景已跳过：', err);
    return null;
  }
}

/**
 * 生成圆点贴图。PointsMaterial 不贴图时渲染成实心方块，必须给一张径向渐变的软圆点。
 * @param {object} THREE
 */
function dotTexture(THREE) {
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}

/**
 * 建场景并启动渲染循环。
 * @param {object} THREE
 * @param {Window & typeof globalThis} win
 * @param {{points: number, fps: number, dprCap: number}} q
 */
function build(THREE, win, q) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, win.innerWidth / win.innerHeight, 0.1, 200);
  camera.position.z = 0;

  // 星点：浅色底必须用 NormalBlending —— 加法混合在浅底上会把星点推向纯白，几乎看不见
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(q.points * 3);
  const col = new Float32Array(q.points * 3);
  const palette = [new THREE.Color(0x5b4ad6), new THREE.Color(0x1f7d99), new THREE.Color(0x7d76ad)];
  for (let i = 0; i < q.points; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 96;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 60;
    pos[i * 3 + 2] = -12 - Math.random() * 35;
    const c = palette[i % palette.length];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 1.15, map: dotTexture(THREE), vertexColors: true, transparent: true,
    opacity: 0.55, depthWrite: false, blending: THREE.NormalBlending
  }));
  scene.add(stars);

  const grid = new THREE.GridHelper(140, 56, 0x6a5ae0, 0xc9c3f0);
  grid.position.y = -9.5;
  grid.material.transparent = true;
  grid.material.opacity = 0.32;
  scene.add(grid);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, q.dprCap));
  renderer.setSize(win.innerWidth, win.innerHeight);
  const cv = renderer.domElement;
  cv.className = 'fx3d-canvas';
  // 内联定位：首帧就有，不依赖样式表是否已解析
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block;';
  document.body.appendChild(cv);

  const interval = 1000 / q.fps;   // 主动节流：手机 30fps，不追满 60
  let raf = 0;
  let last = 0;
  let paused = false;
  let prev = 0;

  function frame(now) {
    raf = win.requestAnimationFrame(frame);
    if (paused) return;
    if (now - last < interval) return;      // 未到目标帧间隔，跳过本次渲染
    last = now;
    // 用真实时间步长推进，保证 30fps 与 60fps 下视觉速度一致；首帧与长卡顿按 0.1s 封顶
    const dt = Math.min((prev ? now - prev : interval) / 1000, 0.1);
    prev = now;
    stars.rotation.y += 0.042 * dt;
    stars.position.y -= 0.72 * dt;
    if (stars.position.y < -14) stars.position.y = 14;
    grid.rotation.y += 0.024 * dt;
    renderer.render(scene, camera);
  }

  function start() {
    if (raf) return;
    prev = 0;
    last = 0;
    raf = win.requestAnimationFrame(frame);
  }

  function halt() {
    if (!raf) return;
    win.cancelAnimationFrame(raf);
    raf = 0;
  }

  // 页面不可见时彻底停帧：后台标签页继续跑 WebGL 是纯浪费（手机尤其明显）
  const onVisible = () => { if (document.hidden) halt(); else start(); };
  document.addEventListener('visibilitychange', onVisible);

  // 尺寸变化去抖：连续 resize 时只重建一次投影与画布尺寸
  let rzTimer = 0;
  const onResize = () => {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => {
      camera.aspect = win.innerWidth / win.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(win.innerWidth, win.innerHeight);
    }, 150);
  };
  win.addEventListener('resize', onResize);

  start();

  return {
    canvas: cv,
    pause() { paused = true; halt(); },
    resume() { if (!paused) return; paused = false; start(); },
    stop() {
      halt();
      clearTimeout(rzTimer);
      document.removeEventListener('visibilitychange', onVisible);
      win.removeEventListener('resize', onResize);
      geo.dispose();
      stars.material.map?.dispose();
      stars.material.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      renderer.dispose();
      cv.remove();
      instance = null;
    }
  };
}

/**
 * 启动背景层。幂等：已启动时返回同一实例。
 * @param {{win?: object, env?: object}} [deps] 测试注入点；生产运行缺省回落真实 window
 * @returns {Promise<object|null>} 实例（含 pause/resume/stop）；未启动时返回 null
 */
export async function startBgFx(deps = {}) {
  if (instance) return instance;
  try {
    const win = deps.win ?? (typeof window !== 'undefined' ? window : null);
    if (!win) return null;                            // 1. 非浏览器环境
    const env = deps.env ?? readFxEnv(win);
    if (!shouldRunFx(env)) return null;               // 2. reduced-motion / 省流量 / 无 WebGL / 低核心数
    const THREE = await loadThree();
    if (!THREE) return null;                          // 3. vendor 缺失或加载失败
    instance = build(THREE, win, qualityFor(env));
    return instance;
  } catch (err) {
    // 装饰性特效失败绝不能影响页面既有行为
    console.warn('[bgfx] 3D 背景初始化失败，已跳过：', err);
    return null;
  }
}

/** 暂停渲染（画面定格但保留画布）。全屏播放页展开时由 discfx 调用，避免两层同时烧 GPU。 */
export function pauseBgFx() {
  if (instance) instance.pause();
}

/** 恢复渲染。 */
export function resumeBgFx() {
  if (instance) instance.resume();
}

/** 停止并释放全部资源（回滚 / 测试用）。 */
export function stopBgFx() {
  if (instance) instance.stop();
  instance = null;
}
