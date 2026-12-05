import test from 'node:test';
import assert from 'node:assert';
import { shouldTilt, readEnv, initCardFx, destroyCardFx, TILT_OPTIONS } from '../site/js/cardsfx.js';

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
