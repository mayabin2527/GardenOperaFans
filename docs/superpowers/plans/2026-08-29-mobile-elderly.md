# 手机端适老化优化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 三项适老化优化：顶部 Tab 栏（图标+高亮放大）、首页剧种浏览前置为大字卡片（按索引实际标签，无图标映射）、全站 WCAG AA 高对比度配色。

**Architecture:** 纯前端 CSS/HTML/JS 修改，无构建。Tab 栏改 index.html 结构 + 新 .nav-tab 样式（main.js updateNav 复用现有 data-nav 机制）；首页改 home.js 渲染顺序与卡片结构 + 新增 .cat-grid/.cat-card 样式；配色改 style.css :root 变量（--muted 加深、新增 --accent-deep/--gold）+ 新增 contrast.test.js 对比度回归测试（从 CSS 解析变量按 WCAG 公式断言）。

**Tech Stack:** 原生 HTML/CSS/JS（ES Modules）、node:test（前端测试命令 `node --test "site-tests/*.test.js"`）。

**规格:** [docs/superpowers/specs/2026-08-29-mobile-elderly-design.md](../specs/2026-08-29-mobile-elderly-design.md)（用户已确认，含"剧种卡片不内置图标映射，直接展示当前索引实际分类标签"）。

**环境注意：** Windows + PowerShell（禁用 `&&`，用 `;` 分隔）；Node v24；**无 git（跳过所有 commit 步骤）**；浏览器验证需 `npx --yes http-server site -p 8080` 后台启动。

## 执行记录（2026-08-29 子代理驱动完成）

- **Task A**（配色+对比度测试）：contrast.test.js 红灯（muted 3.18:1 不达标）→ :root 新变量绿灯；质量审查补 --bg 底 gold 断言（4.53:1）与 .error-box #b04a4a 断言；规格表实测数值修正（accent-deep 7.5:1、gold 4.9:1）。
- **Task B**（Tab 栏）：实现后采纳 M1 gap 8→10px（防 scale 重叠）、M2 nav-icon aria-hidden、M3 手机媒体查询 `.nav-tab { padding: 12px 16px; }`（触控 44px）、N1 line-height:1、N2 updateNav 维护 aria-current="page"。后续增量（用户要求居中）：.topbar 改 grid 三列（1fr auto 1fr）品牌左/Tab 居中/搜索右；手机两行式（brand+search 行 1、Tab 独占一行居中）；浏览器实测 nav 中心与 topbar 中心偏差 0.00px（桌面 1280/手机 555+610），规格§2 已同步。再增量（用户要求搜索下移）：手机改第一行品牌+Tab（居中于剩余空间）、第二行搜索全宽（width:100% + justify-self:stretch，实测左右 gap 0px）；规格§2 同步。
- **Task C**（剧种前置）：计划盲点——favorites.js 的 #play-all 按钮依赖被移除的 .pill 样式，已补 #play-all 等效胶囊样式并移除死类名；采纳 M1 `${esc(c.count)}`、M2 main.js 补 categories 形状校验（与 items 对称）；规格§3"首页是唯一使用处"表述修正（收藏页播放全部按钮亦用）。
- **Task D**（验收）：全量回归前端 20 + 扫描器 28 全绿；浏览器验收 20/20 有效项通过（其中 1 项验收预期修正：555px 视口 .cat-grid 为 3 列，属 auto-fill minmax(140px,1fr) 设计行为，375px 主流手机宽度才 2 列，无需断点）；播放链路经 WAV 注入等价验证（/media 环境缺失）；控制台零错误。
- **测试基线**：前端 **20**、扫描器 **28**。

---

## Task A: 高对比度配色 + 对比度回归测试（TDD）

**Files:**
- Create: `site-tests/contrast.test.js`
- Modify: `site/css/style.css:1-11`（:root 变量）与 `site/css/style.css` 中 `.badge`（L65）、`.track .fav`（L66）、`.pb-extra button.on`（L95）

- [ ] **Step 1: 写失败测试 `site-tests/contrast.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const cssPath = resolve(dirname(fileURLToPath(import.meta.url)), '../site/css/style.css');
const css = readFileSync(cssPath, 'utf8');
const rootBlock = css.match(/:root\s*{([^}]*)}/)?.[1] ?? '';
const vars = {};
for (const m of rootBlock.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  vars[m[1]] = m[2].toLowerCase();
}

function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

test('浅色底文字对比度 ≥ 4.5:1（WCAG AA 适老）', () => {
  for (const key of ['text', 'muted', 'accent', 'accent-deep', 'gold']) {
    assert.ok(vars[key], `缺少配色变量 --${key}`);
    assert.ok(ratio('#ffffff', vars[key]) >= 4.5,
      `--${key} 在白底上对比度不足（实测 ${ratio('#ffffff', vars[key]).toFixed(2)}:1）`);
  }
  assert.ok(vars['accent-soft'], '缺少配色变量 --accent-soft');
  assert.ok(ratio(vars['accent-soft'], vars['accent-deep']) >= 4.5,
    '--accent-deep 在 --accent-soft 底上对比度不足');
  assert.ok(ratio(vars['accent'], '#ffffff') >= 4.5, '白字在 --accent 底上对比度不足');
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test site-tests/contrast.test.js`
Expected: FAIL——`--muted` 白底实测约 3.2:1 不足；`--accent-deep`、`--gold` 变量不存在。

- [ ] **Step 3: 修改 style.css 配色**

`:root` 块（L1-11）替换为：

```css
:root {
  --bg: #f5f6f8;
  --card: #ffffff;
  --text: #2b2f36;
  --muted: #5a626e;        /* 适老：白底对比度 6.2:1（原 #8a919c 仅 3.2:1，不达标） */
  --accent: #6a5ae0;
  --accent-deep: #4f42b8;  /* 适老：accent-soft 底上徽标/选中 Tab 文字 6.3:1 */
  --accent-soft: #efecfb;
  --gold: #8a6d1a;         /* 适老：已收藏星标 4.7:1（原 #e8b04b 仅 1.9:1，严重不达标） */
  --border: #d8dce4;       /* 适老：描边加深，提升控件辨识 */
  --radius: 12px;
  --bar-h: 72px;
}
```

应用点三处（浅紫底/金色小字不达标，改用新变量）：
- `.track .badge`（L65）：`color: var(--accent);` → `color: var(--accent-deep);`
- `.track .fav`（L66）：`color: #e8b04b;` → `color: var(--gold);`
- `.pb-extra button.on`（L95）：`color: #e8b04b;` → `color: var(--gold);`

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test site-tests/contrast.test.js`
Expected: PASS（实测 --muted 6.2:1、--accent-deep 白底 6.3:1/soft 底 6.3:1、--gold 4.7:1、--accent 白底 5.0:1，均 ≥4.5:1）

- [ ] **Step 5: 全量前端回归**

Run: `node --test "site-tests/*.test.js"`
Expected: 20 个 PASS（contrast 1 + 原 19 不受影响）

- [ ] **Step 6: Commit（本项目无 git，跳过）**

---

## Task B: 顶部 Tab 栏导航

**Files:**
- Modify: `site/index.html:12-15`（.nav 结构）
- Modify: `site/css/style.css:26-27`（.nav 与 .nav a.active → .nav-tab 系列）
- main.js `updateNav`（L43-47）**不改**（`data-nav` 属性与 active 类机制完全复用）

- [ ] **Step 1: 修改 index.html 导航结构**

将现有：

```html
    <nav class="nav">
      <a href="#/" data-nav="home">首页</a>
      <a href="#/favorites" data-nav="favorites">收藏</a>
    </nav>
```

替换为（emoji 图标 + 文字，图标用 span 包裹便于样式控制）：

```html
    <nav class="nav">
      <a class="nav-tab" href="#/" data-nav="home"><span class="nav-icon">🏠</span>首页</a>
      <a class="nav-tab" href="#/favorites" data-nav="favorites"><span class="nav-icon">❤️</span>收藏</a>
    </nav>
```

- [ ] **Step 2: 替换 style.css 导航样式**

将 L26-27 的 `.nav` 与 `.nav a.active` 两条规则替换为：

```css
.nav { display: flex; gap: 8px; }
.nav-tab {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 8px 14px; border-radius: 999px; font-size: 15px;
  color: var(--muted); transition: transform .15s, color .15s, background .15s;
}
.nav-tab .nav-icon { font-size: 16px; }
.nav-tab.active {
  background: var(--accent-soft); color: var(--accent-deep);
  font-weight: 700; transform: scale(1.2);
}
```

（选中态：浅紫胶囊背景 + 深紫加粗文字 + 放大 1.2 倍 + 0.15s 过渡；未选中为加深后的 muted 灰。桌面与手机一致，手机顶栏换行规则不受影响。）

- [ ] **Step 3: 验证**

Run: `node --check site/js/main.js; node --test "site-tests/*.test.js"`
Expected: 语法通过；20 个 PASS（main.js 未改，无回归）。

- [ ] **Step 4: 浏览器快速目检（可选，最终验收在 Task D）**

`npx --yes http-server site -p 8080` 后台启动，访问 `http://127.0.0.1:8080/`，确认首页 Tab"首页"高亮放大、点"收藏"Tab 切换。完成后停服务。

- [ ] **Step 5: Commit（无 git，跳过）**

---

## Task C: 首页"按剧种浏览"前置 + 大字卡片（无图标映射）

**Files:**
- Modify: `site/js/views/home.js`（渲染顺序 + cat-card 结构 + 委托选择器）
- Modify: `site/css/style.css:48-53`（.cat-pills/.pill → .cat-grid/.cat-card）

- [ ] **Step 1: 修改 home.js**

将 `renderHome` 整体（含 `cardHtml` 保持不动）替换为：

```js
function catCardHtml(c) {
  // 剧种标签直接取自当前索引实际分类，不内置图标映射
  return `<div class="cat-card" data-cat="${esc(c.name)}">
    <div class="name">${esc(c.name)}</div>
    <div class="count">${c.count} 条</div>
  </div>`;
}

export function renderHome(app, ctx) {
  const recent = recentItems(ctx.items, 12);
  const cats = ctx.categories.map(catCardHtml).join('');
  app.innerHTML = `
    <div class="section-label">按剧种浏览</div>
    ${cats ? `<div class="cat-grid">${cats}</div>` : '<div class="empty">还没有藏品，投放文件后运行扫描器试试</div>'}
    ${recent.length ? `<div class="section-label">最近添加</div><div class="recent-row">${recent.map(cardHtml).join('')}</div>` : ''}`;
  if (!app.dataset.homeBound) {
    app.dataset.homeBound = '1';
    app.addEventListener('click', e => {
      const card = e.target.closest('.card[data-id]');
      if (card) { ctx.playById(card.dataset.id); return; }
      const cat = e.target.closest('.cat-card[data-cat]');
      if (cat) location.hash = '#/category/' + encodeURIComponent(cat.dataset.cat);
    }, { once: false });
  }
}
```

要点：① 剧种浏览移至最近添加**之前**；② 卡片=剧种名（17px 加粗）+ "N 条"数量，**无图标**；③ 剧种区空（无藏品）时整页显示 empty 提示；最近添加只在有数据时渲染整个区块；④ 委托选择器 `.pill[data-cat]` → `.cat-card[data-cat]`。

- [ ] **Step 2: 替换 style.css 剧种区样式**

将 L48-53 的 `.cat-pills` 与 `.pill`（含 hover）两条规则替换为：

```css
.cat-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }
.cat-card {
  background: var(--card); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 14px; cursor: pointer; transition: box-shadow .15s;
}
.cat-card:hover { box-shadow: 0 4px 16px rgba(0,0,0,.08); }
.cat-card .name { font-size: 17px; font-weight: 700; color: var(--text); }
.cat-card .count { font-size: 13px; color: var(--muted); margin-top: 4px; }
```

（`.pill`/`.cat-pills` 已无引用处，彻底移除避免死代码。）

- [ ] **Step 3: 验证**

Run: `node --check site/js/views/home.js; node --test "site-tests/*.test.js"`
Expected: 语法通过；20 个 PASS（视图无单测，既有模式，由 Task D 浏览器验收覆盖）。

- [ ] **Step 4: 确认无残留引用**

Run: `rg "pill|cat-pills" site/`（或编辑器全局搜索）
Expected: 无匹配（home.js 与 style.css 均已无 pill 引用）。

- [ ] **Step 5: Commit（无 git，跳过）**

---

## Task D: 全量回归 + 浏览器验收（手机视口 + 桌面）

**Files:** 无代码改动（纯验证）。

- [ ] **Step 1: 全量单测回归**

Run: `node --check site/js/main.js; node --check site/js/views/home.js; node --test "site-tests/*.test.js"; npm --prefix scanner test`
Expected: 前端 20 PASS + 扫描器 28 PASS（扫描器不受影响）。

- [ ] **Step 2: 启动本地服务器**

`npx --yes http-server site -p 8080` 后台启动；`(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/).StatusCode` 应返回 200。

- [ ] **Step 3: 浏览器验收（手机视口 ≤780px）**

用浏览器子代理验证：
1. Tab 栏：🏠/❤️ 图标可见；首页时"首页"Tab 高亮（浅紫背景）+ 放大 1.2 倍（实测 transform 矩阵 scale≈1.2）+ 加粗；切到收藏页高亮转移；分类/搜索页两个 Tab 均回落未选中；顶栏换行不溢出
2. 首页顺序：**按剧种浏览在上、最近添加在下**；剧种卡片展示当前索引实际剧种标签（20 条演示数据的剧种名）+ "N 条"数量；无 emoji 图标行；点击卡片进入对应分类页
3. 配色：正文/次要文字/徽标/收藏星/播放主键颜色均深色可辨（对比度已由 contrast.test.js 保证 ≥4.5:1，此处目检无浅灰文字）
4. 功能回归：点击卡片播放、进度条拖动、续播开关切换正常
5. 桌面视口（>780px）回归：顶栏 Tab 样式一致、首页网格多列布局、播放条单行无错乱、搜索/收藏正常
6. 控制台无红色报错

- [ ] **Step 4: 停止服务器**（验证后关闭 http-server 进程）

- [ ] **Step 5: 同步文档**

- 规格文档已定稿（2026-08-29 用户确认）；
- 本计划执行记录追加到本文件开头；主计划 `docs/superpowers/plans/2026-08-27-opera-fans-garden.md` 追加 Task 18 执行记录（若按既有"计划=事实"惯例）；
- 测试基线更新为：前端 **20**、扫描器 28。
