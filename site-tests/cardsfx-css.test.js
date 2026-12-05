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
