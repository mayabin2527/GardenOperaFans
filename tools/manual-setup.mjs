// 用户手册截图用临时站点：复制 site/ 到临时目录，重建一份内容更饱满的演示索引
// （真实可播放的静音 mp3、示例 mp4、演示图片），仅用于截取配图。不进入交付物。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const repo = path.resolve(import.meta.dirname, '..');
const src = path.join(repo, 'site');
const root = path.join(os.tmpdir(), 'xmyd-manual');
const site = path.join(root, 'site');

fs.rmSync(root, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });
fs.cpSync(src, site, { recursive: true });

// 演示曲库：剧种 → [标题, 秒数]
const LIBRARY = {
  京剧: [
    ['贵妃醉酒-梅兰芳', 1518], ['霸王别姬-梅兰芳', 1265], ['四郎探母-于魁智', 984],
    ['空城计-马连良', 742], ['铡美案-裘盛戎', 1102], ['红鬃烈马-张火丁', 1330],
    ['定军山-谭富英', 861], ['龙凤呈祥-李胜素', 1177]
  ],
  豫剧: [
    ['花木兰-常香玉', 918], ['穆桂英挂帅-马金凤', 1044], ['朝阳沟-魏云', 1320],
    ['七品芝麻官-牛得草', 1105], ['大祭桩-虎美玲', 976]
  ],
  越剧: [
    ['梁山伯与祝英台-袁雪芬', 1180], ['红楼梦-徐玉兰', 1355],
    ['西厢记-茅威涛', 1268], ['碧玉簪-金采风', 890]
  ],
  黄梅戏: [
    ['天仙配-严凤英', 862], ['女驸马-韩再芬', 935], ['牛郎织女-马兰', 1042]
  ],
  川剧: [['白蛇传-陈书舫', 1088], ['柳荫记-晓艇', 764]],
  昆曲: [['牡丹亭-张继青', 1436], ['长生殿-蔡正仁', 1288]],
  秦腔: [['三滴血-李爱琴', 812], ['周仁回府-贠宗翰', 1046]],
  评剧: [['花为媒-新凤霞', 978], ['秦香莲-小白玉霜', 1120]]
};

function writeSilentMp3(file, seconds) {
  const frameSize = 417;
  const n = Math.ceil(seconds * 44100 / 1152);
  const buf = Buffer.alloc(n * frameSize);
  for (let i = 0; i < n; i++) {
    buf.writeUInt8(0xFF, i * frameSize);
    buf.writeUInt8(0xFB, i * frameSize + 1);
    buf.writeUInt8(0x90, i * frameSize + 2);
    buf.writeUInt8(0x64, i * frameSize + 3);
  }
  fs.writeFileSync(file, buf);
}

const mp4Dir = 'E:\\VS2026\\Common7\\IDE\\CommonExtensions\\Platform\\Guide\\Content\\Images\\CopilotWalkthrough';
let mp4s = [];
try {
  mp4s = fs.readdirSync(mp4Dir).filter(f => f.endsWith('.mp4'))
    .map(f => path.join(mp4Dir, f)).sort((a, b) => fs.statSync(a).size - fs.statSync(b).size);
} catch { /* 没有样例视频就不放视频条目 */ }

const items = [];
let clock = Math.floor(Date.now() / 1000) - 3600;

function addItem({ title, category, type, rel, duration, cover = null }) {
  const file = path.join(site, 'media', rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (type === 'audio') writeSilentMp3(file, 40);
  else if (type === 'video' && mp4s.length) fs.copyFileSync(mp4s[0], file);
  const stat = fs.statSync(file);
  clock -= 5 * 3600 + Math.floor(Math.random() * 3600);
  items.push({
    id: crypto.createHash('md5').update(rel).digest('hex').slice(0, 8),
    title,
    category,
    type,
    url: '/media/' + rel.split('/').map(encodeURIComponent).join('/'),
    cover,
    size: stat.size,
    mtime: clock,
    created: clock - 86400 * 2,
    duration: type === 'image' ? null : duration
  });
}

for (const [category, list] of Object.entries(LIBRARY)) {
  for (const [title, duration] of list) {
    addItem({ title, category, type: 'audio', rel: `${category}/${title}.mp3`, duration });
  }
}

// 视频条目（封面为演示图片，顺带验证"封面 + 视频"卡片形态）
if (mp4s.length) {
  addItem({ title: '贵妃醉酒-梅兰芳（实况）', category: '京剧', type: 'video', rel: '京剧/贵妃醉酒-梅兰芳（实况）.mp4', duration: 226, cover: '/demo-img/xiqu-1.png' });
  addItem({ title: '穆桂英挂帅-马金凤（实况）', category: '豫剧', type: 'video', rel: '豫剧/穆桂英挂帅-马金凤（实况）.mp4', duration: 198, cover: '/demo-img/xiqu-3.png' });
}

// 图片条目：直接引用站点自带的演示图片
for (const [i, name] of ['红金', '青蓝', '墨绿'].entries()) {
  clock -= 3600;
  items.push({
    id: crypto.createHash('md5').update(`demo-img/${i}`).digest('hex').slice(0, 8),
    title: `示例图片-${name}`,
    category: '图片演示',
    type: 'image',
    url: `/demo-img/xiqu-${i + 1}.png`,
    cover: null,
    size: fs.statSync(path.join(site, 'demo-img', `xiqu-${i + 1}.png`)).size,
    mtime: clock,
    created: clock,
    duration: null
  });
}

items.sort((a, b) => b.mtime - a.mtime);
const catMap = new Map();
for (const it of items) catMap.set(it.category, (catMap.get(it.category) || 0) + 1);
const index = {
  generatedAt: new Date().toISOString(),
  stats: {
    total: items.length,
    audio: items.filter(i => i.type === 'audio').length,
    video: items.filter(i => i.type === 'video').length,
    image: items.filter(i => i.type === 'image').length
  },
  categories: [...catMap.entries()].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count),
  items
};
fs.writeFileSync(path.join(site, 'index.json'), JSON.stringify(index, null, 1));

fs.writeFileSync(path.join(root, 'ids.json'), JSON.stringify({
  audio: items.filter(i => i.type === 'audio').map(i => i.id),
  video: items.filter(i => i.type === 'video').map(i => i.id),
  image: items.filter(i => i.type === 'image').map(i => i.id)
}, null, 1));

console.log(`temp site: ${site}`);
console.log(`items: ${items.length}`, index.stats, 'categories:', index.categories.length);
