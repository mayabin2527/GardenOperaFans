// 3D 特效层的纯逻辑（规格 2026-10-31 §4.1）。
// 本文件只做四件事：探测环境能力、判定"该不该渲染"、给出画质档位、推导唱片上写什么字。
// 全部是纯函数（webgl 探测会临时建一个 canvas，用完即弃），可以在纯 Node 直接测 ——
// 降级矩阵与文字规则恰恰是最容易写错、又最难在浏览器里一眼看出来的部分。
// 渲染本体在 bgfx.js / discfx.js，本文件不引用 three.js。

/** 唱片中心的默认大字：分类缺失时用它，避免盘面出现空白。 */
const DEFAULT_BIG = '戏';

/** 小字最大字数：超过会在 512px 贴图上溢出圆心，直接截断比缩字号稳妥。 */
const SMALL_MAX = 6;

/**
 * 汇总窗口上的客观能力，供两个渲染模块共用。
 * @param {Window & typeof globalThis} [win] 缺省或非浏览器环境下全部按"不可用"处理
 * @returns {{reducedMotion: boolean, saveData: boolean, cores: number, webgl: boolean, narrow: boolean}}
 */
export function readFxEnv(win) {
  const hit = q => {
    try {
      return !!(win && win.matchMedia && win.matchMedia(q).matches);
    } catch {
      return false;
    }
  };
  return {
    reducedMotion: hit('(prefers-reduced-motion: reduce)'),
    saveData: !!(win && win.navigator && win.navigator.connection && win.navigator.connection.saveData),
    // 拿不到核心数时按 4 处理：宁可正常渲染，也不要因探测失败把特效整体关掉
    cores: (win && win.navigator && win.navigator.hardwareConcurrency) || 4,
    webgl: probeWebgl(win),
    narrow: hit('(max-width: 780px)')
  };
}

/**
 * 探测 WebGL 是否可用：webgl2 优先，回落到 webgl。
 * 临时 canvas 用完即弃，不进入 DOM，也不持有 context（浏览器会在垃圾回收时释放）。
 * @param {Window & typeof globalThis} [win]
 * @returns {boolean}
 */
function probeWebgl(win) {
  try {
    if (!win || !win.document || !win.document.createElement) return false;
    const cv = win.document.createElement('canvas');
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    return !!gl;
  } catch {
    // 某些环境（如禁用硬件加速）getContext 会直接抛异常，按不可用处理
    return false;
  }
}

/**
 * 环境门槛：任一项不满足即整体放弃渲染 3D。
 * 与 cardsfx 的 shouldTilt 同构 —— 装饰性特效只能加不能减，门槛要偏向"宁可不放"。
 * @param {{reducedMotion?: boolean, saveData?: boolean, cores?: number, webgl?: boolean}} env
 * @returns {boolean}
 */
export function shouldRunFx(env) {
  if (!env) return false;
  if (env.reducedMotion) return false;                 // 用户要求减少动态
  if (env.saveData) return false;                      // 省流量模式
  if (!env.webgl) return false;                        // WebGL 不可用
  if (Number(env.cores) <= 2) return false;            // 低核心数设备，撑不住持续渲染
  return true;
}

/**
 * 画质档位：窄视口（≤780px，含手机）降配，减少点数、压低帧率与像素比。
 * @param {{narrow?: boolean}} [env]
 * @returns {{points: number, fps: number, dprCap: number}}
 */
export function qualityFor(env) {
  if (env && env.narrow) return { points: 350, fps: 30, dprCap: 1.5 };
  return { points: 900, fps: 60, dprCap: 2 };
}

/**
 * 唱片戏牌文字：分类首字当大字，曲名首段当小字。
 * 曲名形如「贵妃醉酒-严凤英-0008」，取第一段「贵妃醉酒」；无分隔符时取前 6 字。
 * @param {unknown} title 曲名
 * @param {unknown} category 分类
 * @returns {{big: string, small: string}}
 */
export function discLabel(title, category) {
  const cat = typeof category === 'string' ? category.trim() : '';
  const big = cat ? [...cat][0] : DEFAULT_BIG;        // 用展开运算符而非 [0]：避免把代理对切成半个字
  const raw = typeof title === 'string' ? title.trim() : '';
  const first = raw.split(/[-－]/)[0].trim();
  const chars = [...(first || raw)];
  return { big, small: chars.slice(0, SMALL_MAX).join('') };
}
