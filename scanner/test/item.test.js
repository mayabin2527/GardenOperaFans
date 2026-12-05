const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildItem, makeId, titleFromFile } = require('../lib/item.js');

/** 与实现一致：逐段 encodeURIComponent，保留 '/' 分隔 */
const encodeRel = (rel) => rel.split('/').map(encodeURIComponent).join('/');

test('标题为文件名去掉扩展名且不拆分', () => {
  assert.strictEqual(titleFromFile('贵妃醉酒-梅兰芳.mp3'), '贵妃醉酒-梅兰芳');
});

test('id 为相对路径的稳定哈希且长度 8', () => {
  const id1 = makeId('京剧/贵妃醉酒-梅兰芳.mp3');
  const id2 = makeId('京剧/贵妃醉酒-梅兰芳.mp3');
  assert.strictEqual(id1, id2);
  assert.match(id1, /^[0-9a-f]{8}$/);
  assert.notStrictEqual(makeId('京剧/别的.mp3'), id1);
});

test('buildItem 生成完整记录，无封面时 cover 为 null', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-'));
  fs.mkdirSync(path.join(root, '京剧'));
  const file = path.join(root, '京剧', '贵妃醉酒-梅兰芳.mp3');
  fs.writeFileSync(file, 'x');
  const entry = { file, category: '京剧', rel: '京剧/贵妃醉酒-梅兰芳.mp3' };
  const item = buildItem(entry, root, '/media');
  assert.strictEqual(item.title, '贵妃醉酒-梅兰芳');
  assert.strictEqual(item.category, '京剧');
  assert.strictEqual(item.type, 'audio');
  assert.strictEqual(item.url, '/media/' + encodeRel('京剧/贵妃醉酒-梅兰芳.mp3'));
  assert.strictEqual(item.cover, null);
  assert.strictEqual(typeof item.size, 'number');
  assert.strictEqual(typeof item.mtime, 'number');
  assert.strictEqual(typeof item.created, 'number'); // 文件创建时间（前端"创建日期"展示用）
  assert.strictEqual(item.duration, null);
});

test('同名封面图被识别（含中文路径编码）', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-'));
  fs.mkdirSync(path.join(root, '京剧'));
  fs.writeFileSync(path.join(root, '京剧', '贵妃醉酒-梅兰芳.mp3'), 'x');
  fs.writeFileSync(path.join(root, '京剧', '贵妃醉酒-梅兰芳.jpg'), 'x');
  const entry = { file: path.join(root, '京剧', '贵妃醉酒-梅兰芳.mp3'), category: '京剧', rel: '京剧/贵妃醉酒-梅兰芳.mp3' };
  const item = buildItem(entry, root, '/media');
  assert.strictEqual(item.cover, '/media/' + encodeRel('京剧/贵妃醉酒-梅兰芳.jpg'));
});

test('根目录视频文件的同名封面可被识别', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-'));
  fs.writeFileSync(path.join(root, '贵妃醉酒.mp4'), 'x');
  fs.writeFileSync(path.join(root, '贵妃醉酒.png'), 'x');
  const entry = { file: path.join(root, '贵妃醉酒.mp4'), category: '未分类', rel: '贵妃醉酒.mp4' };
  const item = buildItem(entry, root, '/media');
  assert.strictEqual(item.type, 'video');
  assert.strictEqual(item.category, '未分类');
  assert.strictEqual(item.cover, '/media/' + encodeRel('贵妃醉酒.png'));
});

test('图片条目不做同名封面查找（否则会自引用自身），cover 为 null', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-'));
  fs.mkdirSync(path.join(root, '京剧'));
  fs.writeFileSync(path.join(root, '京剧', '贵妃醉酒-剧照.jpg'), 'x');
  const entry = { file: path.join(root, '京剧', '贵妃醉酒-剧照.jpg'), category: '京剧', rel: '京剧/贵妃醉酒-剧照.jpg' };
  const item = buildItem(entry, root, '/media');
  assert.strictEqual(item.type, 'image');
  assert.strictEqual(item.cover, null);
  assert.strictEqual(item.duration, null);
});

test('大写扩展名同名封面（.JPG）被识别并归一为小写扩展名输出', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-'));
  fs.mkdirSync(path.join(root, '京剧'));
  fs.writeFileSync(path.join(root, '京剧', '贵妃醉酒-梅兰芳.mp3'), 'x');
  fs.writeFileSync(path.join(root, '京剧', '贵妃醉酒-梅兰芳.JPG'), 'x'); // 磁盘为大写扩展名
  const entry = { file: path.join(root, '京剧', '贵妃醉酒-梅兰芳.mp3'), category: '京剧', rel: '京剧/贵妃醉酒-梅兰芳.mp3' };
  const item = buildItem(entry, root, '/media');
  assert.strictEqual(item.cover, '/media/' + encodeRel('京剧/贵妃醉酒-梅兰芳.jpg')); // 输出统一小写
});
