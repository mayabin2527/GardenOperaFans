const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { walkMediaRoot, mediaType } = require('../lib/walk.js');

function makeTmpTree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-'));
  for (const rel of files) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, 'x');
  }
  return root;
}

test('剧种文件夹下文件归入对应分类', () => {
  const root = makeTmpTree(['京剧/贵妃醉酒-梅兰芳.mp3']);
  const entries = walkMediaRoot(root);
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].category, '京剧');
  assert.strictEqual(entries[0].file, path.join(root, '京剧', '贵妃醉酒-梅兰芳.mp3'));
  assert.strictEqual(entries[0].rel, '京剧/贵妃醉酒-梅兰芳.mp3');
});

test('根目录文件归入未分类', () => {
  const root = makeTmpTree(['散曲.mp3']);
  const entries = walkMediaRoot(root);
  assert.strictEqual(entries[0].category, '未分类');
});

test('递归子目录但分类仍取第一层', () => {
  const root = makeTmpTree(['京剧/霸王别姬/看大王.mp3']);
  const entries = walkMediaRoot(root);
  assert.strictEqual(entries[0].category, '京剧');
});

test('下划线开头文件夹被跳过', () => {
  const root = makeTmpTree(['_回收站/删掉的.mp3', '豫剧/花木兰.mp4']);
  const entries = walkMediaRoot(root);
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].category, '豫剧');
});

test('不支持的格式被忽略', () => {
  const root = makeTmpTree(['京剧/老录像.avi', '京剧/贵妃醉酒.mp3', '京剧/说明.txt']);
  const entries = walkMediaRoot(root);
  assert.strictEqual(entries.length, 1);
});

test('跳过不支持格式时写入警告日志（含文件名）', () => {
  const root = makeTmpTree(['京剧/老录像.avi', '京剧/说明.txt', '京剧/贵妃醉酒.mp3']);
  const warned = [];
  const origWarn = console.warn;
  console.warn = m => warned.push(m);
  try {
    walkMediaRoot(root);
  } finally {
    console.warn = origWarn;
  }
  assert.strictEqual(warned.length, 2);
  assert.ok(warned.some(m => m.includes('老录像.avi')));
  assert.ok(warned.some(m => m.includes('说明.txt')));
});

test('媒体根目录不存在时抛错', () => {
  assert.throws(() => walkMediaRoot(path.join(os.tmpdir(), 'no-such-dir-xmyd')), /不存在/);
});

test('图片文件被识别并归入分类（剧照/照片可入库展示）', () => {
  const root = makeTmpTree(['京剧/贵妃醉酒-剧照.jpg', '豫剧/花木兰.png', '照片.webp']);
  const entries = walkMediaRoot(root);
  assert.strictEqual(entries.length, 3);
  const rels = entries.map(e => e.rel).sort();
  assert.deepStrictEqual(rels, ['京剧/贵妃醉酒-剧照.jpg', '照片.webp', '豫剧/花木兰.png']);
  assert.strictEqual(entries.find(e => e.rel.endsWith('.jpg')).category, '京剧');
  assert.strictEqual(entries.find(e => e.rel.endsWith('.webp')).category, '未分类');
});

test('mediaType 识别图片扩展名（大小写不敏感）', () => {
  for (const f of ['a.jpg', 'b.JPEG', 'c.png', 'd.gif', 'e.webp', 'f.bmp']) {
    assert.strictEqual(mediaType(f), 'image', f);
  }
  assert.strictEqual(mediaType('a.mp3'), 'audio');
  assert.strictEqual(mediaType('a.mp4'), 'video');
  assert.strictEqual(mediaType('a.avi'), null);
});
