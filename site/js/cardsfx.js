// 卡片科幻特效层（增补规格 2026-09-22）。
// 本文件只做三件事：判定"该不该倾斜"（纯函数，可在纯 Node 直接测）、探测三项环境能力，以及挂载 / 回收 tilt 实例（DOM 相关，依赖注入以便测试）。
// 回滚方式：删除 css/cardsfx.css、本文件，并移除 index.html 的两行标签 + main.js 的两行接线。

/**
 * 环境门槛：只有"可悬停 + 细指针 + 未开启减少动态"三者同时成立才允许倾斜。
 * @param {{hoverHover?: boolean, pointerFine?: boolean, reducedMotion?: boolean}} env
 * @returns {boolean}
 */
export function shouldTilt(env) {
  return !!(env && env.hoverHover && env.pointerFine && !env.reducedMotion);
}

/** vanilla-tilt 初始化选项。键名必须是库 defaultSettings 里的原名，写错会被静默丢弃。 */
export const TILT_OPTIONS = {
  max: 6, scale: 1.02, speed: 400, perspective: 800,
  glare: true, 'max-glare': 0.25,
  gyroscope: false // 必需：库默认为 true，会注册 deviceorientation 让设备朝向驱动倾斜
};

/**
 * 读取三项能力：可悬停、细指针、是否要求减少动态。
 * @param {Window & typeof globalThis} win
 */
export function readEnv(win) {
  const hit = q => !!(win.matchMedia && win.matchMedia(q).matches);
  return {
    hoverHover: hit('(hover: hover)'),
    pointerFine: hit('(pointer: fine)'),
    reducedMotion: hit('(prefers-reduced-motion: reduce)')
  };
}

/**
 * 为当前视图里的剧种卡初始化倾斜特效。按序做四条检查，任一不满足即静默返回 false。
 * @param {{querySelectorAll?: (sel: string) => ArrayLike<Element>} | null} root 视图根（main.js 传入 #app）
 * @param {{win?: object, env?: object}} [deps] 测试注入点；生产运行缺省回落真实 window
 * @returns {boolean} 是否已把卡片交给库初始化（未走任何静默分支、未抛异常）
 */
export function initCardFx(root, deps = {}) {
  try {
    const win = deps.win ?? (typeof window !== 'undefined' ? window : null);
    if (!win) return false;                       // 1. 非浏览器环境（含纯 Node 直跑）
    if (!win.VanillaTilt) return false;           // 2. vendor 未部署 / 加载失败
    const env = deps.env ?? readEnv(win);
    if (!shouldTilt(env)) return false;           // 3. 手机或 prefers-reduced-motion: reduce
    const cards = root && root.querySelectorAll ? root.querySelectorAll('.cat-card') : [];
    if (!cards.length) return false;              // 4. 当前视图无剧种卡（收藏页 / 搜索页等）
    win.VanillaTilt.init(cards, TILT_OPTIONS);
    return true;
  } catch (err) {
    // 装饰性特效失败绝不能影响 main.js 既有行为（规格 §5.5：整段包在 try/catch 中）
    console.warn('[cardsfx] 卡片特效初始化失败，已跳过：', err);
    return false;
  }
}

/** 取出视图里已带 tilt 实例的剧种卡元素（元素上没有实例时返回空数组）。 */
function tiltedCards(root) {
  const cards = root && root.querySelectorAll ? root.querySelectorAll('.cat-card') : [];
  const out = [];
  for (let i = 0; i < cards.length; i++) {
    if (cards[i] && cards[i].vanillaTilt) out.push(cards[i]);
  }
  return out;
}

/**
 * 销毁当前视图里的 tilt 实例，必须在视图 DOM 被重建之前调用。
 * 原因：glare: true 时库会为每个实例注册一个 window resize 监听（回调强引用实例），
 * 而全库唯一的移除路径是 destroy()（已核验源码）。产出 .cat-card 的视图只有首页，
 * 而首页只由 route() 渲染；若日后把 tilt 扩到 .card 或分类页（分类页的翻页与排序会
 * 绕过 route() 直接重建 app.innerHTML），必须把回收一并挂到那些渲染入口，
 * 若不先销毁，旧实例会被 window 长期持有 —— 监听器与整棵旧 DOM 树无界累积。
 * destroy() 同时清掉 willChange / transition / transform 残留。
 * @param {object | null} root 视图根（main.js 传入 #app）
 * @returns {number} 实际销毁的实例数
 */
export function destroyCardFx(root) {
  let list;
  try {
    list = tiltedCards(root);
  } catch (err) {
    console.warn('[cardsfx] 卡片特效清理失败，已跳过：', err);
    return 0;
  }
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    try {
      list[i].vanillaTilt.destroy();
      n++;
    } catch (err) {
      // 单个实例销毁失败（例如库内部已 destroy 过、element 已置 null）不影响其余实例
      console.warn('[cardsfx] 旧卡片特效销毁失败，已跳过：', err);
    }
  }
  return n;
}
