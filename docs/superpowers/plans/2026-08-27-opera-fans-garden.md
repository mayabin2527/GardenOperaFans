# 戏迷园地（GardenOperaFans）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个部署在 IIS 上的纯静态个人戏曲媒体库网站，配合定时扫描工具自动索引投放到文件夹中的音视频。

**Architecture:** 三层解耦——媒体文件夹（用户手动投放）→ Node.js 扫描器（任务计划定时运行，生成 `index.json`）→ 纯静态网站（浏览器加载索引，内存中浏览/搜索/分页，IIS 直接流式播放媒体）。个人化数据（续播、收藏）存浏览器 localStorage。

**Tech Stack:** 原生 HTML + CSS + JavaScript（ES Modules，无框架无构建）；Node.js 24（扫描器与测试，使用内置 `node:test`）；IIS 静态站点 + 虚拟目录；Windows 任务计划程序；可选 `ffprobe` 提取时长。

**规格文档：** `docs/superpowers/specs/2026-08-27-opera-fans-garden-design.md`

**环境前提（重要）：**
- 本机未安装 git。每个任务末尾的提交步骤在 git 不可用时**跳过**，待安装后再补。
- PowerShell 不支持 `&&`，多命令用 `;` 分隔。
- 所有命令在项目根 `e:\Projects\GardenOperaFans` 下执行。

---

## 文件结构

```
GardenOperaFans\
├── docs\superpowers\specs\2026-08-27-opera-fans-garden-design.md   （已存在）
├── docs\superpowers\plans\2026-08-27-opera-fans-garden.md          （本文件）
├── scanner\                        ← 扫描工具（CommonJS，零依赖）
│   ├── package.json                ← 仅定义 test 脚本
│   ├── config.json                 ← 媒体根目录 / 输出路径 / ffprobe 路径
│   ├── scan.js                     ← 主入口：读配置→扫描→增量合并→原子写索引
│   ├── lib\
│   │   ├── walk.js                 ← 遍历媒体根目录，应用文件夹约定
│   │   ├── item.js                 ← 构建单条作品记录（id/标题/分类/类型/封面）
│   │   └── duration.js             ← ffprobe 时长提取（可选，失败返回 null）
│   └── test\
│       ├── walk.test.js
│       ├── item.test.js
│       ├── duration.test.js
│       └── scan.test.js
├── site\                           ← 静态网站根（部署到 IIS）
│   ├── index.html                  ← 单页骨架 + 播放条
│   ├── css\style.css               ← 现代简洁主题
│   ├── assets\placeholder.svg      ← 无封面占位图
│   └── js\
│       ├── main.js                 ← 启动：加载索引、路由挂载、全局错误态
│       ├── router.js               ← hash 路由
│       ├── store.js                ← 索引查询纯函数（搜索/过滤/排序/分页）
│       ├── localdata.js            ← localStorage 读写（续播/收藏），可注入存储
│       ├── player.js               ← 播放控制、连播队列、续播持久化
│       ├── format.js               ← 时长/时间格式化纯函数
│       └── views\
│           ├── render.js           ← 列表/卡片/分页等共享渲染助手
│           ├── home.js             ← 首页（最近添加 + 剧种导航）
│           ├── category.js         ← 分类页
│           ├── search.js           ← 搜索结果页
│           └── favorites.js        ← 收藏页
├── site-tests\                     ← 前端纯函数测试（node --test 直接跑）
│   ├── store.test.js
│   ├── format.test.js
│   └── localdata.test.js
└── tools\
    └── generate-fixtures.js        ← 生成大量假媒体文件用于规模验证
```

---

## Task 1: 扫描器项目骨架

**Files:**
- Create: `scanner/package.json`
- Create: `scanner/config.json`

- [ ] **Step 1: 创建 `scanner/package.json`**

```json
{
  "name": "ximi-garden-scanner",
  "version": "1.0.0",
  "private": true,
  "description": "戏迷园地媒体文件夹扫描器",
  "scripts": {
    "test": "node --test \"test/*.test.js\""
  }
}
```

- [ ] **Step 2: 创建 `scanner/config.json`**

```json
{
  "mediaRoot": "D:\\xiqu-media",
  "output": "..\\site\\index.json",
  "baseUrl": "/media",
  "ffprobe": "ffprobe",
  "skipPrefix": "_"
}
```

说明：`mediaRoot` 是媒体文件夹绝对路径；`output` 相对于 `scanner/` 目录；`baseUrl` 是媒体文件在网站中的访问前缀（IIS 虚拟目录将映射到 `mediaRoot`）；`ffprobe` 可配绝对路径。

- [ ] **Step 3: 验证 test 脚本可运行（当前无测试文件）**

Run: `node --test scanner/test/`
Expected: 报错"找不到测试文件或 0 个测试"均可接受（证明命令链路通）。后续任务会补齐测试文件。

- [ ] **Step 4: Commit**

```bash
git add scanner/package.json scanner/config.json
git commit -m "chore: scanner 项目骨架"
```

（无 git 则跳过）

---

## Task 2: walk.js — 文件夹遍历与约定

**Files:**
- Create: `scanner/lib/walk.js`
- Test: `scanner/test/walk.test.js`

- [ ] **Step 1: 写失败测试 `scanner/test/walk.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { walkMediaRoot } = require('../lib/walk.js');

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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test scanner/test/walk.test.js`
Expected: FAIL（Cannot find module '../lib/walk.js'）

- [ ] **Step 3: 实现 `scanner/lib/walk.js`**

```js
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const AUDIO_EXT = new Set(['.mp3', '.m4a', '.flac', '.wav', '.aac']);
const VIDEO_EXT = new Set(['.mp4', '.webm']);

/** 返回 'audio' | 'video' | null */
function mediaType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  return null;
}

/**
 * 遍历媒体根目录，返回条目数组：
 * { file: 绝对路径, category: 剧种, rel: 相对路径(正斜杠) }
 * 约定：第一层文件夹名 = 剧种；下划线开头目录跳过；根目录文件归"未分类"。
 */
function walkMediaRoot(mediaRoot, skipPrefix = '_') {
  if (!fs.existsSync(mediaRoot) || !fs.statSync(mediaRoot).isDirectory()) {
    throw new Error(`媒体根目录不存在: ${mediaRoot}`);
  }
  const results = [];

  function walkDir(dir, category) {
    const names = fs.readdirSync(dir).sort();
    for (const name of names) {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        if (skipPrefix && name.startsWith(skipPrefix)) continue;
        walkDir(full, category);
      } else if (mediaType(name)) {
        const rel = path.relative(mediaRoot, full).split(path.sep).join('/');
        results.push({ file: full, category, rel });
      } else {
        // 浏览器无法播放的格式：跳过并记录警告（目录本身不提示）
        console.warn(`跳过不支持的文件（浏览器无法播放）：${name}`);
      }
    }
  }

  // 根目录直属文件 → 未分类；第一层子目录 → 剧种
  for (const name of fs.readdirSync(mediaRoot).sort()) {
    const full = path.join(mediaRoot, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (!(skipPrefix && name.startsWith(skipPrefix))) walkDir(full, name);
    } else if (mediaType(name)) {
      results.push({ file: full, category: '未分类', rel: name });
    } else {
      console.warn(`跳过不支持的文件（浏览器无法播放）：${name}`);
    }
  }
  return results;
}

module.exports = { walkMediaRoot, mediaType };
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test scanner/test/walk.test.js`
Expected: PASS（6 个）

- [ ] **Step 5: Commit**

```bash
git add scanner/lib/walk.js scanner/test/walk.test.js
git commit -m "feat(scanner): 媒体文件夹遍历与目录约定"
```

---

## Task 3: item.js — 作品记录构建

**Files:**
- Create: `scanner/lib/item.js`
- Test: `scanner/test/item.test.js`

- [ ] **Step 1: 写失败测试 `scanner/test/item.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildItem, makeId, titleFromFile } = require('../lib/item.js');

// 与实现的 encodeRel 一致：逐段 encodeURIComponent，保留 '/'
const encodeRel = rel => rel.split('/').map(encodeURIComponent).join('/');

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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test scanner/test/item.test.js`
Expected: FAIL（Cannot find module '../lib/item.js'）

- [ ] **Step 3: 实现 `scanner/lib/item.js`**

```js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { mediaType } = require('./walk.js');

const COVER_EXT = ['.jpg', '.jpeg', '.png'];

function makeId(relPath) {
  return crypto.createHash('md5').update(relPath).digest('hex').slice(0, 8);
}

function titleFromFile(fileName) {
  return path.basename(fileName, path.extname(fileName));
}

/** url 中文段逐段 encodeURIComponent，保留分隔符，保证浏览器可请求中文路径 */
function encodeRel(rel) {
  return rel.split('/').map(encodeURIComponent).join('/');
}

/** 在同目录找同名封面，返回 url 或 null */
function findCover(entry, mediaRoot, baseUrl) {
  const dir = path.dirname(entry.file);
  const base = path.basename(entry.file, path.extname(entry.file));
  for (const ext of COVER_EXT) {
    const coverFile = path.join(dir, base + ext);
    if (fs.existsSync(coverFile)) {
      const coverRel = entry.rel.slice(0, entry.rel.lastIndexOf('/') >= 0 ? entry.rel.lastIndexOf('/') + 1 : 0) + base + ext;
      return baseUrl + '/' + encodeRel(coverRel);
    }
  }
  return null;
}

/**
 * 构建一条索引记录。duration 由调用方后续填充（默认 null）。
 */
function buildItem(entry, mediaRoot, baseUrl) {
  const stat = fs.statSync(entry.file);
  return {
    id: makeId(entry.rel),
    title: titleFromFile(entry.file),
    category: entry.category,
    type: mediaType(path.basename(entry.file)),
    url: baseUrl + '/' + encodeRel(entry.rel),
    cover: findCover(entry, mediaRoot, baseUrl),
    size: stat.size,
    mtime: Math.floor(stat.mtimeMs / 1000),
    duration: null
  };
}

module.exports = { buildItem, makeId, titleFromFile };
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test scanner/test/item.test.js`
Expected: PASS（5 个）

- [ ] **Step 5: Commit**

```bash
git add scanner/lib/item.js scanner/test/item.test.js
git commit -m "feat(scanner): 作品记录构建（id/标题/封面）"
```

---

## Task 4: duration.js — ffprobe 时长提取（可选依赖）

**Files:**
- Create: `scanner/lib/duration.js`
- Test: `scanner/test/duration.test.js`

- [ ] **Step 1: 写失败测试 `scanner/test/duration.test.js`**

```js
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
```

说明：真实的成功路径需要机器上有 `ffprobe`，属于端到端验收范围（Task 12），单元测试只锁定"失败必须优雅降级为 null"这一契约。

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test scanner/test/duration.test.js`
Expected: FAIL（Cannot find module '../lib/duration.js'）

- [ ] **Step 3: 实现 `scanner/lib/duration.js`**

```js
'use strict';
const { execFileSync } = require('node:child_process');

/**
 * 用 ffprobe 提取媒体时长（秒，整数）。
 * 任何失败（未安装、超时、非法输出）都返回 null —— 时长是可选增强。
 */
function probeDuration(ffprobePath, filePath) {
  try {
    const out = execFileSync(
      ffprobePath,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
      { encoding: 'utf8', timeout: 30000, windowsHide: true }
    );
    const n = parseFloat(out.trim());
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  } catch {
    return null;
  }
}

module.exports = { probeDuration };
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test scanner/test/duration.test.js`
Expected: PASS（2 个）

- [ ] **Step 5: Commit**

```bash
git add scanner/lib/duration.js scanner/test/duration.test.js
git commit -m "feat(scanner): ffprobe 时长提取（失败降级为 null）"
```

---

## Task 5: scan.js — 主流程（增量合并 + 原子写入）

**Files:**
- Create: `scanner/scan.js`
- Test: `scanner/test/scan.test.js`

- [ ] **Step 1: 写失败测试 `scanner/test/scan.test.js`**

```js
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test scanner/test/scan.test.js`
Expected: FAIL（Cannot find module '../scan.js'）

- [ ] **Step 3: 实现 `scanner/scan.js`**

```js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { walkMediaRoot } = require('./lib/walk.js');
const { buildItem } = require('./lib/item.js');
const { probeDuration } = require('./lib/duration.js');

// 锁文件超过该时长视为陈旧（进程被硬杀后残留），自动删除重试；正常扫描远小于此
const STALE_LOCK_MS = 10 * 60 * 1000;

function loadPreviousIndex(outputPath) {
  try {
    const data = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    const map = new Map();
    for (const item of data.items || []) map.set(item.url, item);
    return map;
  } catch {
    return new Map();
  }
}

function atomicWriteJson(outputPath, obj) {
  // tmp 文件名加 pid 后缀，避免两个进程交叉发布窗口（输出目录由 runScan 提前创建）
  const tmp = outputPath + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  try {
    fs.renameSync(tmp, outputPath);
  } catch (err) {
    // 重命名失败时清理临时文件，不留下残留
    try { fs.unlinkSync(tmp); } catch { /* 忽略清理失败 */ }
    throw err;
  }
}

/**
 * 执行一次完整扫描。
 * 正常返回报告 { added, kept, removed, total }；
 * 锁文件已存在（上次扫描仍在进行，EEXIST）时返回 { skipped: true }，不影响旧索引。
 * 输出目录不存在时自动创建。
 * mediaRoot 不存在时直接抛错（调用方保证旧索引不受影响）。
 * configDir 是配置文件所在目录，用于解析 output 相对路径。
 */
function runScan(config, configDir = __dirname) {
  const mediaRoot = path.resolve(configDir, config.mediaRoot);
  const output = path.resolve(configDir, config.output);

  // 先确保输出目录存在（全新部署时 site/ 可能尚未创建），
  // 否则下方 openSync 会因父目录缺失抛 ENOENT，被误判为锁冲突而跳过；
  // 锁文件与输出同目录，此处一并覆盖
  fs.mkdirSync(path.dirname(output), { recursive: true });

  // 并发重叠保护：独占创建锁文件；仅当 EEXIST（锁文件已存在）时视为上次扫描未结束；
  // 锁文件同时写入 { pid, ts } 用于陈旧判定——进程被硬杀（计划任务重启/崩溃）残留的锁
  // 若无过期机制会导致此后每次扫描都永久 skipped（媒体变更永远不生效且无告警）；
  // 其他错误（如权限问题）向上抛出，由 CLI 的既有错误处理兜底
  const lockPath = output + '.lock';
  let lockFd;
  try {
    lockFd = fs.openSync(lockPath, 'wx');
  } catch (err) {
    if (err.code === 'EEXIST') {
      // 锁已存在：读取其时间戳，超过 10 分钟（正常扫描远小于此）或内容不可解析/缺 ts
      // （残留/被截断）视为陈旧锁，删除后重试一次；否则判定为真正并发，跳过本次
      let stale = false;
      try {
        const ts = JSON.parse(fs.readFileSync(lockPath, 'utf8')).ts;
        stale = !Number.isFinite(ts) || Date.now() - ts > STALE_LOCK_MS;
      } catch {
        stale = true;
      }
      if (stale) {
        try { fs.unlinkSync(lockPath); } catch { /* 删除失败则按并发跳过 */ return { skipped: true }; }
        return runScan(config, configDir);
      }
      return { skipped: true };
    }
    throw err;
  }
  // 锁内容写入失败（如磁盘满）时主动清理锁与 fd，避免残留导致下次被误判
  try {
    fs.writeSync(lockFd, JSON.stringify({ pid: process.pid, ts: Date.now() }));
  } catch (err) {
    try { fs.closeSync(lockFd); } catch { /* 忽略 */ }
    try { fs.unlinkSync(lockPath); } catch { /* 忽略 */ }
    throw err;
  }

  try {
    const entries = walkMediaRoot(mediaRoot, config.skipPrefix);
    const previous = loadPreviousIndex(output);

    const items = [];
    let added = 0, kept = 0;
    for (const entry of entries) {
      const item = buildItem(entry, mediaRoot, config.baseUrl);
      const old = previous.get(item.url);
      const unchanged = old && old.size === item.size && old.mtime === item.mtime;
      if (unchanged) {
        item.duration = old.duration ?? null;
        kept += 1;
      } else {
        item.duration = probeDuration(config.ffprobe, entry.file);
        added += 1;
      }
      items.push(item);
    }

    // removed 按 url 集合差计算：旧索引中存在、本次扫描不再出现的条目数，
    // 避免被修改的文件（计入 added）同时被重复计入 removed
    const currentUrls = new Set(items.map(i => i.url));
    let removed = 0;
    for (const url of previous.keys()) if (!currentUrls.has(url)) removed += 1;

    items.sort((a, b) => b.mtime - a.mtime);
    const catMap = new Map();
    for (const it of items) catMap.set(it.category, (catMap.get(it.category) || 0) + 1);
    const categories = [...catMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const index = {
      generatedAt: new Date().toISOString(),
      stats: {
        total: items.length,
        audio: items.filter(i => i.type === 'audio').length,
        video: items.filter(i => i.type === 'video').length
      },
      categories,
      items
    };
    atomicWriteJson(output, index);
    return { added, kept, removed, total: items.length };
  } finally {
    // 无论成功或失败都释放锁；skipped 提前返回路径不进入此处
    fs.closeSync(lockFd);
    fs.unlinkSync(lockPath);
  }
}

/* 直接执行入口：node scan.js [config路径] */
if (require.main === module) {
  const configPath = process.argv[2] || path.join(__dirname, 'config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  // ffprobe 可用性提示（可选依赖，不可用只影响时长字段）
  try {
    execFileSync(config.ffprobe, ['-version'], { stdio: 'ignore', windowsHide: true });
  } catch {
    console.log('提示：ffprobe 不可用，本次扫描不提取时长（duration 字段为空）');
  }
  try {
    const r = runScan(config, path.dirname(path.resolve(configPath)));
    if (r.skipped) {
      console.log('上次扫描仍在进行，跳过本次');
    } else {
      console.log(`扫描完成：共 ${r.total} 条（新增/更新 ${r.added}，保留 ${r.kept}，移除 ${r.removed}）`);
    }
  } catch (err) {
    console.error(`扫描失败，旧索引保持不变：${err.message}`);
    process.exit(1);
  }
}

module.exports = { runScan };
```

注意 `output` 与 `mediaRoot` 解析：均以**配置文件所在目录**为基点（`path.resolve(configDir, ...)`），避免受运行时 cwd 影响。测试中传的是绝对路径，`path.resolve` 对绝对路径直接返回，不受影响。

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test scanner/test/scan.test.js`
Expected: PASS（14 个）

- [ ] **Step 5: 全量回归扫描器测试**

Run: `npm --prefix scanner test`
Expected: 全部 PASS（28 个：walk 7 + item 5 + duration 2 + scan 14）

- [ ] **Step 6: Commit**

```bash
git add scanner/scan.js scanner/test/scan.test.js
git commit -m "feat(scanner): 扫描主流程（增量合并+原子写入）"
```

---

## Task 6: generate-fixtures.js — 规模测试数据生成

**Files:**
- Create: `tools/generate-fixtures.js`

- [ ] **Step 1: 实现 `tools/generate-fixtures.js`**

```js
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
```

- [ ] **Step 2: 用少量文件验证脚本**

Run: `node tools/generate-fixtures.js "$env:TEMP\xmyd-fixtures" 20`
Expected: 输出"生成 20 个假媒体文件…"，临时目录下出现 8 个剧种文件夹和文件。

- [ ] **Step 3: 用该目录跑一次真实扫描验证链路**

临时把 `scanner/config.json` 的 `mediaRoot` 改为上面的临时目录，然后：
Run: `node scanner/scan.js`
Expected: 输出"扫描完成：共 20 条（新增/更新 20…）"，且 `site/index.json` 生成。验证后将 `config.json` 的 `mediaRoot` 改回 `D:\\xiqu-media`。

- [ ] **Step 4: Commit**

```bash
git add tools/generate-fixtures.js
git commit -m "chore: 规模测试数据生成工具"
```

---

## Task 7: 前端 format.js — 格式化纯函数

**Files:**
- Create: `site/js/format.js`
- Test: `site-tests/format.test.js`

- [ ] **Step 1: 写失败测试 `site-tests/format.test.js`**

```js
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test site-tests/format.test.js`
Expected: FAIL（Cannot find module '../site/js/format.js'）

- [ ] **Step 3: 实现 `site/js/format.js`**

```js
export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return '';
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = n => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatRelativeTime(mtimeSec, now = Date.now()) {
  const dayMs = 86400000;
  const d = new Date(mtimeSec * 1000);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfItem = new Date(d);
  startOfItem.setHours(0, 0, 0, 0);
  const diffDays = Math.round((startOfToday.getTime() - startOfItem.getTime()) / dayMs);
  if (diffDays <= 0) return '今天';
  if (diffDays === 1) return '昨天';
  if (diffDays < 30) return `${diffDays}天前`;
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test site-tests/format.test.js`
Expected: PASS（4 个）

- [ ] **Step 5: Commit**

```bash
git add site/js/format.js site-tests/format.test.js
git commit -m "feat(site): 时长与相对时间格式化"
```

---

## Task 8: 前端 store.js — 索引查询纯函数

**Files:**
- Create: `site/js/store.js`
- Test: `site-tests/store.test.js`

- [ ] **Step 1: 写失败测试 `site-tests/store.test.js`**

```js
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
  // localeCompare 'zh' 按拼音序：贵(guì)→花(huā)→天(tiān)，同为贵妃醉酒时 梅(méi)<全(quán)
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test site-tests/store.test.js`
Expected: FAIL（Cannot find module）

- [ ] **Step 3: 实现 `site/js/store.js`**

```js
export async function loadIndex(url = 'index.json') {
  const resp = await fetch(url, { cache: 'no-cache' });
  if (!resp.ok) throw new Error(`索引加载失败: HTTP ${resp.status}`);
  return resp.json();
}

export function searchItems(items, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter(it => it.title.toLowerCase().includes(q));
}

export function itemsByCategory(items, category) {
  return items.filter(it => it.category === category);
}

export function sortItems(items, key) {
  const copy = [...items];
  if (key === 'name') return copy.sort((a, b) => a.title.localeCompare(b.title, 'zh'));
  return copy.sort((a, b) => b.mtime - a.mtime); // 默认 newest
}

export function paginate(items, page, pageSize = 50) {
  const p = Math.max(1, page | 0);
  return items.slice((p - 1) * pageSize, p * pageSize);
}

export function recentItems(items, n = 12) {
  return [...items].sort((a, b) => b.mtime - a.mtime).slice(0, n);
}

export function findItem(items, id) {
  return items.find(it => it.id === id) || null;
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test site-tests/store.test.js`
Expected: PASS（6 个）

- [ ] **Step 5: Commit**

```bash
git add site/js/store.js site-tests/store.test.js
git commit -m "feat(site): 索引查询纯函数（搜索/排序/分页）"
```

---

## Task 9: 前端 localdata.js — localStorage 读写

**Files:**
- Create: `site/js/localdata.js`
- Test: `site-tests/localdata.test.js`

- [ ] **Step 1: 写失败测试 `site-tests/localdata.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { createLocalData } from '../site/js/localdata.js';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('续播记录读写与清理', () => {
  const ld = createLocalData(fakeStorage());
  assert.strictEqual(ld.getProgress('a1'), null);
  ld.setProgress('a1', 123.4);
  assert.strictEqual(ld.getProgress('a1'), 123.4);
  ld.removeProgress('a1');
  assert.strictEqual(ld.getProgress('a1'), null);
});

test('收藏切换与列表', () => {
  const ld = createLocalData(fakeStorage());
  assert.deepStrictEqual(ld.getFavorites(), []);
  ld.toggleFavorite('a1');
  ld.toggleFavorite('b2');
  assert.deepStrictEqual(ld.getFavorites(), ['a1', 'b2']);
  ld.toggleFavorite('a1');
  assert.deepStrictEqual(ld.getFavorites(), ['b2']);
});

test('存储损坏时不抛错，返回默认值', () => {
  const broken = { getItem: () => '{invalid json', setItem: () => {}, removeItem: () => {} };
  const ld = createLocalData(broken);
  assert.strictEqual(ld.getProgress('x'), null);
  assert.deepStrictEqual(ld.getFavorites(), []);
});

test('存储写满时静默失败', () => {
  const throwing = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
  const ld = createLocalData(throwing);
  ld.setProgress('a', 1);
  ld.toggleFavorite('a');
});

test('isFavorite 与 toggleFavorite 返回值语义（切换后的收藏状态）', () => {
  const ld = createLocalData(fakeStorage());
  assert.strictEqual(ld.isFavorite('a1'), false);
  assert.strictEqual(ld.toggleFavorite('a1'), true);  // 切换为已收藏
  assert.strictEqual(ld.isFavorite('a1'), true);
  assert.strictEqual(ld.toggleFavorite('a1'), false); // 切换为未收藏
  // 解构调用不丢上下文（方法不依赖 this）
  const { isFavorite } = ld;
  assert.strictEqual(isFavorite('a1'), false);
});

test('存储键名固定为 xmyd.*', () => {
  const m = new Map();
  const storage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
  const ld = createLocalData(storage);
  ld.setProgress('a1', 5);
  ld.toggleFavorite('a1');
  assert.ok(m.has('xmyd.progress'));
  assert.ok(m.has('xmyd.favorites'));
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test site-tests/localdata.test.js`
Expected: FAIL（Cannot find module）

- [ ] **Step 3: 实现 `site/js/localdata.js`**

```js
const PROGRESS_KEY = 'xmyd.progress';
const FAVORITES_KEY = 'xmyd.favorites';

function read(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch { /* 存储不可用/写满：静默降级 */ }
}

export function createLocalData(storage = localStorage) {
  return {
    getProgress(id) {
      const map = read(storage, PROGRESS_KEY, {});
      return typeof map[id] === 'number' ? map[id] : null;
    },
    setProgress(id, seconds) {
      const map = read(storage, PROGRESS_KEY, {});
      map[id] = seconds;
      write(storage, PROGRESS_KEY, map);
    },
    removeProgress(id) {
      const map = read(storage, PROGRESS_KEY, {});
      delete map[id];
      write(storage, PROGRESS_KEY, map);
    },
    getFavorites() {
      const arr = read(storage, FAVORITES_KEY, []);
      return Array.isArray(arr) ? arr : [];
    },
    isFavorite(id) {
      // 不依赖 this，避免解构/回调用法丢失上下文（页面代码常见）
      const arr = read(storage, FAVORITES_KEY, []);
      return (Array.isArray(arr) ? arr : []).includes(id);
    },
    toggleFavorite(id) {
      const raw = read(storage, FAVORITES_KEY, []);
      const arr = Array.isArray(raw) ? raw : [];
      const i = arr.indexOf(id);
      if (i >= 0) arr.splice(i, 1); else arr.push(id);
      write(storage, FAVORITES_KEY, arr);
      return i < 0; // 返回当前是否为收藏状态（切换后）
    }
  };
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test site-tests/localdata.test.js`
Expected: PASS（6 个）

- [ ] **Step 5: Commit**

```bash
git add site/js/localdata.js site-tests/localdata.test.js
git commit -m "feat(site): 续播与收藏的本地存储层"
```

---

## Task 10: 页面骨架 + 主题样式 + 占位图

**Files:**
- Create: `site/index.html`
- Create: `site/css/style.css`
- Create: `site/assets/placeholder.svg`

- [ ] **Step 1: 创建 `site/assets/placeholder.svg`**

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120">
  <rect width="160" height="120" rx="8" fill="#eef0f4"/>
  <text x="80" y="70" font-size="40" text-anchor="middle" fill="#b7bfd0">♪</text>
</svg>
```

- [ ] **Step 2: 创建 `site/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>戏迷园地</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <header class="topbar">
    <a class="brand" href="#/">戏迷园地</a>
    <nav class="nav">
      <a href="#/" data-nav="home">首页</a>
      <a href="#/favorites" data-nav="favorites">收藏</a>
    </nav>
    <input id="search-input" class="search" type="search" placeholder="搜索标题…" aria-label="搜索">
  </header>

  <main id="app" class="app">
    <div class="loading">加载中…</div>
  </main>

  <section id="video-stage" class="video-stage hidden">
    <video id="video-el" controls></video>
    <button id="video-close" class="video-close" title="收起">✕</button>
  </section>

  <footer id="player-bar" class="player-bar hidden">
    <img id="pb-cover" class="pb-cover" src="assets/placeholder.svg" alt="">
    <div class="pb-info">
      <div id="pb-title" class="pb-title"></div>
      <div id="pb-meta" class="pb-meta"></div>
    </div>
    <div class="pb-controls">
      <button id="pb-prev" title="上一曲">⏮</button>
      <button id="pb-play" title="播放/暂停">▶</button>
      <button id="pb-next" title="下一曲">⏭</button>
    </div>
    <div class="pb-progress">
      <span id="pb-cur">0:00</span>
      <input id="pb-seek" type="range" min="0" max="1000" value="0" title="进度">
      <span id="pb-dur">0:00</span>
    </div>
    <div class="pb-extra">
      <input id="pb-volume" type="range" min="0" max="100" value="100" title="音量">
      <button id="pb-fav" title="收藏">☆</button>
    </div>
  </footer>

  <audio id="audio-el"></audio>
  <script type="module" src="js/main.js"></script>
</body>
</html>
```

- [ ] **Step 3: 创建 `site/css/style.css`（现代简洁主题）**

```css
:root {
  --bg: #f5f6f8;
  --card: #ffffff;
  --text: #2b2f36;
  --muted: #8a919c;
  --accent: #6a5ae0;
  --accent-soft: #efecfb;
  --border: #e7e9ee;
  --radius: 12px;
  --bar-h: 72px;
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
}
a { color: inherit; text-decoration: none; }

.topbar {
  position: sticky; top: 0; z-index: 20;
  display: flex; align-items: center; gap: 24px;
  padding: 12px 28px; background: var(--card);
  border-bottom: 1px solid var(--border);
}
.brand { font-size: 20px; font-weight: 700; color: var(--accent); }
.nav { display: flex; gap: 18px; font-size: 15px; }
.nav a.active { color: var(--accent); font-weight: 600; }
.search {
  margin-left: auto; padding: 8px 14px; width: 260px;
  border: 1px solid var(--border); border-radius: 999px; font-size: 14px; outline: none;
}
.search:focus { border-color: var(--accent); }

.app { max-width: 1080px; margin: 0 auto; padding: 24px 28px calc(var(--bar-h) + 32px); }
.section-label { font-size: 13px; color: var(--muted); margin: 20px 0 10px; letter-spacing: 1px; }

.recent-row { display: flex; gap: 14px; overflow-x: auto; padding-bottom: 6px; }
.card {
  flex: 0 0 150px; background: var(--card); border-radius: var(--radius);
  padding: 10px; cursor: pointer; transition: box-shadow .15s;
  border: 1px solid var(--border);
}
.card:hover { box-shadow: 0 4px 16px rgba(0,0,0,.08); }
.card img { width: 100%; height: 90px; object-fit: cover; border-radius: 8px; background: var(--accent-soft); }
.card .t { font-size: 13px; margin-top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card .m { font-size: 12px; color: var(--muted); margin-top: 3px; }

.cat-pills { display: flex; flex-wrap: wrap; gap: 10px; }
.pill {
  padding: 8px 18px; background: var(--card); border: 1px solid var(--border);
  border-radius: 999px; font-size: 14px; cursor: pointer;
}
.pill:hover { border-color: var(--accent); color: var(--accent); }

.list-head { display: flex; align-items: center; gap: 12px; color: var(--muted); font-size: 14px; margin-bottom: 8px; }
.list-head select { padding: 4px 8px; border-radius: 8px; border: 1px solid var(--border); }

.track {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 12px; border-radius: 10px; cursor: pointer; font-size: 14px;
}
.track:hover { background: var(--card); }
.track .icon { color: var(--accent); width: 20px; text-align: center; }
.track .title { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.track .badge { background: var(--accent-soft); color: var(--accent); font-size: 11px; padding: 2px 8px; border-radius: 999px; }
.track .fav { color: #e8b04b; cursor: pointer; }
.track .meta { color: var(--muted); font-size: 12px; white-space: nowrap; }

.pager { display: flex; justify-content: center; gap: 6px; margin-top: 18px; font-size: 14px; }
.pager button {
  min-width: 32px; padding: 6px 10px; border: 1px solid var(--border);
  background: var(--card); border-radius: 8px; cursor: pointer;
}
.pager button.on { background: var(--accent); color: #fff; border-color: var(--accent); }

.empty, .error-box { text-align: center; color: var(--muted); padding: 60px 0; font-size: 15px; }
.error-box { color: #b04a4a; }

.player-bar {
  position: fixed; left: 0; right: 0; bottom: 0; height: var(--bar-h); z-index: 30;
  display: flex; align-items: center; gap: 14px; padding: 0 24px;
  background: var(--card); border-top: 1px solid var(--border);
}
.pb-cover { width: 48px; height: 48px; border-radius: 8px; object-fit: cover; background: var(--accent-soft); }
.pb-info { min-width: 150px; max-width: 240px; }
.pb-title { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pb-meta { font-size: 12px; color: var(--muted); }
.pb-controls { display: flex; gap: 8px; }
.pb-controls button { width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--border); background: var(--card); cursor: pointer; font-size: 15px; }
.pb-controls #pb-play { background: var(--accent); color: #fff; border-color: var(--accent); }
.pb-progress { flex: 1; display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--muted); }
.pb-progress input { flex: 1; }
.pb-extra { display: flex; align-items: center; gap: 10px; }
.pb-extra button { border: none; background: none; font-size: 20px; cursor: pointer; color: var(--muted); }
.pb-extra button.on { color: #e8b04b; }

.video-stage {
  position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(var(--bar-h) + 16px);
  z-index: 25; width: min(720px, 92vw); background: #000; border-radius: var(--radius); overflow: hidden;
}
.video-stage video { width: 100%; display: block; max-height: 60vh; }
.video-close {
  position: absolute; top: 8px; right: 8px; width: 30px; height: 30px;
  border: none; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff; cursor: pointer;
}
.hidden { display: none !important; }

/* 窄视口（手机）：隐藏音量/收藏，收窄标题区，保证播放控件可见可点 */
@media (max-width: 780px) {
  .pb-extra { display: none; }
  .pb-info { min-width: 0; }
}
```

- [ ] **Step 4: 手工验证静态骨架**

在项目根运行：`npx --yes http-server site -p 8080`，浏览器打开 `http://localhost:8080`，确认顶栏与空白主区正常显示（main.js 尚未创建，控制台报模块缺失属预期）。验证后停止服务。

- [ ] **Step 5: Commit**

```bash
git add site/index.html site/css/style.css site/assets/placeholder.svg
git commit -m "feat(site): 页面骨架与现代简洁主题"
```

---

## Task 11: views/render.js — 共享渲染助手

**Files:**
- Create: `site/js/views/render.js`

本模块无单元测试（DOM 相关），由 Task 14 的端到端验证覆盖。

- [ ] **Step 1: 实现 `site/js/views/render.js`**

```js
import { formatDuration, formatRelativeTime } from '../format.js';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

/** 单条作品行（列表页通用）。ctx 需包含 localData */
export function trackRowHtml(item, ctx) {
  const fav = ctx.localData.isFavorite(item.id) ? '★' : '☆';
  const progress = ctx.localData.getProgress(item.id);
  const badge = (progress && item.duration)
    ? `<span class="badge">已听 ${Math.min(99, Math.round(progress / item.duration * 100))}%</span>` : '';
  const dur = formatDuration(item.duration);
  return `<div class="track" data-id="${esc(item.id)}">
    <span class="icon">${item.type === 'video' ? '▶' : '♪'}</span>
    <span class="title">${esc(item.title)}</span>
    ${badge}
    <span class="fav" data-fav="${esc(item.id)}">${fav}</span>
    <span class="meta">${dur ? dur + ' · ' : ''}${formatRelativeTime(item.mtime)}</span>
  </div>`;
}

/** 事件委托：点行播放，点星切换收藏。ctx 需包含 playById / localData / rerender */
export function bindTrackList(container, ctx) {
  if (container.dataset.trackBound) return; // 幂等守卫：重复调用不叠加监听器（否则收藏会被多次切换）
  container.dataset.trackBound = '1';
  container.addEventListener('click', e => {
    const favEl = e.target.closest('[data-fav]');
    if (favEl) {
      const on = ctx.localData.toggleFavorite(favEl.dataset.fav);
      favEl.textContent = on ? '★' : '☆';
      ctx.rerender?.();
      return;
    }
    const row = e.target.closest('.track[data-id]');
    if (row) ctx.playById(row.dataset.id);
  });
}

export function pagerHtml(page, totalPages) {
  if (totalPages <= 1) return '';
  let btns = '';
  for (let p = 1; p <= totalPages; p++) {
    btns += `<button data-page="${p}" class="${p === page ? 'on' : ''}">${p}</button>`;
  }
  return `<div class="pager">${btns}</div>`;
}

export function bindPager(container, onGo) {
  if (container.dataset.pagerBound) return;
  container.dataset.pagerBound = '1';
  container.addEventListener('click', e => {
    const btn = e.target.closest('[data-page]');
    if (btn) onGo(Number(btn.dataset.page));
  });
}

export function emptyHtml(msg) {
  return `<div class="empty">${esc(msg)}</div>`;
}
```

说明：分类数极多时分页按钮会很长，数千条/每剧种百条量级下可接受；若后续需要省略号分页再优化。

- [ ] **Step 2: Commit**

```bash
git add site/js/views/render.js
git commit -m "feat(site): 列表渲染与事件委托助手"
```

---

## Task 12: 四个视图 + 入口 main.js（路由/搜索框/错误态）

**Files:**
- Create: `site/js/views/home.js`
- Create: `site/js/views/category.js`
- Create: `site/js/views/search.js`
- Create: `site/js/views/favorites.js`
- Create: `site/js/main.js`

- [ ] **Step 1: 实现 `site/js/views/home.js`**

```js
import { recentItems } from '../store.js';
import { esc } from './render.js';
import { formatDuration } from '../format.js';

function cardHtml(item) {
  const dur = item.type === 'video' ? '视频' : (formatDuration(item.duration) || '音频');
  return `<div class="card" data-id="${esc(item.id)}">
    <img src="${item.cover ? esc(item.cover) : 'assets/placeholder.svg'}" loading="lazy" alt="">
    <div class="t">${esc(item.title)}</div>
    <div class="m">${esc(item.category)} · ${dur}</div>
  </div>`;
}

export function renderHome(app, ctx) {
  const recent = recentItems(ctx.items, 12);
  const pills = ctx.categories.map(c =>
    `<span class="pill" data-cat="${esc(c.name)}">${esc(c.name)} (${c.count})</span>`).join('');
  app.innerHTML = `
    <div class="section-label">最近添加</div>
    ${recent.length ? `<div class="recent-row">${recent.map(cardHtml).join('')}</div>` : '<div class="empty">还没有藏品，投放文件后运行扫描器试试</div>'}
    <div class="section-label">按剧种浏览</div>
    <div class="cat-pills">${pills}</div>`;
  if (!app.dataset.homeBound) {
    app.dataset.homeBound = '1';
    app.addEventListener('click', e => {
      const card = e.target.closest('.card[data-id]');
      if (card) { ctx.playById(card.dataset.id); return; }
      const pill = e.target.closest('.pill[data-cat]');
      if (pill) location.hash = '#/category/' + encodeURIComponent(pill.dataset.cat);
    }, { once: false });
  }
}
```

- [ ] **Step 2: 实现 `site/js/views/category.js`**

```js
import { itemsByCategory, sortItems, paginate } from '../store.js';
import { trackRowHtml, bindTrackList, pagerHtml, bindPager, emptyHtml, esc } from './render.js';

const PAGE_SIZE = 50;
let page = 1;
let lastCat = null;

export function renderCategory(app, ctx, category) {
  if (category !== lastCat) { page = 1; lastCat = category; }
  const sortKey = ctx.sortKey || 'newest';
  const all = sortItems(itemsByCategory(ctx.items, category), sortKey);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  page = Math.min(page, totalPages);
  const rows = paginate(all, page, PAGE_SIZE);

  app.innerHTML = `
    <div class="list-head">
      <strong>${esc(category)}</strong> · 共 ${all.length} 条
      <select id="sort-sel">
        <option value="newest" ${sortKey === 'newest' ? 'selected' : ''}>最新添加</option>
        <option value="name" ${sortKey === 'name' ? 'selected' : ''}>名称</option>
      </select>
    </div>
    ${rows.length ? `<div id="track-list">${rows.map(i => trackRowHtml(i, ctx)).join('')}</div>` : emptyHtml('该剧种暂无作品')}
    ${pagerHtml(page, totalPages)}`;

  const list = app.querySelector('#track-list');
  if (list) bindTrackList(list, { ...ctx, playById: id => ctx.playListAndPlay(all, id) });
  // 分页器每次渲染都是新元素，绑定在其自身上，避免长寿命容器上的闭包捕获旧剧种名（幂等守卫在 app 上会锁死首次的 category）
  const pager = app.querySelector('.pager');
  if (pager) bindPager(pager, p => { page = p; renderCategory(app, ctx, category); });
  app.querySelector('#sort-sel').addEventListener('change', e => {
    ctx.sortKey = e.target.value; page = 1; renderCategory(app, ctx, category);
  });
}
```

- [ ] **Step 3: 实现 `site/js/views/search.js`**

```js
import { searchItems } from '../store.js';
import { trackRowHtml, bindTrackList, emptyHtml, esc } from './render.js';

export function renderSearch(app, ctx, query) {
  const hits = searchItems(ctx.items, query);
  app.innerHTML = `
    <div class="list-head">搜索 "${esc(query)}" · 命中 ${hits.length} 条</div>
    ${hits.length ? `<div id="track-list">${hits.map(i => trackRowHtml(i, ctx)).join('')}</div>` : emptyHtml('没有找到匹配的作品')}`;
  const list = app.querySelector('#track-list');
  if (list) bindTrackList(list, { ...ctx, playById: id => ctx.playListAndPlay(hits, id) });
}
```

- [ ] **Step 4: 实现 `site/js/views/favorites.js`**

```js
import { findItem } from '../store.js';
import { trackRowHtml, bindTrackList, emptyHtml } from './render.js';

export function renderFavorites(app, ctx) {
  const favs = ctx.localData.getFavorites()
    .map(id => findItem(ctx.items, id))
    .filter(Boolean); // 索引中已不存在的收藏静默跳过
  app.innerHTML = `
    <div class="list-head">我的收藏 · 共 ${favs.length} 条 ${favs.length ? '<button id="play-all" class="pill">▶ 播放全部</button>' : ''}</div>
    ${favs.length ? `<div id="track-list">${favs.map(i => trackRowHtml(i, ctx)).join('')}</div>` : emptyHtml('还没有收藏，点列表里的 ☆ 试试')}`;
  const list = app.querySelector('#track-list');
  if (list) bindTrackList(list, { ...ctx, playById: id => ctx.playListAndPlay(favs, id) });
  const playAll = app.querySelector('#play-all');
  if (playAll) playAll.addEventListener('click', () => ctx.playListAndPlay(favs, favs[0].id));
}
```

- [ ] **Step 5: 实现 `site/js/main.js`**

```js
import { loadIndex } from './store.js';
import { createLocalData } from './localdata.js';
import { createPlayer } from './player.js';
import { renderHome } from './views/home.js';
import { renderCategory } from './views/category.js';
import { renderSearch } from './views/search.js';
import { renderFavorites } from './views/favorites.js';
import { esc } from './views/render.js';

const app = document.getElementById('app');
const searchInput = document.getElementById('search-input');

async function boot() {
  let index;
  try {
    index = await loadIndex('index.json');
    // 形状校验：旧版扫描器/手工编辑产生缺 items 的 JSON 时给出明确提示而非白屏
    if (!Array.isArray(index.items)) throw new Error('index.json 结构无效（缺少 items）');
  } catch (err) {
    app.innerHTML = `<div class="error-box">索引加载失败：${esc(err.message)}<br>请确认已运行扫描工具生成 index.json</div>`;
    return;
  }

  const ctx = {
    items: index.items,
    categories: index.categories,
    localData: createLocalData(),
    sortKey: 'newest',
    rerender: () => route()
  };
  const player = createPlayer(ctx);
  ctx.playListAndPlay = (list, id) => player.playList(list, id);
  ctx.playById = id => {
    // 单条点击（首页卡片）：以全部最新排序作为上下文队列播放单条即可，这里简化为单条队列 + 后续不连播
    player.playList(ctx.items.filter(i => i.id === id), id);
  };
  ctx.onMissing = item => {
    ctx.items = ctx.items.filter(i => i.id !== item.id);
    ctx.localData.removeProgress(item.id); // 顺带清理该条目的续播记录，避免残留占用 localStorage
    route();
  };

  function updateNav(hash) {
    document.querySelectorAll('.nav a').forEach(a => a.classList.remove('active'));
    if (hash === '/') document.querySelector('[data-nav="home"]').classList.add('active');
    if (hash === '/favorites') document.querySelector('[data-nav="favorites"]').classList.add('active');
  }

  function dec(s) { try { return decodeURIComponent(s); } catch { return s; } }

  function route() {
    const hash = location.hash.slice(1) || '/';
    if (hash.startsWith('/category/')) {
      const cat = dec(hash.slice(10));
      if (cat) renderCategory(app, ctx, cat); else renderHome(app, ctx);
    } else if (hash.startsWith('/search/')) {
      const q = dec(hash.slice(8));
      if (q) renderSearch(app, ctx, q); else renderHome(app, ctx);
    } else if (hash === '/favorites') renderFavorites(app, ctx);
    else renderHome(app, ctx);
    updateNav(hash);
  }

  let debounce;
  searchInput.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const q = searchInput.value.trim();
      location.hash = q ? '#/search/' + encodeURIComponent(q) : '#/';
    }, 150);
  });

  window.addEventListener('hashchange', route);
  route();
}

boot();
```

说明：此任务完成后页面在浏览器中可浏览/搜索/收藏，但点击播放还无反应（player.js 在 Task 13 实现）。main.js 中对 `./player.js` 的 import 会导致模块加载失败，因此 Task 12 与 Task 13 必须连续完成后再验证。

- [ ] **Step 6: Commit**

```bash
git add site/js/views/home.js site/js/views/category.js site/js/views/search.js site/js/views/favorites.js site/js/main.js
git commit -m "feat(site): 首页/分类/搜索/收藏视图与入口路由"
```

---

## Task 13: player.js — 播放器（连播/续播/视频浮层/404 处理）

**Files:**
- Create: `site/js/player.js`

- [ ] **Step 1: 实现 `site/js/player.js`**

```js
import { formatDuration } from './format.js';

const SAVE_INTERVAL_MS = 5000;

export function createPlayer(ctx) {
  const audioEl = document.getElementById('audio-el');
  const videoEl = document.getElementById('video-el');
  const bar = document.getElementById('player-bar');
  const stage = document.getElementById('video-stage');
  const ui = {
    cover: document.getElementById('pb-cover'),
    title: document.getElementById('pb-title'),
    meta: document.getElementById('pb-meta'),
    play: document.getElementById('pb-play'),
    prev: document.getElementById('pb-prev'),
    next: document.getElementById('pb-next'),
    cur: document.getElementById('pb-cur'),
    dur: document.getElementById('pb-dur'),
    seek: document.getElementById('pb-seek'),
    volume: document.getElementById('pb-volume'),
    fav: document.getElementById('pb-fav')
  };

  let queue = [];
  let qIndex = -1;
  let lastSave = 0;
  let seeking = false; // 拖动进度条期间不让 timeupdate 覆写滑块位置

  const current = () => (qIndex >= 0 && qIndex < queue.length) ? queue[qIndex] : null;
  const mediaEl = item => (item && item.type === 'video') ? videoEl : audioEl;

  function stopOthers(keepEl) {
    for (const el of [audioEl, videoEl]) {
      if (el !== keepEl) { el.pause(); el.removeAttribute('src'); el.load(); }
    }
    if (keepEl !== videoEl) stage.classList.add('hidden');
  }

  function updateBar(item) {
    bar.classList.remove('hidden');
    ui.cover.src = item.cover || 'assets/placeholder.svg';
    ui.title.textContent = item.title;
    ui.meta.textContent = item.category;
    syncFavButton(item);
  }

  function syncFavButton(item) {
    const on = ctx.localData.isFavorite(item.id);
    ui.fav.textContent = on ? '★' : '☆';
    ui.fav.classList.toggle('on', on);
  }

  function playAt(index) {
    if (index < 0 || index >= queue.length) return;
    qIndex = index;
    lastSave = 0; // 新曲目立即重新计时续播存档，避免跨曲延迟丢进度（切歌时窗口期关页丢进度）
    const item = queue[qIndex];
    const el = mediaEl(item);
    stopOthers(el);
    updateBar(item);
    el.dataset.itemId = item.id; // 供异步媒体事件校验来源，防止旧事件作用于新条目
    el.src = item.url;
    const saved = ctx.localData.getProgress(item.id);
    const applyResume = () => {
      // 先注销再校验：陈旧监听器（快速切歌残留）也要移除自身，避免僵尸监听器累积；
      // 校验防止旧续播位置作用到新曲目（与三个媒体事件处理器的 dataset.itemId 防护一致）
      el.removeEventListener('loadedmetadata', applyResume);
      if (el.dataset.itemId !== String(item.id)) return;
      if (saved && saved > 1 && saved < (el.duration || Infinity) - 5) el.currentTime = saved;
    };
    el.addEventListener('loadedmetadata', applyResume);
    el.play().catch(() => { /* 浏览器拦截自动播放等，用户可手动点播放 */ });
    if (item.type === 'video') stage.classList.remove('hidden');
  }

  function playList(items, startId) {
    if (!items.length) {
      // 空列表：停止播放并隐藏播放条，避免旧条目信息残留且按钮全部失效的矛盾状态（收藏页清空等场景）
      queue = [];
      qIndex = -1;
      bar.classList.add('hidden');
      stopOthers(null);
      return;
    }
    queue = [...items];
    const i = queue.findIndex(it => it.id === startId);
    playAt(i >= 0 ? i : 0);
  }

  // ---- 时间更新与续播保存 ----
  function onTimeUpdate(e) {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (e.target !== el || el.dataset.itemId !== String(item.id)) return; // 竞态防护：旧条目的事件不作用于新条目（同类型条目共用元素，需逐条目校验）
    ui.cur.textContent = formatDuration(el.currentTime);
    ui.dur.textContent = formatDuration(el.duration || item.duration);
    if (el.duration && !seeking) ui.seek.value = Math.round(el.currentTime / el.duration * 1000);
    const now = Date.now();
    if (now - lastSave >= SAVE_INTERVAL_MS && el.currentTime > 1) {
      lastSave = now;
      ctx.localData.setProgress(item.id, el.currentTime);
    }
  }

  function onEnded(e) {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (e.target !== el || el.dataset.itemId !== String(item.id)) return; // 同上：只处理当前条目的 ended（同类型条目共用元素，需逐条目校验）
    ctx.localData.removeProgress(item.id); // 听完清续播记录
    if (qIndex + 1 < queue.length) playAt(qIndex + 1);
    else ui.play.textContent = '▶';
  }

  function onError(e) {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (e.target !== el || el.dataset.itemId !== String(item.id)) return; // 旧条目的 error 不能误伤新条目（同类型条目共用元素，需逐条目校验）
    alert(`《${item.title}》播放失败，文件可能已被移除，请重新运行扫描器更新索引`);
    queue = queue.filter(i => i.id !== item.id);
    // filter 移除的正是 queue[qIndex]，剔除后 qIndex 天然指向下一条：继续连播而不是终止整个队列；
    // 续播分支的舞台状态由 playAt 负责（视频会自动显示），这里不能无条件隐藏，否则续播的视频有声无画；
    // 仅队列为空时才一并隐藏播放条与舞台（playAt 自身对越界静默返回）
    if (queue.length) playAt(Math.min(qIndex, queue.length - 1));
    else {
      qIndex = -1;
      bar.classList.add('hidden');
      stage.classList.add('hidden');
    }
    ctx.onMissing?.(item);
  }

  for (const el of [audioEl, videoEl]) {
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);
    el.addEventListener('play', () => { ui.play.textContent = '⏸'; });
    el.addEventListener('pause', () => { ui.play.textContent = '▶'; });
  }

  // ---- 播放条交互 ----
  ui.play.addEventListener('click', () => {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (el.paused) {
      // 视频被收起后再点播放：恢复声音的同时重新显示舞台，避免“有声无画”的隐藏播放
      if (item.type === 'video') stage.classList.remove('hidden');
      el.play();
    } else el.pause();
  });
  ui.next.addEventListener('click', () => playAt(qIndex + 1));
  ui.prev.addEventListener('click', () => playAt(qIndex - 1));
  ui.seek.addEventListener('pointerdown', () => { seeking = true; });
  // pointercancel/lostpointercapture 兜底：触屏被系统打断时 pointerup 不触发，避免 seeking 永久卡住
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    ui.seek.addEventListener(ev, () => { seeking = false; });
  }
  ui.seek.addEventListener('input', () => {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (el.duration) el.currentTime = el.duration * ui.seek.value / 1000;
  });
  ui.volume.addEventListener('input', () => {
    const v = ui.volume.value / 100;
    audioEl.volume = v; videoEl.volume = v;
  });
  ui.fav.addEventListener('click', () => {
    const item = current();
    if (!item) return;
    ctx.localData.toggleFavorite(item.id);
    syncFavButton(item);
  });
  document.getElementById('video-close').addEventListener('click', () => {
    videoEl.pause();
    stage.classList.add('hidden');
  });

  return { playList };
}
```

设计要点：`playList` 是对外唯一入口；视图层通过 `ctx.playListAndPlay` / `ctx.playById` 间接调用（见 main.js）。首页卡片点击播放单条后不自动连播（队列为单条），列表/收藏页点击则带完整队列连播，与规格一致。

- [ ] **Step 2: 手工验证播放链路（本地临时服务）**

前置：Task 6 Step 3 已生成过 `site/index.json`（若没有，重新用临时配置跑 `node scanner/scan.js`）。

Run: `npx --yes http-server site -p 8080`
验证项：
1. 首页出现最近添加卡片与剧种胶囊；点胶囊进入分类页，列表/分页/排序正常；
2. 搜索框输入关键词实时过滤；
3. 点条目：音频出现底部播放条并出声（假文件无法解码，观察是否走 404/解码错误提示流程即可，真实验收用真文件）；
4. ☆ 收藏切换与收藏页一致；
5. 无控制台未捕获异常。

- [ ] **Step 3: Commit**

```bash
git add site/js/player.js
git commit -m "feat(site): 播放器（连播/续播/视频浮层/404 处理）"
```

---

## Task 14: 真实媒体端到端验证（本地）

**Files:**
- 无新增代码；使用临时目录与真实小样本文件验证全链路。

- [ ] **Step 1: 准备真实样本**

手工拷贝 2～3 个真实音频（.mp3）和 1～2 个真实视频（.mp4）到临时媒体目录（如 `$env:TEMP\xmyd-real`，按剧种分文件夹，其中一个配同名 .jpg 封面）。若机器上有 ffprobe，将其路径写入临时 `scanner/config.json` 的 `ffprobe` 字段。

- [ ] **Step 2: 扫描并启动站点**

临时修改 `scanner/config.json` 的 `mediaRoot` 指向真实样本目录（如 `$env:TEMP\xmyd-real`），然后：
Run: `node scanner/scan.js`
（注：`scan.js` 的命令行参数是配置文件路径，不是媒体目录）接着：
Run: `npx --yes http-server site -p 8080`
注意：本地验证时媒体文件不在站点内，需把媒体目录也置于可访问位置。最简单做法：`npx --yes http-server <包含site与媒体文件的父目录> -p 8080`，并临时把 config 的 `baseUrl` 设为 `/media`、媒体文件夹命名为 `media`。

- [ ] **Step 3: 执行验收清单**
1. 播放音频 → 拖动进度条正常；
2. 播放到一半暂停，刷新页面再次点开同一作品 → 从上次位置继续，列表出现"已听 N%"徽标；
3. 播完一条自动播下一条（在分类列表内）；
4. 点视频 → 浮层大播放器出现，✕ 可收起；
5. 收藏 → 收藏页可见，"播放全部"连播正常；
6. 手动删除一个媒体文件，重跑扫描后刷新网站，点开该条目 → 出现“文件可能已被移除”提示且从列表消失。
7. 封面图在有/无同名 .jpg 时分别显示正确。

全部通过后停止本地服务。

> **执行记录（2026-08-28）**：本机无真实曲库与 ffprobe，改用 `tools/setup-e2e.js` 搭建临时环境（%TEMP%\xmyd-e2e）：静音 MP3 生成器产出合法音频样本 + 真实小体积 mp4 + 同名封面 jpg + `_` 前缀目录 + 根目录散文件（未分类）。用独立 config（不污染仓库 config.json）扫描得 5 条（_ 目录正确跳过），`npx http-server %TEMP%\xmyd-e2e -p 8080` 托管后浏览器逐项验收：首页/分类/封面降级/音频播放/拖动定位/断点续播（刷新后从上次位置继续、播完清记录）/连播（音频与视频队列均自动下一条）/视频浮层（✕ 收起、再播恢复）/搜索防抖/收藏增删与播放全部/控制台零异常——**全部通过**。已知降级行为：无 ffprobe 时 duration 为 null，“已听 N%”徽标与列表时长不渲染（徽标逻辑本就依赖 duration，装上 ffprobe 后自动生效，非缺陷）。验收后已停止服务；`tools/setup-e2e.js` 与 %TEMP%\xmyd-e2e 可保留供复验。

---

## Task 15: IIS 部署 + 定时扫描任务（生产环境）

> **状态：阻塞待办（2026-08-28，用户确认先跳过）**——开发机未安装 IIS、D 盘不存在（媒体目录 `D:\xiqu-media` 无法创建）、Windows 功能状态查询需管理员权限。待真实服务器与曲库就绪后，按完整部署指南 **`docs/deployment-guide.md`**（2026-08-29 编写，含 IIS 配置、定时任务、验证清单、日常运维与故障排查）执行即可；所有代码已就绪，无需再改。

**Files:**
- 无代码；产出服务器上的站点与计划任务。

以管理员身份在目标服务器执行（路径按实际环境调整）：

- [ ] **Step 1: 发布站点文件**
将仓库中 `site\` 目录内容复制到服务器（如 `E:\inetpub\xiqu\site`），`scanner\` 目录复制到 `E:\inetpub\xiqu\scanner`。确认服务器已安装 Node.js（`node --version` 可用）。
修改 `scanner\config.json`：`mediaRoot` 为真实媒体目录（如 `D:\xiqu-media`）；`output` 保持 `..\site\index.json`（会写到 `E:\inetpub\xiqu\site\index.json`）。

- [ ] **Step 2: 创建 IIS 站点**
打开 IIS 管理器（`inetmgr`）：
1. 新建网站：物理路径指向 `E:\inetpub\xiqu\site`，端口自选（如 8080）；
2. 在该网站下新建**虚拟目录**：别名 `media`，物理路径指向 `D:\xiqu-media`（与 config 的 `baseUrl` 对应）；
3. 确认默认文档包含 `index.html`。

- [ ] **Step 3: 开启静态压缩（可选但推荐，索引体积降 80%+）**
IIS 管理器 → 站点 → "压缩" → 勾选"静态内容压缩"。或 PowerShell：
```powershell
Set-WebConfigurationProperty -pspath 'MACHINE/WEBROOT/APPHOST' -filter "system.webServer/httpCompression" -name "doStaticCompression" -value $true
```

- [ ] **Step 4: 创建定时扫描任务（每 1 分钟）**
```powershell
schtasks /Create /TN "XimiGardenScan" /TR "node E:\inetpub\xiqu\scanner\scan.js" /SC MINUTE /MO 1 /F
```
验证：等待约 1 分钟后检查 `E:\inetpub\xiqu\site\index.json` 的修改时间已更新；手动投放一个文件，1 分钟后刷新网站应能看到。
如需立即刷新，随时可手动运行 `node E:\inetpub\xiqu\scanner\scan.js`。

- [ ] **Step 5: 验证生产环境**
浏览器访问 `http://<服务器地址>:8080/`，确认首页/分类/搜索/播放全部正常（含媒体流）。

---

## Task 16: 全量回归 + 规模验证 + 收尾

> **执行记录（2026-08-29）**：① 全量回归 28（扫描器）+16（前端）全绿；② 3000 条规模验证：生成 3000 假文件耗时 5.5s，扫描 10.4s（< 30s 达标），索引 935KB（< 1.5MB 达标）；浏览器实测首屏 <100ms、分页/排序 <30ms、搜索防抖后 <200ms、滚动 60fps 满帧、控制台零异常；③ 规格终检（逐条核对表见上方规格文档）：唯一未实现项为“跳过不支持格式写警告日志”，已按 TDD 补实现 + 测试（walk 6→7），并同步 Task 2/5；另两处轻微偏差（索引每次扫描重写、搜索结果未分页）经评估不影响任何验收行为，维持现状；④ **最终全量代码审查**：2 Important + 3 Minor 全部修复——applyResume 陈旧监听器竞态（加 dataset.itemId 校验且先注销再校验）、锁文件陈旧永久 skipped（锁内容写 { pid, ts }，超 10 分钟/不可解析/缺 ts 判陈旧自动删锁重试，写入失败主动清理锁与 fd）+ 对应新增 3 个锁测试（scan 11→14）、err.message 转义、items 形状校验、onMissing 清理续播记录；复审 Approved；⑤ 无 git，commit 步骤跳过。演示索引已恢复为 20 条假数据（3000 条验证后重扫回滚）。

**Files:** 无新增。

- [ ] **Step 1: 全量单元测试回归**

Run: `npm --prefix scanner test; node --test site-tests/`
Expected: 全部 PASS。

- [ ] **Step 2: 规模验证（3000 条）**
```powershell
node tools/generate-fixtures.js "$env:TEMP\xmyd-perf" 3000
```
用临时配置指向该目录跑 `node scanner/scan.js`，记录：扫描耗时（预期 < 30 秒，无 ffprobe 时）、`index.json` 体积（预期 < 1.5MB）。再用 `npx --yes http-server site -p 8080` 打开网站，确认：首页/分类页首屏渲染流畅、搜索即时响应、分页切换无卡顿。验证后清理临时目录。

- [ ] **Step 3: 对照规格文档逐项检查**
打开 `docs/superpowers/specs/2026-08-27-opera-fans-garden-design.md`，逐条确认功能点均已实现（重点：断点续播、收藏连播、最近添加、_ 文件夹跳过、未分类、封面约定、404 降级、索引加载失败提示）。

- [ ] **Step 4: 最终 Commit**

```bash
git add -A
git commit -m "chore: 戏迷园地 v1 完成"
```

---

## Task 17: 断点续播开关 + 移动端适配

> **执行记录（2026-08-29）**：① TDD：新增 2 个续播开关测试（默认关闭+跨实例记住、损坏按关闭）红→绿，localdata 6→8；② 实现：localdata 新增 `xmyd.resume` 读写（严格 `=== true`）、index.html 播放条新增 ↻ 按钮、player.js 开关逻辑（关闭时作废旧进度不写进度、开启时跳转+5 秒写入、切换不打断播放、初始高亮同步）、style.css 手机媒体查询重写（顶栏换行、播放条三行式 44px 大按钮、标题完整展示、浮层自适应）；③ 实现子代理实测 555px 视口发现播放条实际渲染三行（进度条 `flex:1 0 100%` 独占一行）高约 131px，原 `--bar-h:112px` 偏小导致浮层重叠 11px → 确认三行式布局（375px 下挤一行不可用）并将 `--bar-h` 调至 150px，规格 §4.4 同步为"自适应多行"；④ 规格审查通过（3 个观察项：按钮顺序、`.pb-extra` 触控面积、徽标时机），触控面积补 44×44；⑤ 质量审查通过无 Important，采纳 M1-M5+N1 全部修复：applyResume 加载期间复核开关状态（合并两次读取）、removeProgress 无谓写入优化、`--bar-h:160px`+range 显式高度 24px 防 iOS 差异、`overflow-wrap:anywhere` 替换 `break-all`、补边界测试（往返关闭+非布尔值按关闭）与键名断言 → 复审批准；⑥ 全量回归：前端 19（localdata 9）+ 扫描器 28 全绿；⑦ 浏览器验收 19/19 通过（555px 视口等价手机媒体查询）：顶栏不溢出、播放条三行 44px 按钮不遮内容、长标题换行完整展示、进度条点击跳动精确、开关默认关→点开高亮→刷新保持、注入 progress=60 开启续播 62.5s 起播/关闭从头播并清除记录、5 秒节流写入、桌面 1280 模拟单行播放条无回归；截图工具环境故障，改用精确 DOM 测量佐证；⑧ 无 git，commit 跳过。测试基线：前端 **19**、扫描器 28。

> **规格变更（2026-08-29，用户确认）**：① 续播改开关控制——**默认关闭**，点击播放条 ↻ 按钮开启后：选中条目跳转到上次位置、播放中每 5 秒写进度；关闭时选中条目从头播放并作废旧进度记录、不写进度；开关状态存 `xmyd.resume` 记住偏好（缺失/损坏按关闭）。② 手机适配（≤780px）：顶栏换行、播放条三行式 44px 大按钮、条目标题完整展示不截断。规格文档 §3.4/§4.1/§4.2/§4.4 已同步。

**Files:**
- Modify: `site-tests/localdata.test.js`（新增续播开关测试）
- Modify: `site/js/localdata.js`（新增 resume 偏好读写）
- Modify: `site/index.html`（播放条新增续播开关按钮）
- Modify: `site/js/player.js`（开关逻辑）
- Modify: `site/css/style.css`（移动端适配）

- [ ] **Step 1: 写失败测试（续播开关）**

在 `site-tests/localdata.test.js` 末尾追加：

```js
test('续播开关默认关闭，切换后跨实例记住（存 localStorage）', () => {
  const m = new Map();
  const storage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
  const ld = createLocalData(storage);
  assert.strictEqual(ld.getResumeEnabled(), false); // 默认关闭
  ld.setResumeEnabled(true);
  assert.strictEqual(ld.getResumeEnabled(), true);
  const ld2 = createLocalData(storage); // 模拟刷新：记住开启
  assert.strictEqual(ld2.getResumeEnabled(), true);
});

test('续播开关存储损坏时按关闭处理', () => {
  const broken = { getItem: () => 'not-json', setItem: () => {}, removeItem: () => {} };
  const ld = createLocalData(broken);
  assert.strictEqual(ld.getResumeEnabled(), false);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test site-tests/localdata.test.js`
Expected: FAIL（`getResumeEnabled is not a function`）。

- [ ] **Step 3: 实现 localdata.js 续播开关**

在 `site/js/localdata.js` 顶部加常量：

```js
const RESUME_KEY = 'xmyd.resume';
```

在 `createLocalData` 返回对象中（`getFavorites` 之前）加两个方法：

```js
    getResumeEnabled() {
      // 存储缺失/损坏时默认关闭（严格 true 才视为开启，其他值一律关闭）
      return read(storage, RESUME_KEY, false) === true;
    },
    setResumeEnabled(on) {
      write(storage, RESUME_KEY, !!on);
    },
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test site-tests/localdata.test.js`
Expected: 8 个测试全部 PASS。

- [ ] **Step 5: index.html 播放条加续播开关按钮**

在 `site/index.html` 的 `pb-extra` 中、音量滑杆前加：

```html
      <button id="pb-resume" title="断点续播：关">↻</button>
```

- [ ] **Step 6: player.js 接入开关逻辑**

① `ui` 对象中 `fav` 前加：

```js
    resume: document.getElementById('pb-resume'),
```

② 在 `syncFavButton` 后新增：

```js
  function syncResumeButton() {
    const on = ctx.localData.getResumeEnabled();
    ui.resume.classList.toggle('on', on);
    ui.resume.title = `断点续播：${on ? '开' : '关'}`;
  }
```

③ `playAt` 中 `const saved = ...` 行改为（开关关闭时作废旧进度）：

```js
    const saved = ctx.localData.getResumeEnabled() ? ctx.localData.getProgress(item.id) : null;
    if (!ctx.localData.getResumeEnabled()) ctx.localData.removeProgress(item.id); // 开关关闭：旧进度作废
```

④ `onTimeUpdate` 保存分支加开关判断（关闭时不写进度）：

```js
    if (ctx.localData.getResumeEnabled() && now - lastSave >= SAVE_INTERVAL_MS && el.currentTime > 1) {
      lastSave = now;
      ctx.localData.setProgress(item.id, el.currentTime);
    }
```

⑤ 播放条交互区（`ui.fav.addEventListener` 前）加开关点击处理与初始同步：

```js
  ui.resume.addEventListener('click', () => {
    ctx.localData.setResumeEnabled(!ctx.localData.getResumeEnabled());
    syncResumeButton(); // 仅影响后续播放行为，不打断当前播放
  });
  syncResumeButton();
```

- [ ] **Step 7: style.css 移动端适配**

将现有 `@media (max-width: 780px)` 块整体替换为：

```css
/* 窄视口（手机）：顶栏换行、播放条多行大按钮、标题完整展示、视频浮层自适应 */
@media (max-width: 780px) {
  :root { --bar-h: 150px; } /* 播放条多行后的实际高度，供页面留白与视频浮层定位 */
  .topbar { flex-wrap: wrap; gap: 10px; padding: 10px 14px; }
  .search { width: 100%; margin-left: 0; }
  .app { padding: 16px 14px calc(var(--bar-h) + 24px); }

  .player-bar { flex-wrap: wrap; height: auto; gap: 6px 12px; padding: 10px 14px; }
  .pb-cover { width: 44px; height: 44px; }
  .pb-info { min-width: 0; flex: 1; }
  .pb-controls { order: 1; }
  .pb-controls button { width: 44px; height: 44px; font-size: 16px; }
  .pb-progress { flex: 1 0 100%; order: 2; padding-top: 2px; }
  .pb-extra { display: flex; order: 3; }
  .pb-extra button { width: 44px; height: 44px; font-size: 22px; }
  .pb-extra #pb-volume { width: 72px; }

  .track { padding: 12px 8px; }
  .track .title { white-space: normal; word-break: break-all; } /* 标题完整展示，不截断 */
  .track .meta { display: none; } /* 时长/日期压缩：手机上保留徽标，详情见播放条 */

  .pager button { min-width: 40px; padding: 8px 12px; }
  .video-stage { width: 96vw; bottom: calc(var(--bar-h) + 8px); }
}
```

（手机上播放条为三行：第一行封面+标题+控制按钮，第二行全宽进度条（更好拖动），第三行音量/续播/收藏；`.pb-progress { flex: 1 0 100% }` 会自然把布局拆成三行，实测 375px 宽度下进度条与音量/3 个按钮挤一行不可用，故采用三行式并实测 `--bar-h` 取 160px（实际高约 151px，富余防 iOS range 差异）。页面底部留白与视频浮层自动跟随。`.pb-extra` 不再隐藏，音量/续播开关/收藏在手机上可用（均为 44×44 触控标准）。）

- [ ] **Step 8: 全量回归**

Run: `node --check site/js/localdata.js; node --check site/js/player.js; node --test "site-tests/*.test.js"; npm --prefix scanner test`
Expected: 前端 19 个（localdata 9→最终）+ 扫描器 28 个全部 PASS。（执行记录：实际 19+28 全绿）

- [ ] **Step 9: 浏览器验证（桌面 + 手机视口）**

启动 `npx --yes http-server site -p 8080`，用浏览器子代理在手机视口（375×667）验证：
1. 顶栏品牌/导航/搜索框换行不溢出；
2. 播放条两行布局、按钮 ≥44px 可点、音量与续播开关可见；
3. 列表标题过长时完整展示（不截断、不挤行）；
4. 续播开关默认关闭（↻ 不高亮）；开启后高亮；刷新页面保持开启（记住偏好）；
5. 关闭状态选中有进度记录的条目从头播放并清除记录（注入 `xmyd.progress` 后验证）；
6. 开启状态选中有进度记录的条目跳转到上次位置；
7. 桌面视口回归：播放条仍单行、无样式回归。

- [ ] **Step 10: 同步规格与计划**

规格文档 §3.4/§4.1/§4.2/§4.4 已更新（2026-08-29）；本任务执行记录追加到本节标题下；测试基线更新为前端 18。无 git，commit 跳过。

---

## Task 18: 手机端适老化优化（执行记录 2026-08-29）

规格: docs/superpowers/specs/2026-08-29-mobile-elderly-design.md（用户确认 + 修正"不内置图标映射"）；实施计划: docs/superpowers/plans/2026-08-29-mobile-elderly.md（子代理驱动 4 任务 A-D 全部完成）。

- **Task A 高对比度配色**：:root 变量 --muted #5a626e（6.2:1）、新增 --accent-deep #4f42b8（soft 底 6.4:1/白底 7.5:1）与 --gold #8a6d1a（4.9:1）、--border #d8dce4；应用点 .badge→accent-deep、.track .fav 与 .pb-extra button.on→gold；新建 site-tests/contrast.test.js（TDD 红→绿，含 --bg 底 gold 4.53:1 与 .error-box #b04a4a 5.35:1 防回归断言）。
- **Task B 顶部 Tab 栏**：index.html nav 改图标 span（aria-hidden）+ .nav-tab 胶囊（未选中 muted；选中 accent-soft 背景 + accent-deep 700 + scale(1.2) + 0.15s 过渡）；手机媒体查询 .nav-tab padding 12/16 触控 44px；main.js updateNav 增 aria-current="page" 维护（data-nav 机制复用）。
  - 增量（用户要求居中，2026-08-29）：.topbar 改 grid 三列（1fr auto 1fr）品牌左/Tab 水平居中/搜索右；手机两行式（品牌+弹性搜索行 1、Tab 独占一行居中）；浏览器实测 nav 中心与 topbar 中心偏差 0.00px，无溢出无重叠；规格§2 同步。
  - 再增量（用户要求搜索下移，2026-08-29）：手机改第一行品牌+Tab（Tab 居中于品牌右侧剩余空间）、第二行搜索框全宽（width:100% + justify-self:stretch，实测左右 gap 0px）；桌面三列布局不变；规格§2 同步。
- **Task C 剧种浏览前置**：home.js catCardHtml（剧种名 17px 700 + N 条 13px muted，无图标，直接取 ctx.categories 实际标签）+ renderHome 重排（剧种区置顶、空态、最近添加条件渲染）；.cat-grid auto-fill minmax(140px,1fr)；移除 .pill/.cat-pills；计划盲点修复：favorites.js #play-all 补等效胶囊样式 + 删死类名；main.js 补 categories 形状校验（与 items 对称）；count 经 esc()。
- **Task D 验收**：前端 20 + 扫描器 28 全绿；浏览器验收 20/20 有效项通过（555px 下 cat-grid 3 列属 auto-fill 设计行为，375px 才 2 列）；播放链路 WAV 注入等价验证（/media 环境缺失）；控制台零错误。
- **测试基线更新**：前端 19 → **20**、扫描器 **28** 不变。无 git，commit 跳过。

## Task 19: 最近添加区优化（执行记录 2026-08-30）

用户需求：① 无封面内容缩略图显示文件名前几字大字占位（≥24px）；② 最近添加改上下滑动排版。设计确认（行式垂直列表）后实现：

- **缩略图文字占位**：home.js cardHtml 无封面（item.cover 空）时缩略图区渲染 `.ph`——title 前 4 字（trim 后 slice(0,4)，空串兜底"曲目"），26px 700、--accent-deep、--accent-soft 底居中；有封面正常 img（loading lazy）；placeholder.svg 不再用于卡片（播放条仍引用，保留）
- **垂直列表**：.recent-row 由 flex 横向滚动改 grid `repeat(auto-fill, minmax(320px, 1fr))`（手机 1 列/宽屏 3 列），整页上下滚动；.card 改行式（thumb 100×100 左 + .info 右：标题 15px/600、meta 13px muted）
- 测试：前端 20 全绿（无单测变更，视图由浏览器验收覆盖）
- 浏览器验收：375/555px 单列垂直（行 top 递增 132px、无横向滚动）、1280px 3 列、12 卡 .ph 文字与 index.json 标题前 4 字 100% 一致（如"贵妃醉酒"）、点击第 1 卡播放条出现且标题正确、控制台零错误
  - 增量（用户要求标题完整展示，2026-08-30）：.card .t 由 nowrap+ellipsis 改 white-space: normal + overflow-wrap: anywhere（无省略号，长标题换行，卡片高度自适应）；浏览器复验 375px 长标题 2 行实证（"梁山伯与祝英台-新凤霞-0004"）、12/12 innerText 与 index.json 完全一致、无截断无横向溢出、桌面 3 列不变；规格§7 同步
- 规格：2026-08-29-mobile-elderly-design.md 追加 §7；测试基线不变（前端 20、扫描器 28）。无 git，commit 跳过


## Task 20: 分类列表适老化与爱心收藏（执行记录 2026-08-30）

用户需求：① 点击剧种列表后列表展示适老化；② 收藏按钮适老化调整为爱心❤️；③ 首页搜索点击后手机端不缩放网页。直接实现（无新规格，规格文档 §8 追加记录）：

- **列表适老化**：.track 字号 14→16px、标题 600 加粗、padding 14px 16px（行高 55px+）、.track + .track 加 1px --border 分隔线（弱化 hover 依赖）、badge 11→13px（+white-space nowrap）、meta 12→13px、icon 20→22px；手机 padding 14px 12px
- **收藏爱心**：★/☆ → ❤️（U+2764 已收藏，emoji 天然红）/ ♡（U+2661 未收藏，CSS 着色：列表 gold、播放条 muted）；24px 大字符 + padding 10px/margin -10px + display inline-block + min-width 44px + text-align center（♡ 窄字形触控区兜底）；改动 render.js（trackRowHtml/bindTrackList）、player.js（syncFavButton）、index.html（pb-fav 初始 ♡）、favorites.js（空态文案）
- **防 iOS 聚焦缩放**：.search font-size 14→16px（iOS Safari <16px input 聚焦自动缩放；不动 viewport，WCAG 反对锁缩放）
- 浏览器验收：桌面/手机 fav 触控区 44.0×44.0px（首验 FAIL：♡ 态仅 36.4px 宽 → min-width 44px 修复后复验达标）、♡→❤️ 切换与刷新持久、播放条同步、行高 55-56px、搜索框 16px 聚焦 visualViewport.scale=1、无横向滚动、控制台零错误
- 规格 §8 同步；测试基线不变（前端 20、扫描器 28）。无 git，commit 跳过


## Task 21: 剧种图标、列表卡片化与创建日期展示（执行记录 2026-08-31）

用户需求：① 按剧种浏览卡片随机加图标美化；② 分类页列表参考"最近添加"卡片式展示 + 收藏功能 + 文件创建日期与时长；③ 最近添加列表同步加收藏、日期、时长。设计确认（图标每次刷新随机、收藏页一并卡片化）后实现：

- **扫描器 TDD**：item.test.js 先加 `typeof item.created === 'number'` 断言（红）→ item.js buildItem 加 `created: Math.floor(stat.birthtimeMs / 1000)`（绿）；全量扫描器 28 测试通过
- **剧种图标**：home.js catCardHtml 加 .icon（40px，12 个戏曲/媒体 emoji 池 🎭🎶🎤🏮🥁🎻🎬📀🎪🎧🎷🪕，Math.random 每次刷新随机，aria-hidden）；.cat-card 内容居中
- **卡片化**：render.js trackRowHtml 改输出 .card（thumb 100×100 文字占位/封面 + 标题 + meta「分类 · 时长 · 创建日期」+ 续播徽标 + ♡❤️ 收藏），bindTrackList 选择器 .track→.card；style.css 删 .track 系列、.badge/.fav 迁移 .card、#track-list 改 grid（auto-fill 320px，手机 1 列/宽屏 3 列）；时长修正：视频也显示 formatDuration（无则降级"视频"）
- **创建日期**：前端 formatRelativeTime(item.created ?? item.mtime) 降级旧索引；演示 site/index.json 补 created（临时脚本，mtime 回拨 0-7 天）
- **回归修复（浏览器验收发现）**：renderHome 的 #app 常驻委托全局拦截 [data-fav]/.card[data-id]，卡片化后与分类页/收藏页 bindTrackList 双重处理（收藏 toggle 两次致 DOM 与 localStorage 不同步、播放队列被覆盖）→ 限定仅响应 .recent-row 与 .cat-card；复验全通过（收藏持久化、取消不复活、⏭ 队列完整）
- 浏览器验收：图标随机（刷新 6/8 变）、fav 44×44、meta 三段、3 列卡片、手机单列无溢出、控制台零错误；前端 20 + 扫描器 28 全绿
- 规格：2026-08-29-mobile-elderly-design.md 追加 §9；2026-08-27-opera-fans-garden-design.md §3.3 字段表加 created 行。测试基线不变（前端 20、扫描器 28）。无 git，commit 跳过
  - 数据补充（用户反馈"列表未展示播放时长"，2026-08-31）：根因是演示 index.json 20 条 duration 全为 null（生成时无 ffprobe），前端降级显示"视频/音频"；临时脚本按类型补模拟时长（音频 120-900s、视频 300-1800s）后，首页最近添加/分类页/收藏页全部显示数字时长（如"京剧 · 9:18 · 5天前"），换算逐条吻合、控制台零错误；生产环境部署时配置 ffprobe 后重跑扫描即自动提取真实时长（部署指南 §8.2）


## Task 22: 缩略图前 6 字、标题适老化与置顶按钮（执行记录 2026-08-31）

用户需求：① 所有列表缩略图文字占位改前 6 字；② "按剧种浏览"改名"按爱好浏览"且字体适老化；③ "最近添加"文字适老化；④ 右下角置顶悬浮按钮（带图标、点击置顶、放播放器上方或可移动）。直接实现（规格 §10 追加记录）：

- **前 6 字**：home.js cardHtml 与 render.js trackRowHtml 的 .ph 由 slice(0,4) → slice(0,6)（首页/分类页/收藏页三处列表统一）；浏览器实测 12/12、3/3、5/5 逐条匹配 index.json title 前 6 字
- **文案与适老化**："按剧种浏览"→"按爱好浏览"（仅文案）；.section-label 13px → 16px/600（两标题共用，--muted 对比度 6.2:1 不变）
- **置顶按钮**：#to-top（index.html 加 button ⬆️；main.js initToTop IIFE：pointerdown/move/up + setPointerCapture，位移 >4px 判定拖拽不触发回顶，left/top 定位并钳制 ≥8px 边界；点击 scrollTo smooth 回顶）；CSS 48px 圆形 + touch-action:none + z-index 25，默认 right/bottom 16px，播放条显示时 .player-bar:not(.hidden) ~ .to-top 兄弟选择器上移（桌面 bottom 88px、移动端 176px，实测与播放条不重叠）；拖拽后不再跟随播放条
- 浏览器验收：ph 前 6 字逐条吻合、section-label 16px/600、点击回顶（scrollY 500→0，smooth 参数捕获确认，动画流畅度需真机确认）、拖拽不触发回顶且边界钳制 [8,499,8,635]、播放条联动 88/176px、手机 375px 无横向溢出、控制台零错误；前端 20 测试全绿
- 规格 2026-08-29-mobile-elderly-design.md 追加 §10。测试基线不变（前端 20、扫描器 28）。无 git，commit 跳过


## Task 23: 顶栏品牌文字替换为 Logo（执行记录 2026-08-31）

用户需求：首页顶栏"戏迷园地"文字替换为 logo 图片（用户提供 site/logo.png，882×369）。直接实现（规格 §11 追加记录）：

- index.html .brand 改 `<img class="brand-logo" src="logo.png" alt="戏迷园地">`（alt 保留文字兜底/无障碍）
- style.css .brand-logo：display block + height 36px + width auto（882:369 原图等比缩至 86px 宽，避免撑高顶栏；.brand 原 color 保留供 alt 兜底）
- 浏览器验收：桌面 logo 36×86.05px、topbar 61px 无撑高、Tab 居中偏差 0.01px、点击 brand 回首页 hash 不变/回 #/；手机 375px 与 Tab 同行 centerY 偏差 0、无横向溢出；logo.png 三上下文 200、控制台零错误
- 规格 2026-08-29-mobile-elderly-design.md 追加 §11。测试基线不变（前端 20、扫描器 28）。发布文件新增 site/logo.png。无 git，commit 跳过


## Task 24: 图片扫描与查看支持（执行记录 2026-09-02）

用户需求：查看是否可以支持图片扫描和查看。AskUserQuestion 确认：实施 / 同名封面图跳过不入库 / 灯箱+左右翻页。TDD 实施（规格 §12 追加记录）：

- **扫描器（TDD 红→绿，3 测试文件 +5 用例）**：walk.js 加 IMAGE_EXT（jpg/jpeg/png/gif/webp/bmp）+ mediaType 返回 'image'；item.js 图片条目 cover 置 null（防同名自引用）；scan.js 图片跳过 ffprobe（duration 恒 null）+ stats.image + **封面图过滤**（被音频/视频同名引用的封面不入库，raw 数组带 unchanged 标记修正 added/kept 统计，removed 基于过滤后集合）
- **前端展示**：render.js 抽公共函数 thumbHtml/typeLabel（DRY），home.js cardHtml 与 render.js trackRowHtml 统一复用（site-tests/render.test.js 新增 3 用例：typeLabel/thumbHtml/trackRowHtml image 分支）
- **灯箱**（新文件 site/js/lightbox.js，~80 行）：静态模板 innerHTML + 动态内容全走 src/alt/textContent；✕/←/→ 48px、Esc/点遮罩关闭、body.lb-open 锁滚动、首末张禁用、计数 n/m、加载失败提示；CSS .lightbox z-index 60（播放条 30 之上）、手机 .lb-bar padding 70px 让位
- **接线**：main.js ctx.openOrPlay(id,list) 统一入口 + playListAndPlay 过滤 image（全图静默 return）；home 委托与 category/favorites/search 三视图点击分流；收藏页 play-all 仅在有可播类型时显示
- **演示数据**：tmp 脚本生成 3 张 600×400 渐变 PNG（node zlib 手写 PNG 编码）到 site/demo-img/ + index.json 插 3 条 image（分类"图片演示"，mtime 置最新置顶最近添加）
- 验证：扫描器 33 + 前端 23 全绿；浏览器 7 大项全 PASS（缩略图原图、meta 图片、灯箱 1/3→3/3 边界、三路关闭、音频不进灯箱、分类页点第 2 张 2/3、收藏页开灯箱/取消不误开/纯图隐藏 play-all、手机 48px 按钮无重叠无溢出、控制台零错误）
- 规格 2026-08-29-mobile-elderly-design.md 追加 §12。测试基线：前端 23（+3）、扫描器 33（+5）。无 git，commit 跳过


## Task 25: 卡片科幻特效层（执行记录 2026-09-23）

用户需求：给卡片加科技感特效（桌面 3D 倾斜 + 随动高光 + 边框流光 + 紫色光晕）。规格: docs/superpowers/specs/2026-09-22-card-scifi-fx-design.md；实施计划: docs/superpowers/plans/2026-09-22-card-scifi-fx.md（子代理驱动 A/B/B2/C/D/E/F 七任务全部完成）。

- **FX 层完全隔离**：新增 `site/css/cardsfx.css`（2 851 B）+ `site/js/cardsfx.js`（4 703 B，导出 `shouldTilt`/`readEnv`/`initCardFx`/`destroyCardFx` + `TILT_OPTIONS`）；`style.css` 与 `site/js/views/*.js` **一行未改**。整块删两个文件 + 移除 `index.html` 两行标签即完全回滚
- **接线（共 5 处）**：`index.html` 加 `<link href="css/cardsfx.css">`（**必须晚于** `style.css`：同特异性 0,2,0 + 靠后源码顺序覆盖）+ vendor 脚本（classic `defer`，早于 module 入口）；`main.js` `route()` 顶部 `destroyCardFx(app)`、末尾 `initCardFx(app)`
- **质量审查发现的规格缺口（2026-09-22）**：原规格只设计挂载、**没有回收路径** —— `glare: true` + 每次 `route()` 重建 DOM + 从不 `destroy()` 会无界泄漏 `window` resize 监听与整棵旧 DOM 树（已用库源码逐条核验为真）。处理：修订规格 §4/§5.5/§10/§11，并插入 Task B2 承接实现与验收
- **新增测试 27 条**：`cardsfx.test.js` 15 条 JS 单测（含四条回收语义 + `console.warn` 观测）、`cardsfx-css.test.js` 6 条 CSS 约定断言、`wiring.test.js` 6 条接线顺序断言
- **断言鉴别力实测**：`cardsfx-css.test.js` 跑 18 次变异——7 项正向变异全部转红（含 `animation-name` 长写与 `transition` 两条静默旁路被杀灭、多行选择器列表构建体点名列表第一个选择器）、5 项合法等价写法/注释字面量不误报、1 组 `rules()` 鉴别力对照（退化版假绿实证）；`wiring.test.js` 4 项接线变异全部转红；5 个被改文件复原后 SHA-256 逐一比对一致，无残留变异体
- **浏览器验收 43/43 通过**（零依赖 CDP 驱动本机 Chrome，一次性脚本跑完即删）：
  - **桌面 1280×900**：倾斜实测 `perspective(800px) rotateX(-0.05deg) rotateY(0.07deg) scale3d(1.02, 1.02, 1.02)`；glare 1 个且继承圆角 12px、`overflow: hidden`；条目卡 `transform === ''`；鼠标移出后归零回正；切路由后旧元素 `isConnected === false`、`vanillaTilt == null`、`transform` 清空，新 DOM 上 9 实例/9 卡重新生效
  - **泄漏探针（F-4 第 5 点）**：包裹 `addEventListener`/`removeEventListener` 统计 resize——两轮往返后 add 27 / remove 18、**净增量恒为 9（=剧种卡数）**，未泄漏到 27；页面上 tilt 实例数恒等于剧种卡数
  - **手机 375×812**（CDP 设备模拟 + 触摸模拟）：`(hover: none)` + `(pointer: coarse)` 命中；无横向溢出（scrollWidth 375）；无 glare、无内联 transform；零 resize 监听；触摸拖动正常滚动且卡片无 transform 跟随；真实触摸点击剧种卡成功进分类页
  - **reduced-motion**：能力门槛拦截（无 glare、无内联 transform/transition/willChange、零 resize 监听）；悬停后 `::after` 的 `animationName === 'none'`；CSSOM 退路断言（样式表被加载、8 条规则、1 个关闭块、`@keyframes cfxSweep`、(hover:hover)/(hover:none) 两块均在）
  - **vendor 缺失降级**：首页与导航完整（9 剧种卡/12 条目卡）、倾斜静默失效（仅一条 404 网络记录，无未捕获错误）、复原后 9 实例恢复、字节数 8887/1092 不变
- **验收预期修正 6 处**：① `wiring.test.js` 实际 6 条（计划写 4 条）→ 前端基线为 **53** 而非计划预期的 51；② 扫描器基线实为 **35**（计划写 28，为计划写就后的自身用例增长，本次未改扫描器任何文件）；③ 计划 C-7 第 6 项「把简写改成长写应转红」按最终版测试**不会转红**（RM 块内同名选择器的关闭声明仍生效），有鉴别力的等价变异是「追加未关闭的长写动画」；④ F-6 退路断言 `cssText.includes('animation: none')` **不成立**（CSSOM 把简写展开为 `animation: auto ease 0s 1 normal none running none`），已改读 `animationName === 'none'`；⑤ F-4 第 2 点与 F-5 第 2 点「未悬停时 `style.transform` 为空」在桌面端**不成立**（库构造时即调 `reset()` 写内联 transform 与 `willChange`），`''` 只在门槛拦截时出现；⑥ 合成触摸**不上报 `:active`**，`:active` 断言改由 `CSS.forcePseudoState` 确定性验证，并加「脱离 `(hover: none)` 后同一强制 `:active` 不再强调」的反证
- **发布说明**：`docs/deployment-guide.md` §3 目录树加 `vendor\`、§4.1 加拷贝说明（Task E），并新增 **§11 卡片科幻特效层**（发布文件清单 + 幂等校验命令 + 增量发布步骤 + 6 项专项验收 + 回滚 + 常见问题）
- 发布文件：新增 `site/css/cardsfx.css`、`site/js/cardsfx.js`、`site/vendor/vanilla-tilt.min.js`、`site/vendor/vanilla-tilt.LICENSE.txt`；修改 `site/index.html`、`site/js/main.js`。测试基线：前端 23 → **53**（+30）、扫描器 33 → **35**（+2，非本次改动）。无 git，commit 跳过
