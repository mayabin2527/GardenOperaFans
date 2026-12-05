const test = require('node:test');
const assert = require('node:assert');
const { probeDuration } = require('../lib/duration.js');

test('ffprobe 不存在时返回 null 而不是抛错', () => {
  const d = probeDuration('definitely-not-exist-ffprobe-xmyd', 'whatever.mp3');
  assert.strictEqual(d, null);
});

test('ffprobe 输出非法数字时返回 null', () => {
  // process.execPath 收到 '-v' 会打印版本号并以退出码 0 结束，
  // 输出非数字 → parseFloat 得 NaN → 解析降级为 null
  const d = probeDuration(process.execPath, '--definitely-invalid-flag');
  assert.strictEqual(d, null);
});
