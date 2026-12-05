import test from 'node:test';
import assert from 'node:assert';
import { typeLabel, thumbHtml, trackRowHtml } from '../site/js/views/render.js';

const ctxStub = { localData: { isFavorite: () => false, getProgress: () => null } };

test('typeLabel: 图片返回"图片"，音频/视频缺时长时兜底类型名', () => {
  assert.strictEqual(typeLabel({ type: 'image' }), '图片');
  assert.strictEqual(typeLabel({ type: 'audio', duration: 300 }), '5:00');
  assert.strictEqual(typeLabel({ type: 'audio', duration: null }), '音频');
  assert.strictEqual(typeLabel({ type: 'video', duration: null }), '视频');
});

test('thumbHtml: 图片用原图；有封面用封面；无封面用文件名前 6 字大字占位', () => {
  assert.match(thumbHtml({ type: 'image', url: '/media/a.png' }), /<img src="\/media\/a\.png"/);
  const withCover = thumbHtml({ type: 'audio', cover: '/media/c.jpg' });
  assert.match(withCover, /<img src="\/media\/c\.jpg"/);
  assert.doesNotMatch(withCover, /class="ph"/);
  const noCover = thumbHtml({ type: 'audio', title: '贵妃醉酒-全本' });
  assert.match(noCover, /贵妃醉酒-全/); // 前 6 字
  assert.doesNotMatch(noCover, /<img/);
});

test('trackRowHtml: 图片卡片 meta 显示"图片"、缩略图为原图、无进度徽章', () => {
  const html = trackRowHtml(
    { id: 'i1', title: '后台合影', category: '京剧', type: 'image', url: '/media/photo.png', mtime: 100 },
    ctxStub
  );
  assert.match(html, /京剧 · 图片 · /);
  assert.match(html, /<img src="\/media\/photo\.png"/);
  assert.doesNotMatch(html, /badge/);
});

test('trackRowHtml: 播放次数 ≥1 时 meta 追加"播放 N 次"，无记录/0 次不显示', () => {
  const item = { id: 'a1', title: '贵妃醉酒', category: '京剧', type: 'audio', duration: 300, mtime: 100 };
  const withCount = trackRowHtml(item, { ...ctxStub, counts: { a1: 3 } });
  assert.match(withCount, /京剧 · 5:00 · .* · 播放 3 次/);
  const noCount = trackRowHtml(item, ctxStub); // ctx 无 counts
  assert.doesNotMatch(noCount, /播放/);
  const zero = trackRowHtml(item, { ...ctxStub, counts: { a1: 0 } });
  assert.doesNotMatch(zero, /播放/);
  const other = trackRowHtml(item, { ...ctxStub, counts: { b2: 9 } }); // 其它条目的计数不影响本卡
  assert.doesNotMatch(other, /播放/);
});
