import test from 'node:test';
import assert from 'node:assert';
import { formatDuration, formatRelativeTime } from '../site/js/format.js';

test('formatDuration: null 返回空串', () => {
  assert.strictEqual(formatDuration(null), '');
  assert.strictEqual(formatDuration(undefined), '');
});

test('formatDuration: 分秒与小时格式', () => {
  assert.strictEqual(formatDuration(0), '0:00');
  assert.strictEqual(formatDuration(65), '1:05');
  assert.strictEqual(formatDuration(754), '12:34');
  assert.strictEqual(formatDuration(6130), '1:42:10');
});

test('formatDuration: 负数钳零、小数取整、小时分支补零', () => {
  assert.strictEqual(formatDuration(-5), '0:00');
  assert.strictEqual(formatDuration(65.9), '1:05');
  assert.strictEqual(formatDuration(3605), '1:00:05');
});

test('formatRelativeTime: 今天/昨天/N天前/日期', () => {
  const now = new Date(2026, 7, 27, 12, 0, 0).getTime();
  const day = 86400;
  assert.strictEqual(formatRelativeTime(Math.floor(now / 1000) - 3600, now), '今天');
  assert.strictEqual(formatRelativeTime(Math.floor(now / 1000) - day, now), '昨天');
  assert.strictEqual(formatRelativeTime(Math.floor(now / 1000) - 3 * day, now), '3天前');
  // 29/30 天分支边界：29 天仍用相对描述，30 天起用日期（2026-08-27 往前 30 天 = 2026-07-28）
  assert.strictEqual(formatRelativeTime(Math.floor(now / 1000) - 29 * day, now), '29天前');
  assert.strictEqual(formatRelativeTime(Math.floor(now / 1000) - 30 * day, now), '2026-07-28');
  const old = new Date(2025, 6, 23).getTime();
  assert.strictEqual(formatRelativeTime(Math.floor(old / 1000), now), '2025-07-23');
});
