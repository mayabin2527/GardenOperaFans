const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runScan } = require('../scan.js');

function setup(configOverrides = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xmyd-scan-'));
  const mediaRoot = path.join(tmp, 'media');
  const output = path.join(tmp, 'index.json');
  fs.mkdirSync(mediaRoot);
  const config = { mediaRoot, output, baseUrl: '/media', ffprobe: 'no-such-ffprobe', skipPrefix: '_', ...configOverrides };
  return { tmp, mediaRoot, output, config };
}

test('首次扫描生成完整索引', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  fs.writeFileSync(path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.mp3'), 'x');
  const report = runScan(config);
  assert.strictEqual(report.added, 1);
  const index = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.strictEqual(index.stats.total, 1);
  assert.strictEqual(index.categories[0].name, '京剧');
  assert.strictEqual(index.categories[0].count, 1);
  assert.strictEqual(index.items[0].title, '贵妃醉酒-梅兰芳');
  assert.ok(index.generatedAt);
});

test('媒体根目录不存在时抛错且不写索引', () => {
  const { output, config } = setup({ mediaRoot: path.join(os.tmpdir(), 'no-such-xmyd') });
  assert.throws(() => runScan(config), /不存在/);
  assert.strictEqual(fs.existsSync(output), false);
});

test('未变化文件保留原 duration（增量）', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  const f = path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.mp3');
  fs.writeFileSync(f, 'x');
  runScan(config);
  // 手工把 duration 改成 754 模拟上次成功提取
  const idx = JSON.parse(fs.readFileSync(output, 'utf8'));
  idx.items[0].duration = 754;
  fs.writeFileSync(output, JSON.stringify(idx));
  const report = runScan(config);
  assert.strictEqual(report.kept, 1);
  const idx2 = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.strictEqual(idx2.items[0].duration, 754);
});

test('文件删除后索引同步移除', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  const f = path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.mp3');
  fs.writeFileSync(f, 'x');
  runScan(config);
  fs.unlinkSync(f);
  const report = runScan(config);
  assert.strictEqual(report.removed, 1);
  const idx = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.strictEqual(idx.stats.total, 0);
});

test('文件修改后重新提取时长（不计入 removed）', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  const f = path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.mp3');
  fs.writeFileSync(f, 'x');
  runScan(config);
  // 手工把 duration 改成 754 模拟上次成功提取
  const idx = JSON.parse(fs.readFileSync(output, 'utf8'));
  idx.items[0].duration = 754;
  fs.writeFileSync(output, JSON.stringify(idx));
  // 修改文件内容（追加字节使 size 变化），并把 mtime 推后避免秒级精度撞车
  fs.appendFileSync(f, 'y');
  const st = fs.statSync(f);
  fs.utimesSync(f, st.atime, Math.floor(st.mtimeMs / 1000) + 10);
  const report = runScan(config);
  assert.strictEqual(report.added, 1);
  assert.strictEqual(report.removed, 0);
  // 测试用假 ffprobe 返回 null，duration 应被重新提取而不再是 754
  const idx2 = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.notStrictEqual(idx2.items[0].duration, 754);
});

test('文件重命名后旧条目移除、新条目加入', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  const a = path.join(mediaRoot, '京剧', 'a.mp3');
  const b = path.join(mediaRoot, '京剧', 'b.mp3');
  fs.writeFileSync(a, 'x');
  runScan(config);
  fs.renameSync(a, b);
  const report = runScan(config);
  assert.strictEqual(report.added, 1);
  assert.strictEqual(report.removed, 1);
  const idx = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.strictEqual(idx.items.length, 1);
  assert.ok(idx.items[0].url.endsWith('/b.mp3'));
});

test('写入失败时抛错、释放锁并清理临时文件', () => {
  const { tmp, mediaRoot, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  // 把 output 指向一个已存在的目录，使最后的重命名替换失败
  const badOutput = path.join(tmp, 'bad-output');
  fs.mkdirSync(badOutput);
  assert.throws(() => runScan({ ...config, output: badOutput }));
  // 锁文件必须被释放
  assert.strictEqual(fs.existsSync(badOutput + '.lock'), false);
  // 不留下多余的 .tmp 文件
  const leftovers = fs.readdirSync(tmp).filter(n => n.includes('.tmp'));
  assert.deepStrictEqual(leftovers, []);
});

test('媒体根目录缺失时旧索引保持原样', () => {
  const { mediaRoot, output, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  runScan(config);
  const before = fs.readFileSync(output, 'utf8');
  assert.throws(() => runScan({ ...config, mediaRoot: path.join(os.tmpdir(), 'gone-xmyd') }));
  assert.strictEqual(fs.readFileSync(output, 'utf8'), before);
});

test('输出目录不存在时自动创建并正常扫描', () => {
  const { tmp, mediaRoot, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  // output 的父目录尚不存在（全新部署场景），扫描应自动建目录而非误判跳过
  const output = path.join(tmp, 'no-such-dir', 'index.json');
  const report = runScan({ ...config, output });
  assert.strictEqual(report.skipped, undefined);
  assert.strictEqual(report.added, 1);
  assert.strictEqual(fs.existsSync(output), true);
});

test('锁文件已存在时跳过扫描且不修改索引', () => {
  const { mediaRoot, output, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  runScan(config);
  const before = fs.readFileSync(output, 'utf8');
  // 新鲜锁：内容含 pid/ts，未超时，判定为并发扫描
  fs.writeFileSync(output + '.lock', JSON.stringify({ pid: 99999, ts: Date.now() }));
  const report = runScan(config);
  assert.deepStrictEqual(report, { skipped: true });
  assert.strictEqual(fs.readFileSync(output, 'utf8'), before);
});

test('锁文件已存在时跳过扫描且不创建索引', () => {
  const { mediaRoot, output, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  fs.writeFileSync(output + '.lock', JSON.stringify({ pid: 99999, ts: Date.now() }));
  const report = runScan(config);
  assert.deepStrictEqual(report, { skipped: true });
  assert.strictEqual(fs.existsSync(output), false);
});

test('陈旧锁（超时）自动清除并正常扫描', () => {
  const { mediaRoot, output, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  // 模拟进程被硬杀后残留的锁：ts 超过 10 分钟
  fs.writeFileSync(output + '.lock', JSON.stringify({ pid: 99999, ts: Date.now() - 11 * 60 * 1000 }));
  const report = runScan(config);
  assert.strictEqual(report.skipped, undefined);
  assert.strictEqual(report.added, 1);
  assert.strictEqual(fs.existsSync(output + '.lock'), false);
});

test('内容损坏的锁视为陈旧，自动清除并正常扫描', () => {
  const { mediaRoot, output, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  // 残留/被截断的锁内容不可解析，应删除重试而非永久跳过
  fs.writeFileSync(output + '.lock', 'not-json');
  const report = runScan(config);
  assert.strictEqual(report.skipped, undefined);
  assert.strictEqual(report.added, 1);
  assert.strictEqual(fs.existsSync(output + '.lock'), false);
});

test('锁内容可解析但缺 ts 时视为陈旧，自动清除并正常扫描', () => {
  const { mediaRoot, output, config } = setup();
  fs.writeFileSync(path.join(mediaRoot, '散曲.mp3'), 'x');
  // 合法 JSON 但无 ts 字段：NaN 比较会恒判新鲜，必须显式判定陈旧（否则又是永久 skipped）
  fs.writeFileSync(output + '.lock', JSON.stringify({ pid: 99999 }));
  const report = runScan(config);
  assert.strictEqual(report.skipped, undefined);
  assert.strictEqual(report.added, 1);
  assert.strictEqual(fs.existsSync(output + '.lock'), false);
});

test('图片文件入库：type=image、duration 为 null、计入 stats.image', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  fs.writeFileSync(path.join(mediaRoot, '京剧', '贵妃醉酒-剧照.jpg'), 'x');
  const report = runScan(config);
  assert.strictEqual(report.added, 1);
  const index = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.strictEqual(index.stats.image, 1);
  assert.strictEqual(index.items.length, 1);
  assert.strictEqual(index.items[0].type, 'image');
  assert.strictEqual(index.items[0].duration, null); // 图片无时长概念，跳过 ffprobe
  assert.strictEqual(index.items[0].cover, null);
  assert.strictEqual(index.categories[0].count, 1);
});

test('被音频引用的同名封面图不入库（避免双卡），纯照片正常入库', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  fs.writeFileSync(path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.mp3'), 'x');
  fs.writeFileSync(path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.jpg'), 'x'); // 同名封面：只当封面
  fs.writeFileSync(path.join(mediaRoot, '京剧', '后台合影.png'), 'x'); // 纯照片：独立入库
  const report = runScan(config);
  assert.strictEqual(report.added, 2); // 封面图不计入新增统计
  const index = JSON.parse(fs.readFileSync(output, 'utf8'));
  const types = index.items.map(i => i.type).sort();
  assert.deepStrictEqual(types, ['audio', 'image']);
  assert.strictEqual(index.stats.image, 1);
  const audio = index.items.find(i => i.type === 'audio');
  // 封面仍被音频引用（URL 逐段编码，与 buildItem 的 encodeRel 一致）
  const expectedCover = '/media/' + '京剧/贵妃醉酒-梅兰芳.jpg'.split('/').map(encodeURIComponent).join('/');
  assert.strictEqual(audio.cover, expectedCover);
});

test('大写扩展名同名封面（.JPG）被识别后不作为图片入库（避免双卡），封面输出小写', () => {
  const { mediaRoot, output, config } = setup();
  fs.mkdirSync(path.join(mediaRoot, '京剧'));
  fs.writeFileSync(path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.mp3'), 'x');
  fs.writeFileSync(path.join(mediaRoot, '京剧', '贵妃醉酒-梅兰芳.JPG'), 'x'); // 磁盘为大写扩展名封面
  const report = runScan(config);
  assert.strictEqual(report.added, 1); // 作为封面的 .JPG 不计入新增统计
  const index = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.deepStrictEqual(index.items.map(i => i.type), ['audio']); // .JPG 不作为独立图片入库
  assert.strictEqual(index.stats.image, 0);
  const audio = index.items.find(i => i.type === 'audio');
  const expectedCover = '/media/' + '京剧/贵妃醉酒-梅兰芳.jpg'.split('/').map(encodeURIComponent).join('/');
  assert.strictEqual(audio.cover, expectedCover); // 封面归一小写
});
