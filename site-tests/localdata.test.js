import test from 'node:test';
import assert from 'node:assert';
import { createLocalData } from '../site/js/localdata.js';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('续播记录读写与清理', () => {
  const ld = createLocalData(fakeStorage());
  assert.strictEqual(ld.getProgress('a1'), null);
  ld.setProgress('a1', 123.4);
  assert.strictEqual(ld.getProgress('a1'), 123.4);
  ld.removeProgress('a1');
  assert.strictEqual(ld.getProgress('a1'), null);
});

test('收藏切换与列表', () => {
  const ld = createLocalData(fakeStorage());
  assert.deepStrictEqual(ld.getFavorites(), []);
  ld.toggleFavorite('a1');
  ld.toggleFavorite('b2');
  assert.deepStrictEqual(ld.getFavorites(), ['a1', 'b2']);
  ld.toggleFavorite('a1');
  assert.deepStrictEqual(ld.getFavorites(), ['b2']);
});

test('存储损坏时不抛错，返回默认值', () => {
  const broken = { getItem: () => '{invalid json', setItem: () => {}, removeItem: () => {} };
  const ld = createLocalData(broken);
  assert.strictEqual(ld.getProgress('x'), null);
  assert.deepStrictEqual(ld.getFavorites(), []);
});

test('存储写满时静默失败', () => {
  const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
  const ld = createLocalData(throwing);
  ld.setProgress('a', 1);
  ld.toggleFavorite('a');
});

test('isFavorite 与 toggleFavorite 返回值语义（切换后的收藏状态）', () => {
  const ld = createLocalData(fakeStorage());
  assert.strictEqual(ld.isFavorite('a1'), false);
  assert.strictEqual(ld.toggleFavorite('a1'), true);  // 切换为已收藏
  assert.strictEqual(ld.isFavorite('a1'), true);
  assert.strictEqual(ld.toggleFavorite('a1'), false); // 切换为未收藏
  // 解构调用不丢上下文（方法不依赖 this）
  const { isFavorite } = ld;
  assert.strictEqual(isFavorite('a1'), false);
});

test('存储键名固定为 xmyd.*', () => {
  const m = new Map();
  const storage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
  const ld = createLocalData(storage);
  ld.setProgress('a1', 5);
  ld.toggleFavorite('a1');
  ld.setResumeEnabled(true);
  assert.ok(m.has('xmyd.progress'));
  assert.ok(m.has('xmyd.favorites'));
  assert.ok(m.has('xmyd.resume'));
});

test('续播开关默认关闭，切换后跨实例记住（存 localStorage）', () => {
  const m = new Map();
  const storage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
  const ld = createLocalData(storage);
  assert.strictEqual(ld.getResumeEnabled(), false); // 默认关闭
  ld.setResumeEnabled(true);
  assert.strictEqual(ld.getResumeEnabled(), true);
  const ld2 = createLocalData(storage); // 模拟刷新：记住开启
  assert.strictEqual(ld2.getResumeEnabled(), true);
});

test('续播开关存储损坏时按关闭处理', () => {
  const broken = { getItem: () => 'not-json', setItem: () => {}, removeItem: () => {} };
  const ld = createLocalData(broken);
  assert.strictEqual(ld.getResumeEnabled(), false);
});

test('续播开关关闭后再开启不残留，非布尔值按关闭', () => {
  const ld = createLocalData(fakeStorage());
  ld.setResumeEnabled(true);
  ld.setResumeEnabled(false);
  assert.strictEqual(ld.getResumeEnabled(), false); // 往返关闭
  const m = new Map();
  const storage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
  storage.setItem('xmyd.resume', '"true"'); // 字符串 "true" ≠ 严格 true
  assert.strictEqual(createLocalData(storage).getResumeEnabled(), false);
});

test('播放次数计数：累加、跨实例记住、存储键固定 xmyd.counts', () => {
  const m = new Map();
  const storage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
  const ld = createLocalData(storage);
  assert.deepStrictEqual(ld.getCounts(), {}); // 初始无记录
  assert.strictEqual(ld.bumpCount('a1'), 1); // 返回最新次数（供调用方即时刷新界面）
  assert.strictEqual(ld.bumpCount('a1'), 2);
  assert.strictEqual(ld.bumpCount('b2'), 1);
  assert.strictEqual(ld.getCounts().a1, 2);
  assert.strictEqual(ld.getCounts().b2, 1);
  assert.strictEqual(ld.getCounts().c3, undefined); // 未点过的不存在
  assert.ok(m.has('xmyd.counts'));
  const ld2 = createLocalData(storage); // 模拟刷新：计数保留
  assert.strictEqual(ld2.getCounts().a1, 2);
  assert.strictEqual(ld2.getCounts().b2, 1);
});

test('播放次数存储损坏时返回空对象，不抛错', () => {
  const broken = { getItem: () => '{invalid', setItem: () => {}, removeItem: () => {} };
  const ld = createLocalData(broken);
  assert.deepStrictEqual(ld.getCounts(), {});
  ld.bumpCount('a1'); // 写失败静默降级
  assert.deepStrictEqual(ld.getCounts(), {});
});
