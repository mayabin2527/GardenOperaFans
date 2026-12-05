import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const cssPath = resolve(dirname(fileURLToPath(import.meta.url)), '../site/css/style.css');
const css = readFileSync(cssPath, 'utf8');
const rootBlock = css.match(/^\s*:root\s*{([^}]*)}/m)?.[1] ?? '';
const vars = {};
for (const m of rootBlock.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  vars[m[1]] = m[2].toLowerCase();
}

function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

test('浅色底文字对比度 ≥ 4.5:1（WCAG AA 适老）', () => {
  for (const key of ['text', 'muted', 'accent', 'accent-deep', 'gold']) {
    assert.ok(vars[key], `缺少配色变量 --${key}`);
    assert.ok(ratio('#ffffff', vars[key]) >= 4.5,
      `--${key} 在白底上对比度不足（实测 ${ratio('#ffffff', vars[key]).toFixed(2)}:1）`);
  }
  assert.ok(vars['bg'], '缺少配色变量 --bg');
  assert.ok(ratio(vars['bg'], vars['gold']) >= 4.5,
    `--gold 在 --bg 底上对比度不足（实测 ${ratio(vars['bg'], vars['gold']).toFixed(2)}:1）`);
  assert.ok(vars['accent-soft'], '缺少配色变量 --accent-soft');
  assert.ok(ratio(vars['accent-soft'], vars['accent-deep']) >= 4.5,
    '--accent-deep 在 --accent-soft 底上对比度不足');
  assert.ok(ratio(vars['accent'], '#ffffff') >= 4.5, '白字在 --accent 底上对比度不足');
  // .error-box 错误提示红（style.css 硬编码，非变量）——防未来调色跌破 4.5:1
  assert.ok(ratio('#ffffff', '#b04a4a') >= 4.5, '错误提示红 #b04a4a 白底对比度不足');
});
