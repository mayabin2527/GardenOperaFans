import test from 'node:test';
import assert from 'node:assert';
import { searchItems, itemsByCategory, sortItems, paginate, recentItems, findItem } from '../site/js/store.js';

const ITEMS = [
  { id: 'a', title: '贵妃醉酒-梅兰芳', category: '京剧', mtime: 300, type: 'audio' },
  { id: 'b', title: '花木兰-常香玉', category: '豫剧', mtime: 100, type: 'video' },
  { id: 'c', title: '天仙配-严凤英', category: '黄梅戏', mtime: 200, type: 'audio' },
  { id: 'd', title: '贵妃醉酒-全本', category: '京剧', mtime: 50, type: 'video' }
];

test('searchItems: 标题子串匹配且忽略大小写', () => {
  assert.deepStrictEqual(searchItems(ITEMS, '贵妃').map(i => i.id), ['a', 'd']);
  // 大小写不敏感：用内联夹具（ITEMS 标题均为纯中文，无法验证拉丁字母大小写）
  assert.deepStrictEqual(searchItems([{ id: 'x', title: 'Opera-2024' }], 'opera').map(i => i.id), ['x']);
  assert.deepStrictEqual(searchItems(ITEMS, '  '), ITEMS);
});

test('itemsByCategory 过滤分类', () => {
  assert.deepStrictEqual(itemsByCategory(ITEMS, '京剧').map(i => i.id), ['a', 'd']);
  assert.deepStrictEqual(itemsByCategory(ITEMS, '不存在'), []);
});

test('sortItems: newest 按 mtime 倒序，name 按标题升序', () => {
  assert.deepStrictEqual(sortItems(ITEMS, 'newest').map(i => i.id), ['a', 'c', 'b', 'd']);
  assert.deepStrictEqual(sortItems(ITEMS, 'name').map(i => i.id), ['a', 'd', 'b', 'c']);
});

test('paginate 分页越界安全', () => {
  const items = Array.from({ length: 120 }, (_, i) => ({ id: i }));
  assert.strictEqual(paginate(items, 1, 50).length, 50);
  assert.strictEqual(paginate(items, 3, 50).length, 20);
  assert.deepStrictEqual(paginate(items, 9, 50), []);
  assert.deepStrictEqual(paginate(items, 0, 50), paginate(items, 1, 50));
});

test('recentItems 取最新 N 条', () => {
  assert.deepStrictEqual(recentItems(ITEMS, 2).map(i => i.id), ['a', 'c']);
});

test('findItem: 命中返回条目，未命中返回 null', () => {
  assert.strictEqual(findItem(ITEMS, 'b').title, '花木兰-常香玉');
  assert.strictEqual(findItem(ITEMS, 'zzz'), null);
});
