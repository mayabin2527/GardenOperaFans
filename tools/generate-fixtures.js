'use strict';
// 用法: node tools/generate-fixtures.js <媒体根目录> [总数=3000]
// 在目标目录下按剧种均匀生成假媒体文件（1KB 占位内容），用于规模验证。
const fs = require('node:fs');
const path = require('node:path');

const CATEGORIES = ['京剧', '豫剧', '黄梅戏', '越剧', '评剧', '昆曲', '秦腔', '川剧'];
const TITLES = ['贵妃醉酒', '霸王别姬', '花木兰', '天仙配', '梁山伯与祝英台', '穆桂英挂帅', '锁麟囊', '白蛇传'];
const ARTISTS = ['梅兰芳', '常香玉', '严凤英', '袁雪芬', '新凤霞', '张火丁'];

const [targetDir, countArg] = process.argv.slice(2);
if (!targetDir) {
  console.error('用法: node tools/generate-fixtures.js <媒体根目录> [总数=3000]');
  process.exit(1);
}
const count = Number(countArg) || 3000;
const payload = Buffer.alloc(1024, 0);
const start = Date.now();

for (let i = 0; i < count; i++) {
  const cat = CATEGORIES[i % CATEGORIES.length];
  const title = TITLES[i % TITLES.length];
  const artist = ARTISTS[i % ARTISTS.length];
  const ext = i % 5 === 0 ? '.mp4' : '.mp3';
  const dir = path.join(targetDir, cat);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${title}-${artist}-${String(i).padStart(4, '0')}${ext}`), payload);
}
console.log(`生成 ${count} 个假媒体文件到 ${targetDir}，耗时 ${Date.now() - start}ms`);
