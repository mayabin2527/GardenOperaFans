'use strict';
// 一次性端到端验证环境搭建脚本（Task 14 用，验证后可删除）：
// 在 %TEMP%\xmyd-e2e\ 下生成 media（真实小样本）+ site（仓库拷贝）+ config.json。
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.join(os.tmpdir(), 'xmyd-e2e');
const media = path.join(root, 'media');
const site = path.join(root, 'site');
fs.rmSync(root, { recursive: true, force: true });
fs.mkdirSync(media, { recursive: true });

// ---- 1. 生成真实可播放的静音 MP3（合法 MPEG-1 Layer III 帧）----
function writeSilentMp3(file, seconds) {
  const frameSize = 417; // 144*128000/44100 向下取整（128kbps/44.1kHz 无 padding 帧）
  const n = Math.ceil(seconds * 44100 / 1152);
  const buf = Buffer.alloc(n * frameSize);
  for (let i = 0; i < n; i++) {
    buf.writeUInt8(0xFF, i * frameSize);
    buf.writeUInt8(0xFB, i * frameSize + 1); // MPEG1 Layer III 无 CRC
    buf.writeUInt8(0x90, i * frameSize + 2); // 128kbps / 44100Hz
    buf.writeUInt8(0x64, i * frameSize + 3); // 联合立体声
  }
  fs.writeFileSync(file, buf);
}

const peking = path.join(media, '京剧');
const yu = path.join(media, '豫剧');
fs.mkdirSync(peking);
fs.mkdirSync(yu);
writeSilentMp3(path.join(peking, '贵妃醉酒-梅兰芳.mp3'), 12);
writeSilentMp3(path.join(peking, '霸王别姬-梅兰芳.mp3'), 8);

// ---- 2. 拷贝真实小体积 mp4 作为视频样本 ----
const candidates = [
  'E:\\VS2026\\Common7\\IDE\\CommonExtensions\\Platform\\Guide\\Content\\Images\\CopilotWalkthrough\\2Walkthrough_2_1_AskGeneralQ.mp4',
  'E:\\VS2026\\Common7\\IDE\\CommonExtensions\\Platform\\Guide\\Content\\Images\\CopilotWalkthrough\\2Walkthrough_2_2_SlashRefere.mp4'
].filter(fs.existsSync);
// 兜底：VS 文件名不确定时，全盘找最小的两个真实 mp4
let sources = candidates;
if (sources.length < 2) {
  sources = fs.readdirSync('E:\\VS2026\\Common7\\IDE\\CommonExtensions\\Platform\\Guide\\Content\\Images\\CopilotWalkthrough', { withFileTypes: true })
    .filter(d => d.name.endsWith('.mp4'))
    .map(d => path.join('E:\\VS2026\\Common7\\IDE\\CommonExtensions\\Platform\\Guide\\Content\\Images\\CopilotWalkthrough', d.name))
    .sort((a, b) => fs.statSync(a).size - fs.statSync(b).size)
    .slice(0, 2);
}
sources.forEach((src, i) => fs.copyFileSync(src, path.join(yu, `穆桂英挂帅-${i + 1}.mp4`)));

// ---- 3. 第一条音频配同名封面（1x1 真实 JPEG）----
const tinyJpeg = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a' +
  'HBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAA' +
  'AAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
fs.writeFileSync(path.join(peking, '贵妃醉酒-梅兰芳.jpg'), tinyJpeg);

// ---- 4. _ 前缀目录（应被跳过）与根目录散文件（未分类）----
fs.mkdirSync(path.join(media, '_临时'));
writeSilentMp3(path.join(media, '_临时', '不该出现.mp3'), 5);
writeSilentMp3(path.join(media, '散曲-未分类测试.mp3'), 6);

// ---- 5. 复制站点 + 写独立 config（不污染仓库 config.json）----
fs.cpSync(path.join(__dirname, '..', 'site'), site, { recursive: true });
fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({
  mediaRoot: 'media',
  output: path.join('site', 'index.json'),
  baseUrl: '/media',
  ffprobe: 'no-such-ffprobe',
  skipPrefix: '_'
}, null, 2));

console.log('E2E 环境已就绪:', root);
console.log('媒体样本:');
for (const dir of fs.readdirSync(media)) {
  const full = path.join(media, dir);
  if (fs.statSync(full).isDirectory()) {
    for (const f of fs.readdirSync(full)) console.log(' ', dir + '/' + f, fs.statSync(path.join(full, f)).size);
  } else console.log(' ', dir, fs.statSync(full).size);
}
