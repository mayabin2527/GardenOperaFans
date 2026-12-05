// fx3d.css 的静态约定（纯文本断言，纯 Node 可跑，不需要浏览器）。
// 与 cardsfx-css.test.js 同一套红线：不定义自定义属性、不用 !important、不动字号与触控尺寸、
// reduced-motion 块必须收尾。先剥注释再断言 —— 本文件头就写着这些字样，不剥会自己误报。

import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const fxPath = resolve(dirname(fileURLToPath(import.meta.url)), '../site/css/fx3d.css');

const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const readFx = () => stripComments(readFileSync(fxPath, 'utf8'));

const RM_MEDIA = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/;

// 从 at 处的 '{' 起做括号配对，返回匹配的 '}' 下标；不闭合返回 -1
function blockEnd(css, at) {
  let depth = 0;
  for (let i = at; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

test('fx3d.css: 不含强制优先级声明', () => {
  assert.ok(!/!important/.test(readFx()), '3D 特效层不得使用 !important');
});

test('fx3d.css: 不定义任何自定义属性（防止绕过 contrast.test.js 的对比度基线）', () => {
  const css = readFx();
  assert.ok(!/:root\s*\{/.test(css), '3D 特效层不得定义 :root 变量');
  assert.ok(!/--[\w-]+\s*:/.test(css), '3D 特效层不得定义任何自定义属性（不限于 :root）');
});

test('fx3d.css: 不改字号与触控尺寸（适老红线）', () => {
  const found = [...readFx().matchAll(/\b(font-size|line-height|min-height|min-width|padding|margin)\s*:/g)]
    .map(m => m[1]);
  assert.deepStrictEqual(found, [],
    `3D 特效层不得改动字号/行高/内边距/触控尺寸，发现：${found.join(', ')}`);
});

test('fx3d.css: 只允许负 z-index 的画布定位，不得出现正 z-index（会盖住内容）', () => {
  const found = [...readFx().matchAll(/z-index\s*:\s*(-?\d+)/g)].map(m => Number(m[1]));
  const bad = found.filter(v => v >= 0);
  assert.deepStrictEqual(bad, [], `背景画布的 z-index 必须为负，发现：${bad.join(', ')}`);
});

test('fx3d.css: reduced-motion 关闭块存在，且其后没有任何规则', () => {
  const css = readFx();
  const m = RM_MEDIA.exec(css);
  assert.ok(m, '缺少 @media (prefers-reduced-motion: reduce) 关闭块');
  const end = blockEnd(css, m.index + m[0].length);
  assert.ok(end !== -1, 'reduced-motion 块的括号不闭合');
  assert.strictEqual(css.slice(end + 1).trim(), '', 'reduced-motion 块必须是文件最后一个块');
});
