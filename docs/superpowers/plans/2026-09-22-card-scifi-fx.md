# 卡片科幻特效层 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为学习园地接入自托管 vanilla-tilt 构成的卡片特效层：桌面剧种卡 3D 倾斜 + 随动高光 + 边框流光 + 紫色光晕，条目卡轻量发光描边，手机端仅静态 `:active` 变色反馈，`prefers-reduced-motion` 下全部停止。

**Architecture:** 全部 FX 隔离在新增的 `site/css/cardsfx.css` 与 `site/js/cardsfx.js` 两个文件内（整块删除即完全回滚），`style.css` 与 `site/js/views/*.js` **一行不改**。`cardsfx.js` 只导出四样东西（外加一个常量 `TILT_OPTIONS`）：`shouldTilt(env)`（纯函数门槛）、`readEnv(win)`（能力探测）、`initCardFx(root, deps)`（挂载）、`destroyCardFx(root)`（回收，必须在视图 DOM 被重建之前调用）。依赖均可注入，以便纯 Node 单测。挂载点是 `main.js` 的 `route()` 末尾——因为 `route()` 每次都执行 `app.innerHTML = ...` 重建视图，卡片 DOM 每次切路由都被销毁重建，tilt 实例必须跟着重建。库文件 `site/vendor/vanilla-tilt.min.js`（8 887 B，已落盘并校验）以 classic `defer` 脚本加载，早于 module 入口执行。

**Tech Stack:** 原生 HTML/CSS/JS（ES Modules，无构建）、vanilla-tilt@1.8.1（自托管 MIT）、`node:test`（`node --test "site-tests/*.test.js"`）、Node v24（实测 `node --check` 可直接校验 ESM）。

**规格:** [docs/superpowers/specs/2026-09-22-card-scifi-fx-design.md](../specs/2026-09-22-card-scifi-fx-design.md)（用户已确认）

**环境注意：**
- Windows + PowerShell，**禁用 `&&`，用 `;` 分隔**。
- **本项目无 git 仓库** → 所有 commit 步骤直接跳过，本计划文档 + 规格文档即事实来源。
- 前端测试基线 **26 PASS**（本次开工前实测）；扫描器基线 28 PASS。
- 浏览器验证用 `npx --yes http-server site -p 8080` 后台启动（详见 Task F）。
- `site/vendor/vanilla-tilt.min.js` 与 `vanilla-tilt.LICENSE.txt` **已就位**（Task F 会核对字节数，不要重新下载）。

## 执行记录（2026-09-23 子代理驱动完成）

- **Task A**（`shouldTilt` + `readEnv` + `TILT_OPTIONS`）：门槛纯函数 = `hoverHover && pointerFine && !reducedMotion`；`TILT_OPTIONS` 键名锁死为库 `defaultSettings` 原名（`max` / `max-glare`）。
- **Task B**（`initCardFx`）：四条检查（库存在 / 根节点有效 / 门槛通过 / 有可挂载卡片）+ 末尾整段 `try/catch`。**静默语义必须观测 `console.warn` 是否被调用**：末尾兜底会吞掉上一层守卫本该拦下的异常，只断言返回值对 5 条「删掉守卫」的变异体没有鉴别力（已补 `warns.length === 0` 才杀灭）。
- **Task B2**（回收路径，质量审查新增）：`destroyCardFx(root)` + 私有 `tiltedCards(root)`；四条回收语义单测；`try` 范围由「仅初始化」扩到「整段」，并补「检查阶段抛异常被整段 try 吞掉」守护用例（变异测试证明有鉴别力）。
- **Task C**（FX 样式 + 6 条约定断言）：`rules()` 按逗号拆**整个前导块**（旧版只取选择器前导块最后一行，会漏放跨多行书写的选择器列表中靠前的那些）；动画声明同时认简写 `animation:` 与长写 `animation-name:`，并拦下 `transition` 这条静默旁路。
- **Task D**（接线）：`index.html` 两行 + `main.js` 三行，共 5 处；`wiring.test.js` 守护加载顺序与回收点位置。
- **Task E**（部署说明）：`docs/deployment-guide.md` §3 目录树 + §4.1 拷贝说明。
- **Task F**（验收）：前端 53 + 扫描器 35 全绿；浏览器 **43/43 通过**（零依赖 CDP 驱动本机 Chrome，四阶段：桌面 1280×900 / 手机 375×812 / reduced-motion / vendor 缺失）。
- **实测偏差（与计划预期不同，一律以实测为准）**：
  1. `wiring.test.js` 实际 **6 条**而非计划的 4 条 → 本计划 F-9 第 3 步写的「前端 51」应为 **53**。
  2. 扫描器基线实为 **35**（计划写的 28 是写就时的数字，非本次改动）。
  3. **C-7 第 6 项不成立**：「把简写改成 `animation-name` 长写即应转红」——实测**保持绿**，因为 RM 块内同名选择器的关闭声明仍然生效。有鉴别力的等价变异是「追加一条未关闭的长写动画」（已按此执行：转红并点名 `.cfx-mut6::after`）。
  4. **F-6 退路断言的字符串匹配不成立**：`rm[0].cssText.includes('animation: none')` 为 false，CSSOM 把简写展开成 `animation: auto ease 0s 1 normal none running none`。已改读声明值 `animationName === 'none'`（实测 `none`），语义期望成立。
  5. **F-4 第 2 点与 F-5 第 2 点的「`style.transform` 为空」在桌面端不成立**：库构造时即调 `reset()`，初始化瞬间就写入内联 `transform: perspective(800px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)` 与 `willChange: transform`；`''` 只在能力门槛拦截（手机 / reduced-motion / vendor 缺失）时出现。桌面端该意图的正确写法是断言「`.card` 的 `transform` 为空」。
  6. **合成触摸不会上报 `:active`**：F-5 第 3 点的 `Input.dispatchTouchEvent` 断言不可行（实测按住期间边框仍为 `rgb(216, 220, 228)`）。改用 CDP `CSS.forcePseudoState(['active'])` 确定性验证（剧种卡与条目卡均得 `rgb(106, 90, 224)` 边框 + 光晕），并补一条反证：脱离 `(hover: none)` 后同一强制 `:active` 不再强调，证明强调确实来自移动块。
- **测试基线**：前端 26 → **53**（+27）、扫描器 33 → **35**（+2，本次未改扫描器任何文件）。无 git，commit 跳过。
- **最终整体审查（2026-09-23）**：CodeReview 子代理复核 → **无 Critical / 无 Important**，结论「可以发布」。复核证据：6 个交付文件 SHA-256 与部署指南 §11.1 清单逐项一致、`site/vendor/` 无 `.bak` 残留、验收脚本 43/43、退出码 0。两条 Minor 的处理：① 触屏粘滞 hover 会残留紫色描边 —— 记为**有意接受项**并写入规格 §11（既有 `style.css` 本身同有该行为，彻底修法须改 `style.css`，与本层隔离前提冲突；且点按即播放，描边与用户动作一致）；② 验收脚本由「跑完即删」转为可复用资产 `tools/fx-cdp-acceptance.mjs`（前置：先起 8080 静态服务器；`finally` 无条件复原 vendor；可用 `FX_CHROME` 覆盖浏览器路径）。

---

## 文件结构

| 文件 | 状态 | 职责 |
|---|---|---|
| `site/vendor/vanilla-tilt.min.js` | 已就位 | 唯一的库（8 887 B，`sha384-0k1dj5tm+…croX8UL`） |
| `site/vendor/vanilla-tilt.LICENSE.txt` | 已就位 | MIT 许可声明，**必须与库文件一同部署** |
| `site/css/cardsfx.css` | **新建** | 全部 FX 样式；整块删除即回滚 |
| `site/js/cardsfx.js` | **新建** | `shouldTilt` / `readEnv` / `initCardFx` / `destroyCardFx` / `TILT_OPTIONS` |
| `site-tests/cardsfx.test.js` | **新建** | 纯 Node 可跑（无 jsdom），15 条 JS 单测 |
| `site-tests/cardsfx-css.test.js` | **新建** | `cardsfx.css` 的 6 条静态约定断言（纯文本扫描，不需浏览器） |
| `site-tests/wiring.test.js` | **新建** | `index.html` 资源顺序 + `main.js` 导入的 4 条接线断言 |
| `site/index.html` | 修改 | 第 7 行后加 1 行 `<link>`；第 85 行前加 1 行 `<script>` |
| `site/js/main.js` | 修改 | 第 9 行后加 1 行 import；第 99 行后加 1 行调用 |
| `docs/deployment-guide.md` | 修改 | §3 目录树加 `vendor\`；§4.1 加部署说明 |
| `site/css/style.css` | **不变** | 既有设计令牌与布局 |
| `site/js/views/*.js` | **不变** | 卡片渲染函数 |

**任务依赖：** A → B → B2 → C 可顺序做（B/B2 在 A 建的 `cardsfx.js` 上追加，C 新建自己独立的文件与测试）；D 依赖 A+B+B2+C 全部完成（D 只改 HTML/JS 接线，改了就要能跑）；E 独立可做；F 依赖 D、E。

---

## Task A: `shouldTilt` 环境门槛纯函数（TDD）

**Files:**
- Create: `site/js/cardsfx.js`
- Create: `site-tests/cardsfx.test.js`

- [ ] **Step 1: 写失败测试 `site-tests/cardsfx.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { shouldTilt } from '../site/js/cardsfx.js';

test('shouldTilt: 仅"可悬停 + 细指针 + 未开启减少动态"三者同时成立才为 true', () => {
  const base = { hoverHover: true, pointerFine: true, reducedMotion: false };
  assert.strictEqual(shouldTilt(base), true);
  assert.strictEqual(shouldTilt({ ...base, hoverHover: false }), false);
  assert.strictEqual(shouldTilt({ ...base, pointerFine: false }), false);
  assert.strictEqual(shouldTilt({ ...base, reducedMotion: true }), false);
});

test('shouldTilt: 空对象 / undefined / null 返回 false 且不抛异常', () => {
  assert.strictEqual(shouldTilt({}), false);
  assert.strictEqual(shouldTilt(undefined), false);
  assert.strictEqual(shouldTilt(null), false);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test site-tests/cardsfx.test.js`
Expected: FAIL —— `Cannot find module '...\site\js\cardsfx.js'`（文件尚不存在）。注意计数口径：ES module 解析失败发生在测试文件求值之前，Node 来不及注册那 2 个 `test()`，因此输出是 `tests 1 / fail 1`（整个文件计为 1 个失败项），**不是** 2 个 fail。

- [ ] **Step 3: 创建 `site/js/cardsfx.js`（最小实现）**

```js
// 卡片科幻特效层（增补规格 2026-09-22）。
// 本文件只做两件事：判定"该不该倾斜"（纯函数，可在纯 Node 直接测），以及挂载 tilt（DOM 相关，依赖注入以便测试）。
// 回滚方式：删除 css/cardsfx.css、本文件，并移除 index.html 的两行标签 + main.js 的两行接线。

/**
 * 环境门槛：只有"可悬停 + 细指针 + 未开启减少动态"三者同时成立才允许倾斜。
 * @param {{hoverHover?: boolean, pointerFine?: boolean, reducedMotion?: boolean}} env
 * @returns {boolean}
 */
export function shouldTilt(env) {
  return !!(env && env.hoverHover && env.pointerFine && !env.reducedMotion);
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test site-tests/cardsfx.test.js`
Expected: PASS —— `pass 2 / fail 0`。

- [ ] **Step 5: 全量回归**

Run: `node --test "site-tests/*.test.js"`
Expected: `pass 28 / fail 0`（基线 26 + 新增 2）。

- [ ] **Step 6: Commit（本项目无 git，跳过）**

---

## Task B: `readEnv` 能力探测 + `initCardFx` 挂载与三重兜底（TDD）

要点：`initCardFx` 的 `window` 与 `env` 都从 `deps` 注入，缺省才回落到真实 `window`。这样纯 Node 下可以用假对象把「vendor 缺失」「手机」「无剧种卡」「库抛异常」「正常初始化」五条分支全部断言出来，无需 jsdom。

**Files:**
- Modify: `site/js/cardsfx.js`（在 `shouldTilt` 之后追加）
- Modify: `site-tests/cardsfx.test.js`（追加测试与假对象辅助函数）

- [ ] **Step 1: 追加失败测试**

把 `site-tests/cardsfx.test.js` 第 3 行的 import 改为：

```js
import { shouldTilt, readEnv, initCardFx, TILT_OPTIONS } from '../site/js/cardsfx.js';
```

在文件末尾追加：

```js
// ---- 假对象：本项目测试跑纯 Node（无 jsdom），故 window 与 root 都手工构造 ----

function fakeWin({ matches = [], withLib = true } = {}) {
  const win = { initCalls: [], queries: [] };
  win.matchMedia = q => { win.queries.push(q); return { matches: matches.includes(q) }; };
  if (withLib) win.VanillaTilt = { init: (targets, opts) => { win.initCalls.push({ targets, opts }); } };
  return win;
}

function fakeRoot(count) {
  const cards = Array.from({ length: count }, (_, i) => ({ id: `card-${i}` }));
  return { cards, querySelectorAll: sel => (sel === '.cat-card' ? cards : []) };
}

const envDesktop = { hoverHover: true, pointerFine: true, reducedMotion: false };
const envPhone = { hoverHover: false, pointerFine: false, reducedMotion: false };

test('readEnv: 三个媒体查询分别映射到 hoverHover / pointerFine / reducedMotion', () => {
  const win = fakeWin({ matches: ['(hover: hover)', '(prefers-reduced-motion: reduce)'] });
  assert.deepStrictEqual(readEnv(win), { hoverHover: true, pointerFine: false, reducedMotion: true });
  assert.deepStrictEqual(win.queries.includes('(pointer: fine)'), true);
});

test('initCardFx: vendor 缺失（未部署 / 404）时静默返回 false，不抛异常也不打 warn', () => {
  const win = fakeWin({ withLib: false });
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warns.push(args); };
  try {
    assert.strictEqual(initCardFx(fakeRoot(3), { win, env: envDesktop }), false);
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(win.initCalls.length, 0);
  // 关键：必须走「检查 #2 静默返回」而不是「末尾 try/catch 兜底」——
  // 否则 undefined.init() 抛的 TypeError 同样被吞掉并返回 false，这条测试就失去了鉴别力。
  assert.strictEqual(warns.length, 0, 'vendor 缺失属预期情况（未部署/404），不应打 warn');
});

test('initCardFx: 手机环境（hover: none / pointer: coarse）不初始化 tilt', () => {
  const win = fakeWin();
  assert.strictEqual(initCardFx(fakeRoot(3), { win, env: envPhone }), false);
  assert.strictEqual(win.initCalls.length, 0);
});

test('initCardFx: 当前视图没有剧种卡时不初始化 tilt', () => {
  const win = fakeWin();
  assert.strictEqual(initCardFx(fakeRoot(0), { win, env: envDesktop }), false);
  assert.strictEqual(win.initCalls.length, 0);
});

test('initCardFx: 桌面 + 有剧种卡时初始化一次，选项含 max-glare 且 gyroscope 为 false', () => {
  const win = fakeWin();
  const root = fakeRoot(4);
  assert.strictEqual(initCardFx(root, { win, env: envDesktop }), true);
  assert.strictEqual(win.initCalls.length, 1);
  assert.strictEqual(win.initCalls[0].targets, root.cards);
  assert.strictEqual(win.initCalls[0].opts, TILT_OPTIONS);
  // 库的 extendSettings 只遍历默认键表，写错键名（maxTilt / maxGlare）会被静默丢弃，故这里锁死键名与取值
  assert.strictEqual(TILT_OPTIONS.max, 6);
  assert.strictEqual(TILT_OPTIONS['max-glare'], 0.25);
  assert.strictEqual(TILT_OPTIONS.glare, true);
  assert.strictEqual(TILT_OPTIONS.gyroscope, false);
  assert.ok(!('maxTilt' in TILT_OPTIONS) && !('maxGlare' in TILT_OPTIONS));
});

test('initCardFx: 库内部抛异常时被吞掉（返回 false），不得冒泡影响 main.js 既有行为', () => {
  const win = fakeWin({ withLib: false });
  win.VanillaTilt = { init: () => { throw new Error('boom'); } };
  const origWarn = console.warn;
  console.warn = () => {}; // 静音预期内的 warn，避免污染测试输出
  try {
    assert.strictEqual(initCardFx(fakeRoot(1), { win, env: envDesktop }), false);
  } finally {
    console.warn = origWarn;
  }
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test site-tests/cardsfx.test.js`
Expected: FAIL —— `readEnv` / `initCardFx` / `TILT_OPTIONS` 未导出（`SyntaxError: The requested module ... does not provide an export named 'readEnv'`）。

- [ ] **Step 3: 在 `site/js/cardsfx.js` 末尾追加实现**

```js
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
 * @returns {boolean} 是否真的初始化了 tilt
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
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test site-tests/cardsfx.test.js`
Expected: PASS —— `pass 8 / fail 0`（Task A 的 2 条 + 本任务 6 条）。

- [ ] **Step 5: 全量回归**

Run: `node --test "site-tests/*.test.js"`
Expected: `pass 34 / fail 0`（基线 26 + A 2 + B 6）。

- [ ] **Step 6: Commit（本项目无 git，跳过）**

---

## Task B2: 实例回收 `destroyCardFx` + 审查发现的覆盖缺口补强（TDD）

> **本任务由 2026-09-22 代码质量审查发现后新增，并已同步修订规格 §5.5。**
>
> 审查核实（库源码已逐条核对）：`glare: true` 时库的 `addEventListeners()` 会注册 `window.addEventListener("resize", …)`，其回调 `onWindowResizeBind` 强引用实例；全库唯一移除路径是 `destroy()` → `removeEventListeners()`。而 `route()` 每次都重建 `app.innerHTML` → **若只挂载不回收，每次回到首页就泄漏 9 个永久 window 监听 + 整棵旧 DOM 树**。库的 `"vanillaTilt" in element` 幂等守卫挡不住这一点（重建出的是新元素，旧实例仍挂在 `window` 上）。
>
> 本任务一并补上审查指出的两处测试覆盖缺口：检查 #1（非浏览器环境）与 `deps.env` 的 `readEnv` 兜底分支。

**Files:**
- Modify: `site/js/cardsfx.js`（先修正 `initCardFx` 的 try 范围，再在文件末尾追加回收实现）
- Modify: `site-tests/cardsfx.test.js`（追加 6 条测试）

- [ ] **Step 1: 追加失败测试**

把 `site-tests/cardsfx.test.js` 第 3 行的 import 再改为（新增 `destroyCardFx`）：

```js
import { shouldTilt, readEnv, initCardFx, destroyCardFx, TILT_OPTIONS } from '../site/js/cardsfx.js';
```

在文件末尾追加：

```js
// ---- 实例回收：route() 重建视图前必须销毁旧实例，否则 glare 的 window resize 监听会无界累积 ----

test('destroyCardFx: 销毁视图内所有带实例的剧种卡并返回销毁数量', () => {
  const destroyed = [];
  const mk = id => ({ id, vanillaTilt: { destroy: () => destroyed.push(id) } });
  const cards = [mk('a'), mk('b'), { id: 'plain' }]; // 第三张无实例（例如手机端从未初始化）
  const root = { querySelectorAll: sel => (sel === '.cat-card' ? cards : []) };
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warns.push(args); };
  let n;
  try {
    n = destroyCardFx(root);
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(destroyed, ['a', 'b']);
  // 关键：无实例的卡必须被「过滤掉」，而不是「交给单个实例的 try/catch 兜底」——
  // 后者同样返回 2，但会多打一条 warn，说明代码在向不属于自己的元素伸手。
  assert.strictEqual(warns.length, 0, '无实例的卡属预期情况，不应打 warn');
});

test('destroyCardFx: 视图内无带实例的卡时返回 0，不当成错误', () => {
  const root = { querySelectorAll: () => [{ id: 'plain' }] };
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warns.push(args); };
  let n;
  try {
    n = destroyCardFx(root);
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(n, 0);
  assert.strictEqual(warns.length, 0, '整屏都没有实例属预期情况（手机端 / 未初始化），不是错误');
});

test('destroyCardFx: root 为 null 或不带 querySelectorAll 时返回 0 且不抛异常', () => {
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warns.push(args); };
  let a, b;
  try {
    a = destroyCardFx(null);
    b = destroyCardFx({});
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(a, 0);
  assert.strictEqual(b, 0);
  // 关键：root 缺失必须被「提前守卫」，而不是「交给外层 try/catch 兜底」——
  // 后者同样返回 0，但会多打一条 warn（root 缺失属调用方的常态传参，不是异常）。
  assert.strictEqual(warns.length, 0, 'root 缺失属预期情况，不应打 warn');
});

test('destroyCardFx: 单个实例 destroy 抛异常时不影响其余实例，也不向外抛', () => {
  const destroyed = [];
  const bad = { id: 'bad', vanillaTilt: { destroy: () => { throw new Error('boom'); } } };
  const good = { id: 'good', vanillaTilt: { destroy: () => destroyed.push('good') } };
  const origWarn = console.warn;
  console.warn = () => {};
  let n;
  try {
    n = destroyCardFx({ querySelectorAll: () => [bad, good] });
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(destroyed, ['good']);
});

test('initCardFx: 无 deps 且非浏览器环境时静默返回 false（保护纯 Node 直跑）', () => {
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warns.push(args); };
  let ok;
  try {
    ok = initCardFx(fakeRoot(3)); // Node 下无全局 window，由检查 #1 拦住
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(ok, false);
  // 关键：必须走「检查 #1 静默返回」而不是「末尾 try/catch 兜底」——
  // 否则 null.VanillaTilt 抛的 TypeError 同样被吞掉并返回 false，这条测试就失去了鉴别力。
  assert.strictEqual(warns.length, 0, '非浏览器环境属预期情况，不应打 warn');
});

test('initCardFx: 未注入 env 时由 readEnv(win) 兜底推断', () => {
  const win = fakeWin({ matches: ['(hover: hover)', '(pointer: fine)'] });
  assert.strictEqual(initCardFx(fakeRoot(2), { win }), true);
  assert.strictEqual(win.initCalls.length, 1);
});

test('initCardFx: 检查阶段抛异常也被整段 try 吞掉，不外抛（守护 try 范围）', () => {
  const win = fakeWin();
  const root = { querySelectorAll: () => { throw new Error('boom'); } };
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...args) => { warns.push(args); };
  let ok;
  try {
    ok = initCardFx(root, { win, env: envDesktop });
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(ok, false);       // 异常被吞，不外抛给 route()
  assert.strictEqual(warns.length, 1); // 但要留下一条 warn，不能无声无息
});
```

> **为什么需要最后这条（2026-09-22 代码审查 Important #1 追加）**：3a 把 try 范围扩到整段，是本任务**唯一的行为变更**，但原先 7 条 `initCardFx` 用例在旧的「窄 try」实现下**全部照样通过**（异常来自 `init` 调用，本就在旧 try 内；其余用例都从四条检查静默 return）—— 即该变更当时**没有任何回归守护**。这条用例已用变异测试验证有鉴别力：把 try 缩回「只包 `init` 调用」后，它报 `Error: boom` 从 `initCardFx` 逃逸而转红。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test site-tests/cardsfx.test.js`
Expected: FAIL —— `SyntaxError: The requested module ... does not provide an export named 'destroyCardFx'`（同样注意：链接期失败会让整份文件计为 `tests 1 / fail 1`）。

- [ ] **Step 3: 修改 `site/js/cardsfx.js`（3a 修正 `initCardFx` 的 try 范围，3b 追加回收实现）**

**3a —— 修正 `initCardFx`。** 当前实现里 `try` 只包住了 `win.VanillaTilt.init(cards, TILT_OPTIONS)`，与规格 §5.5「整段包在 try/catch 中」不一致（代码审查 Minor #2）。做两处改动：

1. 把该函数上方 JSDoc 里的「按序做三重检查」改为「按序做四条检查」（只改这一处文字，其余注释不动）。
2. 把 `export function initCardFx(root, deps = {}) {` 到它对应的闭合 `}` 之间的**函数体**整体替换为下面这一版：

```js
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
```

**不要重写该函数上方的 JSDoc 的 `@param` / `@returns` 行**——那两行里含有相邻的双花括号，派发题面模板会把它们当占位符吃掉，重写会让注释再次损坏。

**3b —— 末尾追加回收实现。** 在 `site/js/cardsfx.js` 文件末尾追加：

```js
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
 * 而全库唯一的移除路径是 destroy()（已核验源码）。route() 每次都重建 app.innerHTML，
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
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test site-tests/cardsfx.test.js`
Expected: PASS —— `pass 15 / fail 0`（A 2 + B 6 + 本任务 7）。

- [ ] **Step 5: 全量回归**

Run: `node --test "site-tests/*.test.js"`
Expected: `pass 41 / fail 0`（基线 26 + A 2 + B 6 + B2 7）。

- [ ] **Step 6: Commit（本项目无 git，跳过）**

---

## Task C: `cardsfx.css` 样式与可测约定（TDD）

**极大注意：CSS 的注释里绝对不能出现字面的 `!important`**（会被本任务的约定测试误判为使用了强制优先级）。注释统一写成「强制优先级」四个字。

**Files:**
- Create: `site/css/cardsfx.css`
- Create: `site-tests/cardsfx-css.test.js`
- **不改** `site-tests/cardsfx.test.js`（保持 15 条纯 JS 单测）

**为什么独立成文件：** CSS 约定测试有自己的辅助函数与关注点，与 JS 单测混在一个文件里会让两者都难以按需跑，也让 JS 单测的阅读被辅助函数割裂。项目既有先例是 `site-tests/contrast.test.js` —— 一个文件守护一组 CSS 约定。（审查意见 Minor #4）

- [ ] **Step 1: 新建 `site-tests/cardsfx-css.test.js`（失败测试）**

```js
// cardsfx.css 的静态约定（纯文本断言，纯 Node 可跑，不需要浏览器）。
// 本文件只守护「设计约束」，不做视觉验收 —— 视觉部分在计划 Task F 用浏览器做。
// 为什么先剥注释：约定测试必须只作用于真实声明，否则注释里出现的字面示例
//（本文件头就写过「不得使用 !important」这类说明）会触发误报。

import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const fxPath = resolve(dirname(fileURLToPath(import.meta.url)), '../site/css/cardsfx.css');

const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const readFx = () => stripComments(readFileSync(fxPath, 'utf8'));

// 用正则取位置，不要用 indexOf：`prefers-reduced-motion:reduce`（无空格）是合法写法
const RM_MEDIA = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/;

// 极简规则切分：`[^{}]+{...}` 逐条扫描。@media 外壳因自身含 '{' 不会被误判成选择器。
// 选择器按逗号拆开并归一空白：单行 `.a, .b` 与跨多行书写的列表都要支持
//（只取"最后一行"会漏放多行列表里的其它选择器）。以 '@' 开头的残留外壳直接跳过。
function rules(css) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const sel of m[1].split(',')) {
      const s = sel.trim().replace(/\s+/g, ' ');
      if (s && !s.startsWith('@')) out.push({ sel: s, body: m[2] });
    }
  }
  return out;
}

// 从 at 处的 '{' 起做括号配对，返回匹配的 '}' 下标；不闭合返回 -1
function blockEnd(css, at) {
  let depth = 0;
  for (let i = at; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// 声明了动画：简写 `animation:` 或长写 `animation-name:` 都算；`animation: none` 不算
const declaresAnimation = body => /animation(-name)?\s*:\s*(?!none\b)[^;}]+/.test(body);
// 关闭了动画：none / 0 / 0s / paused 四种等价写法都算
const closesAnimation = body => /animation(-name|-duration|-play-state)?\s*:\s*(none|0s?|paused)\b/.test(body);

// --accent 的十进制写法（alpha 任意）；用于「不引入新色」的守护
const ACCENT_DECIMAL = /^rgba?\(\s*106\s*,\s*90\s*,\s*224\s*(?:,\s*[\d.]+\s*)?\)$/i;
const ACCENT_HEX = /^#6a5ae0$/i;

test('cardsfx.css: 不含强制优先级声明（靠同特异性 + 更靠后的源码顺序覆盖）', () => {
  assert.ok(!/!important/.test(readFx()), 'FX 层不得使用强制优先级');
});

test('cardsfx.css: 不定义任何自定义属性（防止绕过 contrast.test.js 的对比度基线）', () => {
  const css = readFx();
  assert.ok(!/:root\s*\{/.test(css), 'FX 层不得定义 :root 变量');
  // 只钉 :root 不够：`body { --fx-accent: #f00 }` 同样能绕过对比度基线
  assert.ok(!/--[\w-]+\s*:/.test(css), 'FX 层不得定义任何自定义属性（不限于 :root）');
});

test('cardsfx.css: 颜色只用 --accent 及其十进制写法（不引入新色）', () => {
  const found = [...readFx().matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)].map(m => m[0]);
  const bad = found.filter(v => !ACCENT_DECIMAL.test(v) && !ACCENT_HEX.test(v));
  assert.deepStrictEqual(bad, [],
    `FX 层引入了新颜色：${bad.join(' ')}（只允许 var(--accent) 与 rgba(106, 90, 224, …)）`);
});

test('cardsfx.css: reduced-motion 关闭块存在，且其后没有任何规则', () => {
  const css = readFx();
  const m = RM_MEDIA.exec(css);
  assert.ok(m, '缺少 @media (prefers-reduced-motion: reduce) 关闭块');
  const end = blockEnd(css, m.index + m[0].length);
  assert.ok(end !== -1, 'reduced-motion 块的括号不闭合');
  // 剥注释后判空：末尾写版本注释不影响层叠，不算违规；尾随规则会让覆盖失效
  assert.strictEqual(css.slice(end + 1).trim(), '', 'reduced-motion 块必须是文件最后一个块，否则覆盖可能失效');
});

test('cardsfx.css: 每条动画都在 reduced-motion 块内有同选择器的关闭声明', () => {
  const css = readFx();
  const m = RM_MEDIA.exec(css);
  assert.ok(m, '缺少 @media (prefers-reduced-motion: reduce) 关闭块');
  const closed = new Set(rules(css.slice(m.index)).filter(r => closesAnimation(r.body)).map(r => r.sel));
  const declared = rules(css).filter(r => declaresAnimation(r.body));
  assert.ok(declared.length > 0, '本版应至少有 1 条动画（剧种卡边框流光），为 0 说明被误删或改写成了本文件认不出的形式');
  for (const r of declared) {
    assert.ok(closed.has(r.sel),
      `"${r.sel}" 有动画但在 reduced-motion 块内无同选择器的关闭声明（animation: none / 0s / paused）`);
  }
});

test('cardsfx.css: 不使用 transition 传递运动（reduced-motion 块只关 animation，新 transition 会绕过关闭块）', () => {
  assert.ok(!/\btransition\s*:/.test(readFx()),
    '本层不需要 transition；若确需，必须同步在 reduced-motion 块内关闭，届时放宽本断言');
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test site-tests/cardsfx-css.test.js`
Expected: FAIL —— `tests 6 / pass 0 / fail 6`，6 条全部报 `ENOENT: no such file or directory, open '...\site\css\cardsfx.css'`（CSS 文件尚未创建）。

- [ ] **Step 3: 创建 `site/css/cardsfx.css`**

```css
/* 卡片科幻特效层（增补规格 2026-09-22 §5）。
   整块删除本文件 + 移除 index.html 的 <link>，即完全回滚。
   约定：不得定义 :root 变量（防绕过 contrast.test.js 的对比度基线）；
        不得使用强制优先级；所有 animation 必须在文件末尾 reduced-motion 块内关闭。
   颜色只用既有令牌；rgba(106, 90, 224, …) 是 --accent #6a5ae0 的十进制写法，仅用于透明度表达。 */

/* ---- 5.1 剧种卡：完整特效（桌面） ---- */
.cat-card { position: relative; overflow: hidden; }
.cat-card:hover {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), 0 4px 16px rgba(106, 90, 224, .25);
}
.cat-card::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  border-radius: inherit;
  background-image: linear-gradient(90deg, transparent 0%, rgba(106, 90, 224, .28) 50%, transparent 100%);
  background-size: 40% 100%;
  background-repeat: no-repeat;
  opacity: 0;
}
@media (hover: hover) {
  /* 只在 hover 时播放一次，不做常驻循环：常驻动效持续吸引注意，对适老不利 */
  .cat-card:hover::after { animation: cfxSweep 1.1s linear 1; }
}
/* 两端必须让光带完全移出：background-position 百分比参照 (容器宽 − 背景图宽) = 0.6×容器宽，
   -100% → 偏移 -0.6×容器宽（带宽 0.4×容器宽，落于 [-0.6, -0.2]），200% → +1.2×容器宽。
   若按容器宽直接相乘（-40% → 140%）两端会各残留 40% 带宽，循环点可见"尾巴瞬移"。 */
@keyframes cfxSweep {
  from { opacity: 1; background-position: -100% 0; }
  to   { opacity: 1; background-position: 200% 0; }
}

/* ---- 5.2 条目卡：轻量发光描边（不倾斜、不位移、不缩放） ----
   卡内含 44px 收藏键，一旦位移触控目标会跑掉，老年用户容易点空点错。
   本规则与 style.css 的 .card:hover 同特异性（0,2,0），靠本文件更靠后的源码顺序替换其黑色阴影。 */
.card:hover {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), 0 4px 16px rgba(106, 90, 224, .22);
}

/* ---- 5.3 手机端：只变色，不下沉不位移 → 与列表滚动零冲突 ---- */
@media (hover: none) {
  .cat-card:active, .card:active {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent), 0 4px 16px rgba(106, 90, 224, .22);
  }
}

/* ---- 5.6 reduced-motion 关闭块（必须是文件最后一个块） ----
   只关运动（animation），不关 transition：既有 transition 仅产生颜色/阴影渐变，不产生位移。
   本块保留静态变色，故不写 display/visibility 之类会影响状态可见性的声明。 */
@media (prefers-reduced-motion: reduce) {
  .cat-card:hover::after { animation: none; opacity: 0; }
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test site-tests/cardsfx-css.test.js`
Expected: PASS —— `pass 6 / fail 0`。另跑 `node --test site-tests/cardsfx.test.js` 应仍为 `pass 15 / fail 0`（本任务未改该文件，是「拆分未伤及原有测试」的回归证据）。

- [ ] **Step 5: 全量回归**

Run: `node --test "site-tests/*.test.js"`
Expected: `pass 47 / fail 0`（基线 26 + A 2 + B 6 + B2 7 + C 6）。`contrast.test.js` 不受影响（本任务未碰 `style.css`）。

- [ ] **Step 6: 核对无残留风险写法**

Run: `rg "!important|:root\s*\{" site/css/cardsfx.css`
Expected: 无匹配（若命中，说明注释里写了字面 `!important`，改成「强制优先级」；或真的定义了 `:root`，删掉）。

- [ ] **Step 7: 变异测试——确认 6 条断言都有鉴别力**

约定测试最大的风险是「恒真的假测试」：断言写歪了，被测文件怎么改都是绿的。逐条做下列变异，每改一处重跑 `node --test site-tests/cardsfx-css.test.js`：

| # | 变异 | 期望 |
|---|---|---|
| 1 | 加一条 `color: red <强制优先级>` | 测试 1 转红 |
| 2 | 在 `body` 里加 `--fx-accent: #f00` | 测试 2 转红（只钉 `:root` 的写法会漏掉，这正是补强的理由） |
| 3 | 把某处 `rgba(106, 90, 224, .25)` 换成 `rgba(224, 90, 106, .25)` | 测试 3 转红 |
| 4 | 在文件末尾（关闭块之后）追加 `body { color: red; }` | 测试 4 转红 |
| 5 | 追加 `.x::after { animation: cfxSweep 1s; }` 且不在关闭块内关闭 | 测试 5 转红 |
| 6 | 把 `.cat-card:hover::after` 的 `animation` 简写改成长写 `animation-name: cfxSweep;`（关闭块不动） | 测试 5 转红（长写漏网是审查发现的 Important #1） |
| 7 | 加一条 `.card { transition: transform .2s; }` | 测试 6 转红 |
| 8 | 把关闭块的 `animation: none` 改成 `animation: paused` | **不得报错**（paused 是等价关闭写法） |
| 9 | 把 `@media (prefers-reduced-motion: reduce)` 写成无空格的 `@media (prefers-reduced-motion:reduce)` | **不得报错**（合法写法，故用正则而非 indexOf 取位置） |
| 10 | 在 `cardsfx.css` 注释里写「不得使用 !important」 | **不得报错**（`readFx()` 已剥注释） |
| 11 | 在文件末尾追加一行纯注释 | **不得报错**（尾随注释不影响层叠） |
| 12 | 把 `rules()` 改回「只取前导块最后一行」，同时插入两行选择器列表 `.cfx-mut-a::after,` / `.cfx-mut-b::after { animation: cfxSweep 1s; }` | 测试 5 转红且失败消息点名 **`.cfx-mut-a::after`**（多行列表的**第一个**选择器）——这就是 `rules()` 必须按逗号拆整个前导块的理由 |

第 8-11 条是**反误报**验证：一个只会乱报红的测试同样没有价值。

- [ ] **Step 8: Commit（本项目无 git，跳过）**

---

## Task D: 接入 `index.html` 与 `main.js`

**Files:**
- Modify: `site/index.html:7`（加 `<link>`）
- Modify: `site/index.html:85`（加 vendor `<script>`）
- Modify: `site/js/main.js:9`（import 同时引入 `initCardFx` 与 `destroyCardFx`）
- Modify: `site/js/main.js:89`（`route()` 顶部加 `destroyCardFx(app)` 回收）
- Modify: `site/js/main.js:99`（`route()` 末尾加 `initCardFx(app)` 挂载）

- [ ] **Step 1: `site/index.html` 的 `<head>` 追加样式表**

将第 7 行：

```html
  <link rel="stylesheet" href="css/style.css">
```

替换为（同特异性靠更靠后的源码顺序覆盖，不使用强制优先级）：

```html
  <link rel="stylesheet" href="css/style.css">
  <link rel="stylesheet" href="css/cardsfx.css">
```

- [ ] **Step 2: `site/index.html` 在第 85 行的 module 之前插入 vendor 脚本**

将第 85 行：

```html
  <script type="module" src="js/main.js"></script>
```

替换为：

```html
  <script src="vendor/vanilla-tilt.min.js" defer></script>
  <script type="module" src="js/main.js"></script>
```

**为什么这样能保证顺序**：classic `defer` 脚本与 module 脚本都在文档解析完成后、按**文档顺序**执行，因此 vendor 先执行，`main.js` 里可直接读到 `window.VanillaTilt`。尽管如此，`initCardFx` 仍做存在性检查，缺失即静默跳过。

- [ ] **Step 3: `site/js/main.js` 追加 import**

将第 9 行：

```js
import { esc } from './views/render.js';
```

替换为：

```js
import { esc } from './views/render.js';
import { initCardFx, destroyCardFx } from './cardsfx.js';
```

- [ ] **Step 4: `site/js/main.js` 的 `route()` 加两行接线（顶部回收 + 末尾挂载）**

**第一处 —— 顶部回收。** 将第 89 行：

```js
    const hash = location.hash.slice(1) || '/';
    if (hash.startsWith('/category/')) {
```

替换为：

```js
    const hash = location.hash.slice(1) || '/';
    destroyCardFx(app); // 卡片特效回收：必须在下一次 innerHTML 重建之前（元素还在文档中时销毁最干净）
    if (hash.startsWith('/category/')) {
```

**第二处 —— 末尾挂载。** 将第 98-100 行：

```js
    updateNav(hash);
    syncPlayingCard(); // 视图重渲染后同步播放中卡片高亮（切页后新列表初始状态正确）
  }
```

替换为：

```js
    updateNav(hash);
    syncPlayingCard(); // 视图重渲染后同步播放中卡片高亮（切页后新列表初始状态正确）
    initCardFx(app);   // 卡片特效挂载：route() 每次重建视图，tilt 实例须跟着重建（内部自带四条检查与整段 try/catch）
  }
```

**为什么销毁挂在 `route()` 顶部刚好够（以及什么情况下会不够）**：`site/js/views/category.js` 第 31 行（翻页器点击）与第 33 行（切换排序）会**绕过 `route()`** 直接调用 `renderCategory` 重建 `app.innerHTML`；而产出 `.cat-card` 的只有 `site/js/views/home.js` 第 26 行，首页只经 `route()` 渲染。所以当前把销毁挂在 `route()` 顶部是**恰好完备**的。**若日后把 tilt 扩到条目卡 `.card` 或分类页**，必须同时把 `destroyCardFx` 挂到那些绕过 `route()` 的渲染入口，否则会静默泄漏（该前置条件也已写入 `cardsfx.js` 的 `destroyCardFx` JSDoc）。

- [ ] **Step 5: 验证语法与回归**

Run: `node --check site/js/main.js; node --check site/js/cardsfx.js; node --test "site-tests/*.test.js"`
Expected: 两条 `node --check` 均 exit 0（无输出）；`pass 47 / fail 0`。

- [ ] **Step 6: 新建 `site-tests/wiring.test.js`（守护接线顺序这另一半覆盖机制）**

**为什么需要：** FX 层的覆盖靠「同特异性 + 更靠后的源码顺序」，而源码顺序体现在 `index.html` 的 `<link>` 排序上 —— 这另一半此前完全无守护，调换两行会让特效静默失效、而测试全绿，只能靠肉眼看页面才发现。同理，vendor 脚本必须排在 module 之前，否则 `window.VanillaTilt` 尚未定义，`initCardFx` 会静默跳过（表现为「特效没了」但无任何报错）。两处都是**静默失败**，正是最该被断言钉住的。（审查意见 Minor #5）

```js
// 接线的静态约定：index.html 的资源顺序 + main.js 的 import（纯文本断言，纯 Node 可跑）。
// 只守护「静默失败」类约束 —— 顺序错了页面不报错，测试就不应该全绿。

import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(resolve(root, p), 'utf8');

test('index.html: cardsfx.css 的 link 存在', () => {
  assert.match(read('site/index.html'), /<link[^>]+href="css\/cardsfx\.css"/,
    'index.html 缺少 cardsfx.css 的 <link>，整层 FX 样式不会加载');
});

test('index.html: cardsfx.css 的 link 排在 style.css 之后（覆盖机制的另一半）', () => {
  const html = read('site/index.html');
  const base = html.indexOf('css/style.css');
  const fx = html.indexOf('css/cardsfx.css');
  assert.ok(base !== -1 && fx !== -1, 'index.html 缺少 style.css 或 cardsfx.css 的 link');
  assert.ok(fx > base,
    'cardsfx.css 必须晚于 style.css —— FX 层与 style.css 的 .card:hover / .cat-card:hover 同特异性（0,2,0），只靠源码顺序覆盖；调换后特效静默失效');
});

test('index.html: vendor 脚本排在 main.js 的 module 之前', () => {
  const html = read('site/index.html');
  const vendor = html.indexOf('vendor/vanilla-tilt.min.js');
  const entry = html.indexOf('js/main.js');
  assert.ok(vendor !== -1, 'index.html 缺少 vendor/vanilla-tilt.min.js 脚本');
  assert.ok(entry !== -1, 'index.html 缺少 js/main.js 入口');
  assert.ok(vendor < entry,
    'classic defer 与 module 都按文档顺序执行，vendor 必须在前，否则 initCardFx 读不到 window.VanillaTilt 而静默跳过');
});

test('main.js: 从 ./cardsfx.js 同时引入 initCardFx 与 destroyCardFx', () => {
  const js = read('site/js/main.js');
  const m = js.match(/import\s*\{([^}]*)\}\s*from\s*'\.\/cardsfx\.js'/);
  assert.ok(m, 'main.js 未从 ./cardsfx.js 引入任何东西');
  assert.match(m[1], /\binitCardFx\b/, 'main.js 未引入 initCardFx，特效不会被挂载');
  assert.match(m[1], /\bdestroyCardFx\b/, 'main.js 未引入 destroyCardFx，切换视图时 tilt 实例会泄漏（每个实例持有一个 window resize 监听）');
});
```

Run: `node --test site-tests/wiring.test.js`
Expected: PASS —— `pass 4 / fail 0`（此时 Step 1-4 的接线已就位）。

**鉴别力验证（必做）：** 临时调换 `index.html` 的两行 `<link>` 顺序，重跑应 `tests 4 / pass 3 / fail 1` 且失败消息含「必须晚于 style.css」；再把 vendor 脚本换到 module 之后，应再转红一条。两项均恢复后回到 `pass 4 / fail 0`，并跑一次 `node --test "site-tests/*.test.js"` 确认 `pass 51 / fail 0`。

- [ ] **Step 7: 核对接线无遗漏**

Run: `rg -n "cardsfx|vanilla-tilt" site/index.html site/js/main.js`
Expected: 5 处命中 —— `index.html` 的 `cardsfx.css`、`index.html` 的 `vendor/vanilla-tilt.min.js`、`main.js` 的 `./cardsfx.js`（import 行同时含两个名字，`rg` 按行计数只算 1 处）、`main.js` 的 `destroyCardFx(app)`、`main.js` 的 `initCardFx(app)`。

- [ ] **Step 8: Commit（本项目无 git，跳过）**

---

## Task E: 部署指南补充 `vendor\` 目录

**Files:**
- Modify: `docs/deployment-guide.md:47-49`（§3 目录树）
- Modify: `docs/deployment-guide.md:73`（§4.1 后加说明）

- [ ] **Step 1: 修改 §3 目录树**

将第 47-49 行：

```
│   ├── css\
│   ├── js\
│   └── assets\
```

替换为：

```
│   ├── css\
│   ├── js\
│   ├── vendor\             ← 第三方库 vanilla-tilt + 其 MIT 许可（必须一并部署）
│   └── assets\
```

- [ ] **Step 2: 在 §4.1 的 `tools\` 提示之后补一条**

将第 73 行：

```
> `tools\` 目录（规模数据生成、端到端验证脚本）仅开发用，**不需要**部署到生产服务器。
```

替换为：

```
> `tools\` 目录（规模数据生成、端到端验证脚本）仅开发用，**不需要**部署到生产服务器。

> `site\vendor\` 目录（第三方库 `vanilla-tilt.min.js` 与其 MIT 许可 `vanilla-tilt.LICENSE.txt`）**必须一并拷贝**：缺失时页面内容与导航完全正常，仅剧种卡的 3D 倾斜失效（前端已有静默兜底），但 MIT 许可文件缺失属授权合规问题。IIS 侧无需任何额外配置——`.js` 与 `.txt` 均在 IIS 默认 MIME 映射内。
```

- [ ] **Step 3: 核对**

Run: `rg -n "vendor" docs/deployment-guide.md`
Expected: 3 处命中（目录树 1 处 + §4.1 说明 2 处 `vanilla-tilt.min.js` / `vanilla-tilt.LICENSE.txt`）。

- [ ] **Step 4: Commit（本项目无 git，跳过）**

---

## Task F: 全量回归 + 浏览器验收

**Files:** 无代码改动（纯验证）；结束时仅新增/更新文档与执行记录。

- [ ] **Step 1: 前置核对——vendor 文件完好**

Run: `Get-ChildItem site\vendor | Select-Object Name,Length`
Expected: `vanilla-tilt.min.js` = **8887**、`vanilla-tilt.LICENSE.txt` = **1092**。数值不符说明文件被改动，须按规格 §3 重新校验哈希后再继续。

- [ ] **Step 2: 全量单测回归**

Run: `node --test "site-tests/*.test.js"; npm --prefix scanner test`
Expected: 前端 `pass 51 / fail 0`；扫描器 `pass 28 / fail 0`（不受本次改动影响）。

- [ ] **Step 3: 启动本地服务器**

Run（后台）：`npx --yes http-server site -p 8080`
再执行：`(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/).StatusCode`
Expected: `200`。若端口占用换 `-p 8081`，后续 URL 同步替换。

- [ ] **Step 4: 浏览器验收——桌面 1280×900（规格 §10 第 5、6、11 项）**

用浏览器子代理打开 `http://127.0.0.1:8080/`，**先强制重载（Ctrl+F5）避免读到旧 DOM**，然后：

1. 找到第一张 `.cat-card`，`el.scrollIntoView()` 后派发真实鼠标移动（`page.mouse.move` 到卡片中心），断言：
   - `el.style.transform` 非空且含 `perspective`、`rotateX`、`rotateY`；
   - `el.querySelector('.js-tilt-glare')` 存在，且其 `getComputedStyle(...).borderRadius` 继承圆角（非 `0px`）；
   - 卡片矩形未溢出圆角裁剪（`getComputedStyle(el).overflow === 'hidden'`）。
2. 鼠标移到 `.card`（条目卡）中心，断言 `document.querySelector('.card').style.transform` 为空字符串（**确认条目卡未倾斜**）。
3. 鼠标移出卡片区域，断言第一步那张卡的 `style.transform` 复位（`perspective(...) rotateX(0deg) rotateY(0deg) ...` 或空）。
4. **实例回收验收（规格 §10 第 11 项）**。先在首页执行探针脚本，把旧元素与旧实例的引用存到 `window` 上（页面运行后注入即可，不需要抢在页面脚本之前）：

```js
const el = document.querySelector('.cat-card');
window.__probe = { el, instance: el.vanillaTilt, transform: el.style.transform };
window.__probe.instance !== null; // 前置断言：此刻旧元素上确实挂着实例
```

   然后切到「收藏」Tab 再切回「首页」，断言：

   - 重复第 1 步，确认 tilt 在重建后的新 DOM 上重新生效（这是本次架构的核心风险点）；
   - `window.__probe.el.isConnected === false`（旧元素已脱离文档）；
   - `window.__probe.el.vanillaTilt == null`（旧实例已被 `destroy()` 回收 —— 库的 `destroy()` 会置 `element.vanillaTilt = null` 并 `delete` 掉）；
   - `window.__probe.el.style.transform === ''`（`destroy()` 清掉了 transform 残留）。

   再做一轮「首页 → 收藏 → 首页」，用全新探针重复全部断言，确认**不累积**。
5. **`window` resize 监听不累积（同上第 11 项的等价表述）**：`destroy()` 是全库唯一的 `removeEventListeners()` 调用点（已核验源码），故「旧元素上实例为 null」⇔「该实例注册的 resize 监听已被移除」。**若回收缺失**，第 4 步的 `vanillaTilt` 会一直是非 null 对象、`style.transform` 会保留 `perspective(...)`，那两条断言立刻变红。若你的浏览器子代理支持「页面脚本执行前注入」（Puppeteer 的 `evaluateOnNewDocument` / Playwright 的 `addInitScript`），可加做直接计数：包裹 `window.addEventListener` / `removeEventListener` 统计 `resize`，往返 2 次后断言 `add 次数 − remove 次数 === 9`（当前首页剧种卡数），而**不是**累积到 27。
6. 控制台无红色报错。

- [ ] **Step 5: 浏览器验收——手机 375×812（规格 §10 第 7、8 项）**

新开 375 宽视口，强制重载：

1. `document.documentElement.scrollWidth <= 375`（无横向溢出）。
2. 断言 `.cat-card` 与 `.card` 均**无** `.js-tilt-glare` 子元素、且 `style.transform === ''`（tilt 未初始化）。
3. 对 `.cat-card` 用 `page.touchstart` + `touchend`（或 CDP 的 `Input.dispatchTouchEvent`）制造 `:active`，断言 `getComputedStyle(el).borderColor === 'rgb(106, 90, 224)'`。
4. 用手指拖动列表滚动，断言滚动过程正常、卡片无 transform 跟随（搜索页/分类页列表更长，用分类页测）。
5. 控制台无红色报错。

- [ ] **Step 6: reduced-motion 验收（规格 §10 第 9 项）**

优先：若浏览器子代理支持 CDP，用 `Emulation.setEmulatedMedia` 加 `{ name: 'prefers-reduced-motion', value: 'reduce' }` 后强制重载，断言 tilt 未初始化（无 `.js-tilt-glare`）且卡片 hover 无 `animation`（`getComputedStyle(card, '::after').animationName === 'none'`）。

若不支持媒体模拟，执行**退路断言**（必须做，用来证明样式表真被加载并解析，而不只存在于源码里）：

```js
const sheets = [...document.styleSheets];
const fx = sheets.find(s => (s.href || '').endsWith('cardsfx.css'));
const rules = [...fx.cssRules];
const rm = rules.filter(r => r.media && r.media.mediaText.includes('prefers-reduced-motion'));
const ok = rm.length === 1 && rm[0].cssText.includes('.cat-card:hover::after') && rm[0].cssText.includes('animation: none');
```

断言 `fx` 存在（否则说明 `<link>` 没生效）、`ok === true`。

- [ ] **Step 7: vendor 缺失降级验收（规格 §10 第 10 项）**

1. 执行 `Rename-Item site\vendor\vanilla-tilt.min.js vanilla-tilt.min.js.bak`
2. 强制重载 `http://127.0.0.1:8080/`，断言：首页正常渲染、`.cat-card` 数量 > 0、无 `.js-tilt-glare`、控制台**无未捕获错误**（vendor 的 404 请求本身会有一条网络错误记录，那是预期内的）。
3. 执行 `Rename-Item site\vendor\vanilla-tilt.min.js.bak vanilla-tilt.min.js` 复原，强制重载确认倾斜恢复。
4. 复核 `Get-ChildItem site\vendor | Select-Object Name,Length` 仍为 8887 / 1092。

- [ ] **Step 8: 停止服务器**（关闭 http-server 进程）

- [ ] **Step 9: 同步文档**

1. 本计划文件顶部追加「执行记录」小节（照 `2026-08-29-mobile-elderly.md` 的格式）：记录各 Task 实际偏差、验收实测数据、测试基线。
2. 主计划 `docs/superpowers/plans/2026-08-27-opera-fans-garden.md` 追加本次执行记录（按既有「计划=事实」惯例）。
3. 测试基线更新为：前端 **51**、扫描器 **28**。
4. 若浏览器验收发现规格与实现有偏差，同步修订 `docs/superpowers/specs/2026-09-22-card-scifi-fx-design.md` 对应小节。
5. Commit（本项目无 git，跳过）。

---

## 自审记录

**规格覆盖核对（规格小节 → 承接任务）：**

| 规格小节 | 承接任务 |
|---|---|
| §3 外部依赖（自托管 + 许可文件） | 已就位；F-1 核对字节数，E 补部署说明 |
| §4 文件结构 + 加载顺序 | A/B/B2/C 建新文件，D-1~D-4 接四行线，D-6 用 `wiring.test.js` 守护顺序，D-7 核对 |
| §5.1 剧种卡选项（`max` / `max-glare` / `gyroscope: false`） | B-3 的 `TILT_OPTIONS`，B-1 用断言锁死键名与取值 |
| §5.1 CSS（含 `overflow: hidden`、关键帧 `-100% → 200%`） | C-3 |
| §5.2 条目卡（不倾斜、不 `:focus-within`） | C-3；F-4 第 2 点断言无 transform |
| §5.3 手机端 `:active` | C-3；F-5 第 3 点 |
| §5.4 降级矩阵四行 | B-1 覆盖「触屏 / reduced-motion / vendor 缺失」三行；F-5 第 2 点、F-6、F-7 各验一行 |
| §5.5 挂载点 + 四条检查 + 整段 try/catch | B-3 实现；B-1 四条分支测试；B2-3a 把 try 范围扩到整段；B2-1 追加「检查阶段抛异常被整段 try 吞掉」守护用例（已用变异测试证明有鉴别力）；D-4 接线；F-4 第 1、4 点 |
| §5.5 回收点（`route()` 顶部 destroy）+ `destroyCardFx` 语义 | B2-3b 实现；B2-1 四条回收测试；D-4 顶部接线；F-4 第 4、5 点探针验收 |
| §5.6 reduced-motion 关闭块 | C-3；C-1 第 4、5 条测试守护（含长写动画与 `transition` 两条静默旁路）；F-6 |
| §6 无障碍（不关 transition / 伪元素 `pointer-events: none` / 不定义 `:root`） | C-3 的 `pointer-events: none`；C-1 第 2、6 条测试；D-6 用 `wiring.test.js` 守护 `<link>` 顺序 |
| §7 已知缺口（卡片不可聚焦） | 本次不做，无任务（符合规格） |
| §8 对既有规格的修订（部署清单） | E-1、E-2 |
| §10 第 1、2、3、4 项（自动化） | A-1 + C-1 的 6 条约定测试（含 C-7 的 12 项变异验证） |
| §10 第 5、6、11 项（浏览器：桌面倾斜 + 重建后仍生效 + 实例回收） | F-4 |
| §10 第 7、8 项（浏览器：手机端） | F-5 |
| §10 第 9 项（reduced-motion） | F-6 |
| §10 第 10 项（vendor 缺失降级） | F-7 |

**发现的缺口与处理：** 代码质量审查（2026-09-22）发现 §5.5 只设计了挂载、**没有回收路径** —— 「`glare: true` + 每次 `route()` 重建 DOM + 从不 `destroy()`」会无界泄漏 `window` resize 监听与整棵旧 DOM 树（Important #1，已用库源码逐条核验为真）。处理：修订规格 §4 / §5.5 / §10 / §11，并插入 Task B2 承接实现与验收。规格第 7 节（键盘可聚焦）明确本次不做，故不设任务。

**Task C 断言鉴别力已实测：** 计划阶段曾离线预验证过一版 `rules()` / `animValue()` 的解析逻辑，但实作时该版被两道审查推翻并重写（Important #1：只看 `animation:` 简写会漏掉 `animation-name` 长写与 `transition` 两条静默旁路；另有旧版 `rules()` 只取选择器前导块最后一行，会漏放跨多行书写的选择器列表中靠前的那些）。最终版在 `cardsfx-css.test.js` 上跑了 12 项变异（见 C-7）：7 项正向变异逐一转红，5 项「合法等价写法 / 注释里的字面示例 / 尾随注释」全部保持绿 —— 既有鉴别力，也不误报。

**已知的写码陷阱（实现者必读）：**
1. `cardsfx.css` 的注释里**绝不能出现字面 `!important`**，否则 C-1 第 1 条测试会误判。写「强制优先级」。
2. `TILT_OPTIONS` 的键名必须是库 `defaultSettings` 里的原名（`max` / `max-glare`），写 `maxTilt` / `maxGlare` 会被库静默丢弃且不报错。B-1 已加断言锁死。
3. `prefers-reduced-motion` 块必须保持为 `cardsfx.css` 的**最后一个块**，靠源码顺序覆盖；C-1 的 `blockEnd()` 断言会检查这一点。
4. **派发题面里不能出现相邻的 `{{ … }}`** —— 实测这种写法会被题面模板引擎当成占位符消费掉（花括号连同其中内容被求值删除），导致子代理收到的是残缺文本并照抄进代码。Task A 与 Task B 两轮都因此在 JSDoc 上留下坏注解（`{{a?: T}}` 变成 `a?: T`）。**给子代理的题面里写 JSDoc 对象类型时，请改写成「花括号括起的对象类型」这类文字描述，或干脆不给该行注释。**
5. **`node --test` 在模块解析/链接失败时的计数口径**：整份文件计为 1 个失败项（`tests 1 / fail 1`），文件内的 `test()` 根本不会被注册。计划里凡「预期跑红」的步骤，都不要写成「N 个 test 均 fail」。
6. **「静默」语义只能靠 `console.warn` 是否被调用来断言。** 本项目的防御代码普遍写成「提前 return + 末尾 try/catch 兜底」两层，而**末尾兜底会吞掉原本该被前一层拦下的异常**，于是「返回值正确」这类断言对「删掉前一层守卫」的行为等价变异体完全没有鉴别力（实测：`destroyCardFx` 的 3 条 + `initCardFx` 检查 #1 的 1 条 + Task B 的「vendor 缺失」1 条，共 5 条属此类，均已补上 `warns.length === 0` 断言才杀灭变异体）。**写这类「某层守卫必须生效」的断言时，一律要观测 warn 是否被调用，而不只看返回值。**

**占位符扫描：** 无 TBD / TODO / 「后续补充」。每个改代码的 Step 都给出了可直接粘贴的完整代码块与精确 Run 命令 + 期望输出。

**类型与命名一致性核对：**
- `shouldTilt(env)`：A-3 定义，B-3 内部调用，A-1 与 B-1 均按此名导入。
- `readEnv(win)` / `initCardFx(root, deps)` / `TILT_OPTIONS`：B-3 定义，B-1 按此名导入。
- `initCardFx` 返回值语义（boolean）在 B-1 的六条测试中一致使用。
- CSS 选择器 `.cat-card` / `.card` / `.cat-card::after` / `.cat-card:hover::after`：C 与 F 一致；C-1 的约定测试按此名比对 reduced-motion 块。
- `main.js` 中 `initCardFx(app)` / `destroyCardFx(app)` 的实参名与 B-3、B2-3b 的形参 `root` 语义一致（`#app` 元素）。
- `destroyCardFx(root)`：B2-3b 定义并导出，B2-1 按此名导入，D-4 在 `route()` 顶部调用，返回值（`number`）在 B2-1 的前三条测试中一致使用。
- `tiltedCards(root)` 是 `cardsfx.js` 的**内部私有函数**（不导出）—— B2-3b 定义、`destroyCardFx` 调用；测试不得直接导入它。
- 测试文件口径：`cardsfx.test.js`（15 条 JS 单测）/ `cardsfx-css.test.js`（6 条 CSS 约定）/ `wiring.test.js`（4 条接线），C-2/C-4/C-5 与 D-6、F-2 的计数一致（新25 = 2 + 6 + 7 + 6 + 4，基线 26 → 共 51）。
