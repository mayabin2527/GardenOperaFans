// fx3d.js 的纯逻辑约定：环境门槛、画质参数、戏牌文字。纯 Node 可跑，不碰 DOM / WebGL。
// 与 cardsfx.test.js 同一思路：把「该不该渲染」「渲染到什么档位」「盘面上写什么字」抽成纯函数，
// 这样降级矩阵与文字规则可以脱离浏览器验证 —— 它们恰恰是最容易写错又最不容易被发现的部分。

import { test } from 'node:test';
import assert from 'node:assert';
import { shouldRunFx, qualityFor, discLabel, readFxEnv } from '../site/js/fx3d.js';

test('shouldRunFx：四项能力齐备才放行', () => {
  assert.strictEqual(shouldRunFx({ reducedMotion: false, saveData: false, cores: 8, webgl: true }), true);
});

test('shouldRunFx：reduced-motion 一票否决', () => {
  assert.strictEqual(shouldRunFx({ reducedMotion: true, saveData: false, cores: 8, webgl: true }), false);
});

test('shouldRunFx：省流量 / 低核心数 / 无 WebGL 各自否决', () => {
  assert.strictEqual(shouldRunFx({ saveData: true, cores: 8, webgl: true }), false);
  assert.strictEqual(shouldRunFx({ cores: 2, webgl: true }), false);
  assert.strictEqual(shouldRunFx({ cores: 8, webgl: false }), false);
});

test('shouldRunFx：空对象与 undefined 不抛异常且返回 false', () => {
  assert.strictEqual(shouldRunFx({}), false);
  assert.strictEqual(shouldRunFx(undefined), false);
});

test('qualityFor：窄视口降配到 350 点 / 30fps / DPR 1.5', () => {
  assert.deepStrictEqual(qualityFor({ narrow: true }), { points: 350, fps: 30, dprCap: 1.5 });
});

test('qualityFor：宽视口用满配置，缺省按宽视口处理', () => {
  assert.deepStrictEqual(qualityFor({ narrow: false }), { points: 900, fps: 60, dprCap: 2 });
  assert.deepStrictEqual(qualityFor({}), { points: 900, fps: 60, dprCap: 2 });
});

test('discLabel：典型曲名拆成分类大字 + 曲名小字', () => {
  assert.deepStrictEqual(discLabel('贵妃醉酒-严凤英-0008', '京剧'), { big: '京', small: '贵妃醉酒' });
  assert.deepStrictEqual(discLabel('穆桂英挂帅-常香玉-0013', '豫剧'), { big: '豫', small: '穆桂英挂帅' });
});

test('discLabel：无连字符时小字取前 6 字', () => {
  // '牡丹亭惊梦选段' 共 7 字，截断后应剩 6 字
  assert.deepStrictEqual(discLabel('牡丹亭惊梦选段', '昆曲'), { big: '昆', small: '牡丹亭惊梦选' });
});

test('discLabel：分类缺失退回「戏」，非字符串入参不抛异常', () => {
  assert.strictEqual(discLabel('贵妃醉酒', '').big, '戏');
  assert.strictEqual(discLabel('贵妃醉酒', null).big, '戏');
  assert.doesNotThrow(() => discLabel(undefined, undefined));
  assert.deepStrictEqual(discLabel(undefined, '京剧'), { big: '京', small: '' });
});

test('readFxEnv：缺省的 win 不抛异常（非浏览器环境）', () => {
  assert.doesNotThrow(() => readFxEnv(undefined));
});
