// 接线的静态约定：index.html 的资源顺序 + main.js 的 import 与调用点（纯文本断言，纯 Node 可跑）。
// 只守护「静默失败」类约束 —— 顺序错了或接线漏了，页面不报错、功能却整体消失，测试就不应该全绿。

import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(resolve(root, p), 'utf8');

// 抽出样式表 <link> 的 href，按出现顺序返回。
// 不用 indexOf 找 href 字符串：将来若在更早位置出现 preload 或注释里的同名路径，
// 首次出现的位置会失真；按标签顺序比较才是「谁覆盖谁」的真实语义。
// 也不假设 rel 与 href 的先后、不假设等号两侧有无空格 —— 否则写法一变就假红。
function stylesheetHrefs(html) {
  const out = [];
  // 先剥 HTML 注释：注释里的 <link> 不是真实标签。不剥会把「已被注释掉」误判成「存在」，
  // 于是断言变成假绿 —— 与 cardsfx-css.test.js 里 readFx() 先剥注释是同一条理由。
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of clean.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\brel\s*=\s*["']?stylesheet["']?/i.test(tag)) continue;
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (href) out.push(href[1]);
  }
  return out;
}

// 抽出 <script ... src="..."> 的 src，按出现顺序返回（内联脚本无 src，自然跳过）。
// 同样先剥注释：注释里的 <script> 不是真实标签，不剥会与 stylesheetHrefs 产生同源的假绿。
function scriptSrcs(html) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  return [...clean.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
}

// 取 function <name>(...) { ... } 的函数体（花括号配对）；取不到返回 null。
// 朴素配对：不解析字符串/正则/注释里的花括号 —— 对 route() 这种简单函数够用，
// 但若日后在 route() 内加入含孤立花括号的字面量，需同步升级本函数。
function functionBody(js, name) {
  const at = js.indexOf('function ' + name + '(');
  if (at === -1) return null;
  const open = js.indexOf('{', at);
  if (open === -1) return null;
  let depth = 0;
  for (let i = open; i < js.length; i++) {
    if (js[i] === '{') depth++;
    else if (js[i] === '}') { depth--; if (depth === 0) return js.slice(open + 1, i); }
  }
  return null;
}

// 剥掉 JS 注释：块注释先剥，再剥行注释。
// root() 内没有含 `//` 的字符串字面量（`'/category/'`、`'/search/'` 都是单斜杠），故朴素实现够用。
const stripJsComments = js => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

test('index.html: fx3d.css 的 link 存在，且排在 style.css 之后', () => {
  const hrefs = stylesheetHrefs(read('site/index.html'));
  const base = hrefs.indexOf('css/style.css');
  const fx3d = hrefs.indexOf('css/fx3d.css');
  assert.ok(fx3d !== -1, 'index.html 缺少 fx3d.css 的 <link>，3D 层样式不会加载');
  assert.ok(base !== -1 && fx3d > base, 'fx3d.css 必须晚于 style.css');
});

// 这条守的是「最贵的一次静默失败」：body 一旦保留不透明底色，z-index:-1 的背景画布会被
// 整块盖住 —— 页面不报错、控制台干净、测试全绿，但用户什么也看不到。必须在文本层面钉住。
test('style.css: 底色在 html 上、body 为 transparent（否则 3D 背景画布被整块遮住）', () => {
  const css = read('site/css/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /html\s*\{[^}]*background\s*:\s*var\(--bg\)/,
    'style.css 未把底色上移到 html');
  assert.match(css, /body\s*\{[^}]*background\s*:\s*transparent/,
    'style.css 的 body 仍有不透明底色，会把 3D 背景画布整块盖住');
});

test('style.css: 灯箱旋转按钮与 rot-q 样式已合并（JS 有按钮、CSS 缺定位就会叠在 ✕ 上）', () => {
  // 2026-09-23 那次只把旋转样式写在了 site-tests/style.css 副本里，线上样式一直没合并：
  // 结果 rot-q 不生效（转到 90° 后图超出屏幕）、两个旋转按钮叠在右上角。全部钉在文本层面。
  const css = read('site/css/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.lb-stage\.rot-q\s*\{[^}]*max-width\s*:\s*80vh/,
    'style.css 缺 .lb-stage.rot-q：旋转 90°/270° 后图片会超出屏幕');
  assert.match(css, /\.lb-rot-l\s*\{[^}]*right\s*:\s*128px/,
    'style.css 缺 .lb-rot-l 定位：左旋按钮会叠在右上角');
  assert.match(css, /\.lb-rot-r\s*\{[^}]*right\s*:\s*72px/,
    'style.css 缺 .lb-rot-r 定位：右旋按钮会与 ✕ 重叠');
  // 反向守：JS 删了按钮而 CSS 还留着，说明样式成了死代码（功能被悄悄移除）
  const js = read('site/js/lightbox.js');
  for (const cls of ['lb-rot-l', 'lb-rot-r', 'rot-q']) {
    assert.ok(js.includes(cls), `lightbox.js 不再使用 ${cls}，对应样式已成死代码`);
  }
});

test('vendor: three.module.min.js 存在且字节数固定为 670681', () => {
  // 钉字节数而不是只看存在：这个库会随 npm 版本漂移，升版必须同步改规格与验收脚本。
  const p = resolve(root, 'site/vendor/three.module.min.js');
  assert.strictEqual(statSync(p).size, 670681,
    'three.module.min.js 体积不符：库文件缺失、被截断，或升级了版本（升级需同步本断言与验收脚本）');
});

test('vendor: three 的 LICENSE 已随库一起自托管', () => {
  const txt = read('site/vendor/three.LICENSE.txt');
  assert.match(txt, /MIT/i, 'three.LICENSE.txt 内容不像 MIT 许可证');
  assert.match(txt, /three\.js/i, 'three.LICENSE.txt 未提及 three.js');
});

test('main.js: 3D 背景层走动态 import，且只接一次', () => {
  const js = read('site/js/main.js');
  const code = stripJsComments(js);
  // 必须动态 import：静态 import 会让 three.js（670KB）进入首屏关键路径
  assert.match(code, /import\(\s*'\.\/bgfx\.js'\s*\)/,
    'main.js 没有对 ./bgfx.js 的动态 import —— 静态 import 会把 three.js 拖进首屏');
  assert.match(code, /\bstartBgFx\(/, 'main.js 引入了 bgfx 却没调用 startBgFx，背景层永远不会挂载');
  assert.ok(!/^\s*import\s[^;]*bgfx\.js/m.test(code),
    'main.js 不得静态 import bgfx.js（首屏零成本会失效）');
});

test('main.js: 播放页唱片层也走动态 import，且只接一次', () => {
  const code = stripJsComments(read('site/js/main.js'));
  assert.match(code, /import\(\s*'\.\/discfx\.js'\s*\)/, 'main.js 没有对 ./discfx.js 的动态 import，播放页唱片永远不会出现');
  assert.match(code, /\bstartDiscFx\(/, 'main.js 引入了 discfx 却没调用 startDiscFx，唱片层不会挂载');
});

// player.js 是全场竞态防护最密的文件（dataset.itemId 校验、applyResume 先摘监听再校验），
// 本轮设计明确不动它。这条断言防的是“将来图方便往 player.js 里塞 discfx 调用”带来的回归风险。
test('player.js: 本轮不改动它（唱片层靠 DOM 信号对接）', () => {
  const js = read('site/js/player.js');
  assert.ok(!/discfx|fx3d|three/i.test(js),
    'player.js 不应引用 3D 特效层 —— 唱片挂在 DOM 信号上，改了 player.js 就是偏离设计');
});

test('index.html: cardsfx.css 的 link 存在', () => {
  assert.ok(stylesheetHrefs(read('site/index.html')).includes('css/cardsfx.css'),
    'index.html 缺少 cardsfx.css 的 <link>，整层 FX 样式不会加载');
});

test('index.html: cardsfx.css 的 link 排在 style.css 之后（覆盖机制的另一半）', () => {
  const hrefs = stylesheetHrefs(read('site/index.html'));
  const base = hrefs.indexOf('css/style.css');
  const fx = hrefs.indexOf('css/cardsfx.css');
  assert.ok(base !== -1 && fx !== -1, 'index.html 缺少 style.css 或 cardsfx.css 的样式表 link');
  assert.ok(fx > base,
    'cardsfx.css 必须晚于 style.css —— FX 层与 style.css 的 .card:hover / .cat-card:hover 同特异性（0,2,0），只靠源码顺序覆盖；调换后特效静默失效');
});

test('index.html: vendor 脚本排在 main.js 的 module 之前', () => {
  const srcs = scriptSrcs(read('site/index.html'));
  const vendor = srcs.indexOf('vendor/vanilla-tilt.min.js');
  const entry = srcs.indexOf('js/main.js');
  assert.ok(vendor !== -1, 'index.html 缺少 vendor/vanilla-tilt.min.js 脚本');
  assert.ok(entry !== -1, 'index.html 缺少 js/main.js 入口');
  assert.ok(vendor < entry,
    'classic defer 与 module 都按文档顺序执行，vendor 必须在前，否则 initCardFx 读不到 window.VanillaTilt 而静默跳过');
});

test('main.js: 从 ./cardsfx.js 同时引入 initCardFx 与 destroyCardFx', () => {
  const js = read('site/js/main.js');
  const m = js.match(/import\s*\{([^}]*)\}\s*from\s*'\.\/cardsfx\.js'/);
  assert.ok(m, 'main.js 未从 ./cardsfx.js 引入任何东西');
  assert.match(m[1], /\binitCardFx\b/, 'main.js 未引入 initCardFx，特效不会被挂载');
  assert.match(m[1], /\bdestroyCardFx\b/, 'main.js 未引入 destroyCardFx，切换视图时 tilt 实例会泄漏（每个实例持有一个 window resize 监听）');
});

test('main.js: route() 里确实调用了 destroyCardFx(app) 与 initCardFx(app)', () => {
  const body = functionBody(read('site/js/main.js'), 'route');
  assert.ok(body !== null, 'main.js 里找不到 function route()，接线点结构已变');
  // 只留 import 而删掉调用点时，import 是无害的死代码：页面不报错、特效整体消失，
  // 上面那条「引入」断言照样全绿 —— 所以调用点必须单独钉住。
  // 必须剥注释再断言：调试时把调用行临时注释成 `// destroyCardFx(app);`，字样仍在，
  // 不剥就是假绿 —— 注释掉不等于调用了。
  const code = stripJsComments(body);
  assert.match(code, /\bdestroyCardFx\(app\);/, 'route() 未调用 destroyCardFx(app)，切换视图时旧 tilt 实例不会被回收');
  assert.match(code, /\binitCardFx\(app\);/, 'route() 未调用 initCardFx(app)，特效永远不会挂载');
});

test('main.js: route() 里回收必须早于视图重建、挂载必须晚于视图重建', () => {
  const body = functionBody(read('site/js/main.js'), 'route');
  assert.ok(body !== null, 'main.js 里找不到 function route()，接线点结构已变');
  // 锚点写全四个真实调用名，而不是宽松的 /\brender[A-Z]/：后者若被更早的注释或属性命中会前移，
  // 让两条顺序断言变得空洞却不报错。渲染入口改名时就该红，不该静默通过。
  const render = body.search(/\brender(?:Category|Search|Favorites|Home)\(app,/);
  assert.ok(render !== -1, 'route() 里找不到 renderXxx(app, ...) 形式的视图重建调用，结构已变');
  // 同样先剥注释：否则「在更早位置留一句含 destroyCardFx(app) 字样的注释」就能骗过顺序比较
  const code = stripJsComments(body);
  const destroy = code.indexOf('destroyCardFx(app)');
  const init = code.indexOf('initCardFx(app)');
  // 先定存在再比顺序：若 -1 直接参与比较，销毁调用整体消失时 -1 < render 恰为真，
  // 这条顺序断言就对「没调用」失去鉴别力。存在性由第 5 条与这里各守一次，宁可重复也不留洞。
  assert.ok(destroy !== -1, 'route() 未调用 destroyCardFx(app)（存在性由第 5 条守护，此处先定存在再比顺序）');
  assert.ok(init !== -1, 'route() 未调用 initCardFx(app)（存在性由第 5 条守护，此处先定存在再比顺序）');
  // 顺序不是风格问题：视图渲染会执行 app.innerHTML = ...，旧卡片元素随即脱离 DOM，
  // 之后 app.querySelectorAll 再也找不到它们 —— 回收放在重建之后，实例必然泄漏。
  assert.ok(destroy < render,
    'destroyCardFx(app) 必须在视图重建之前 —— 放在之后时旧元素已从 app 上摘除，querySelectorAll 再也找不到它们，tilt 实例与 window resize 监听必然无界累积');
  // 同理，挂载放在重建之前时新 DOM 尚未生成，查不到 .cat-card，initCardFx 会静默返回 false。
  assert.ok(init > render,
    'initCardFx(app) 必须在视图重建之后 —— 放在之前时新 DOM 尚未生成，查不到 .cat-card 会静默跳过（页面不报错，特效直接没了）');
});
