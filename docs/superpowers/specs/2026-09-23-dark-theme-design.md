# 学习园地设计规格（增补）：深色皮肤层

日期：2026-09-23

关联文档：本文件是 [`2026-08-27-opera-fans-garden-design.md`](./2026-08-27-opera-fans-garden-design.md)、[`2026-08-29-mobile-elderly-design.md`](./2026-08-29-mobile-elderly-design.md) 与 [`2026-09-22-card-scifi-fx-design.md`](./2026-09-22-card-scifi-fx-design.md) 的**增补规格**，只描述新增的深色皮肤层。除第 5 节明确修订的条款外，原规格其余部分继续有效。

## 1. 背景与目标

用户提出「网站是否可以加个背景色或背景图，科幻的」。评估后发现两件事：

1. 站点当前是一套经论证的**浅色适老配色**，且 `--bg` 已被 `contrast.test.js` 钉死在近白区（实测：`#f5f6f8` 对金色星标 4.5342，`#f6f6f6` 4.5369，而 `#eef0fb` 4.3176、`#e8ecfa` 4.1582、`#e3e7f7` 3.9784、`#0b1020` 3.8614 全部跌破 4.5 红线）。因此**「改背景色」这条路被适老基线封死**，能动的只有「背景层」。
2. 用户想要的「科幻」在浅色底 + 不透明卡片布局下收益有限（既有坑：`particles.js` 因被卡片遮挡而收益为零）。要真正拿到科幻观感，必须走整站深色。

用户在三方案（浅色科幻底纹 / 深色科技顶带 / 深色主题重构）中**选择深色主题重构**，并进一步确定：

- **浅色仍为默认，深色为可手切皮肤**（保住已审计的浅色兜底）；
- **深色下顶栏变深，logo 加徽章底板**（零素材方案）。

成功标准：

- 浅色模式（默认）：与现状**逐像素等价**，`contrast.test.js` 全部断言不改、仍通过。
- 深色模式：全部文字/控件对比度 ≥ 4.5:1（WCAG AA），实测值见第 4 节。
- 切换：顶栏 44×44 按钮，点击即时生效，刷新后保持；刷新时**无浅色闪烁**。
- 手机 375px：不产生横向滚动，顶栏保持既有两行式布局。
- `prefers-reduced-motion: reduce`：切换无动画（本设计不加过渡，天然合规）；既有 FX 行为不变。
- JS 未执行（脚本失败）：`html` 无 `data-theme` → 完全按浅色渲染，站点功能不受影响。

非目标：不改任何字号、触控尺寸（切换键自身除外，为 ≥44px）、布局位置；不引入第三方库；不引入背景图片文件；不改动扫描器规则。

## 2. 关键决策记录

| 决策项 | 结论 | 理由 |
|---|---|---|
| 皮肤放哪 | **新增 `site/css/theme-dark.css`，`style.css` 的 `:root` 一字不改** | 把已审计的浅色基线物理隔离，浅色零回归；深色规则全部带 `html[data-theme="dark"]` 前缀，不可能泄漏到浅色 |
| 默认主题 | **浅色**，仅显式点击才切深色 | 老年用户可预期性优先；避免"系统开了深色，网站突然变黑" |
| 是否跟随系统 | **不跟随 `prefers-color-scheme`** | 同上。多一层分支会同时扩大测试面 |
| 卡片质感 | **纯实色，不用 `backdrop-filter` 磨砂玻璃** | ① 低端安卓/老年机易掉帧；② 磨砂依赖背景有内容才可见；③ 实色 computed 背景确定，验收脚本可精确断言 |
| 背景图片 | **不引入任何图片文件** | 与 CSS 渐变层视觉等价（同样被不透明卡片遮挡），却多一份资源、请求与缓存；CSS 层还能天然响应 `prefers-reduced-motion` |
| 切换动画 | **不加 `transition`** | 瞬间切换最简单，且天然满足 `prefers-reduced-motion`，无需再加关闭块 |
| logo 处置 | **深色下给 `logo.png` 加圆角 + 外发光徽章底板** | `logo.png` 是不透明米底 + 深红书法字位图，CSS 无法把米底变透明（`invert`/`multiply` 都会连字一起毁掉）。其自身米底即徽章填充，故**不加 `padding`**（`style.css` L14 有全局 `box-sizing: border-box`，加 padding 会压缩 36px 高度盒） |
| 占位图处置 | **属性选择器 `img[src$="placeholder.svg"]` 加滤镜** | `assets/placeholder.svg` 是浅底 `#eef0f4`，深卡上是亮块；但整图压暗会连**真实封面**一起压暗。属性选择器只命中占位图 |
| 存储键 | `xmyd.theme` | 沿用既有 `xmyd.*` 规范（`xmyd.progress`/`xmyd.favorites`/`xmyd.resume`/`xmyd.counts`） |
| 令牌定义位置 | 皮肤文件内用 `html[data-theme="dark"]` 覆盖 | 有意**扩展**既有约定「FX 层不得定义 `:root` 配色变量」：皮肤层引入第二套**同样受对比度守护约束**的令牌，并配套新增 `theme-dark.test.js` |

## 3. 文件结构（增补）

| 文件 | 状态 | 职责 |
|---|---|---|
| `site/css/theme-dark.css` | **新增** | 皮肤层：深色令牌覆盖 + 组件深色补偿 + 深色背景装饰层。整块删除 + 还原 3 个文件即完全回滚 |
| `site/js/theme.js` | **新增** | ES module：`THEME_KEY` 常量 + `getStoredTheme(storage)` + `applyTheme(root, theme)` + `toggleTheme(root, storage)` + `initThemeToggle()` |
| `site/index.html` | 修改 | `<head>` 加一行 `<link>`（晚于 `cardsfx.css`）+ 3 行防闪烁内联脚本；`.search` 外包 `.topbar-right`，内含 `#theme-toggle` |
| `site/js/main.js` | 修改 | 一行：调用 `initThemeToggle()` |
| `site/css/style.css` | 修改（**仅新增，不改任何既有颜色**） | `:root` 新增 `--on-accent:#ffffff`；5 处 `#fff` → `var(--on-accent)`；新增 `.topbar-right` / `.theme-toggle`；改写手机媒体查询里 `.search` 的定位规则（目标元素改为 `.topbar-right`） |
| `site-tests/theme-dark.test.js` | **新增** | 深色对比度守卫 + 皮肤隔离性 + 接线与触控尺寸 |
| `site-tests/contrast.test.js` | **不变** | 浅色基线守护原封不动 |
| `tools/fx-cdp-acceptance.mjs` | 修改 | 既有 43 项不动；新增 P5 深色阶段 |

## 4. 令牌表（浅色不动 / 深色新增）

深色值全部按 `contrast.test.js` 同一套 WCAG 相对亮度公式独立实测：

| 令牌 | 浅色（保持原值） | 深色（新增） | 深色实测对比度 |
|---|---|---|---|
| `--bg` | `#f5f6f8` | `#0b1020` | — |
| `--card` | `#ffffff` | `#141a30` | — |
| `--text` | `#2b2f36` | `#e8ebf4` | **14.44** / `--card` |
| `--muted` | `#5a626e` | `#a6adc0` | **7.67** / `--card` |
| `--accent` | `#6a5ae0` | `#8b7cf6` | **5.17** / `--card` |
| `--accent-deep` | `#4f42b8` | `#b9aefc` | **7.76** / `--accent-soft` |
| `--accent-soft` | `#efecfb` | `#1c2242` | — |
| `--gold` | `#8a6d1a` | `#e0b552` | **8.93** / `--card` |
| `--border` | `#d8dce4` | `#2a3352` | — |
| `--on-accent` | `#ffffff`（本次新增） | `#0b1020` | **5.69** / `--accent`、**9.49** / `--accent-deep` |
| 错误红（皮肤层覆盖，非令牌） | `#b04a4a` | `#f0a0a0` | **9.23** / `--bg`、**8.39** / `--card` |

`--radius`、`--bar-h` 不变；手机媒体查询里的 `:root { --bar-h: 60px }` 不受影响。

**反例记录**：深色下若沿用「白字在紫底」，实测仅 **3.33** —— 不达标。这就是浅色站的标准做法在深色主题里必须反转的原因，也正是 `--on-accent` 存在的作用。

## 5. 组件深色补偿清单

| 项 | 浅色现值 | 深色下的问题 | 处置 |
|---|---|---|---|
| `.card:hover` / `.cat-card:hover` 投影 | `0 4px 16px rgba(0,0,0,.08)` | 黑投影在深底上完全不可见 | 改 `0 6px 20px rgba(0,0,0,.5)` + 亮描边 `0 0 0 1px rgba(139,124,246,.18)` |
| `.to-top` 投影 | `0 4px 12px rgba(0,0,0,.15)` | 同上 | 同上处理 |
| `.search` | 无背景声明 → 浏览器默认**白底** | 深色下是刺眼白框 | 补 `background: var(--card); color: var(--text); border-color: var(--border)` |
| `.list-head select` | 无背景声明 → 默认白底 | 同上 | 同上 |
| `.pb-progress input[type=range]` | 原生浅色轨道 | 与深色不协调 | `accent-color: var(--accent)` |
| **紫底白字 5 处**：`.now-tag`(L77)、`.pager button.on`(L105)、`.pb-controls #pb-play`(L121 与 L250)、`.pb-mini #pb-mini-play`(L220) | 白字 | **3.33 不达标** | 改为 `var(--on-accent)` |
| **深色遮罩上的白字 6 处**：`.card.playing .thumb::after`(L75)、`.lb-msg`(L172)、`.lb-title`(L179)、`.lb-btn`(L183)、`.video-close`(L202)、`.pf-cover-play`(L240) | 白字 | 深色遮罩上**必须保持白色** | **不改**。全局替换 `#fff` 会让灯箱/视频浮层在深色下变成暗底暗字（实测 `style.css` 共 11 处 `color:#fff`，只有 5 处属紫底） |
| `.pb-cover` 外圈双环 `#c9c3f0` | 浅紫环 | 深色下过亮 | 深色覆盖为 `#3a3268` |
| `.brand-logo` | 米底红字位图 | 浅色方块突兀 | 深色下 `border-radius: 8px` + `box-shadow: 0 0 0 1px rgba(139,124,246,.35), 0 0 14px rgba(139,124,246,.25)`；不加 padding |
| `img[src$="placeholder.svg"]` | 浅底 `#eef0f4` + 灰音符 | 深卡上一块亮块 | 深色下 `filter: brightness(.3) saturate(.5)`（只命中占位图，真实封面不受影响） |
| `cardsfx.css` 硬编码紫 | `#6a5ae0` + 3 个 `rgba(106,90,224,…)` | 深色下偏暗 | 皮肤层覆盖为 `#8b7cf6` 系 |
| 遮罩类：`.lightbox rgba(0,0,0,.88)`、`.thumb::after rgba(0,0,0,.3)`、`.lb-bar` 渐变、`.video-close`、`.pf-cover-play` | 深色遮罩 | **无需改动**（深色主题下更协调） | 不动 |
| `.lb-count #ccc`、`.lb-btn rgba(255,255,255,.14)` | 灯箱内 | 灯箱本就是深色遮罩 | 不动 |
| `tests/`、扫描器 | — | — | 不动 |

## 6. 切换控件与持久化

**结构（`index.html`）**

```html
<div class="topbar-right">
  <input id="search-input" class="search" type="search" placeholder="搜索标题…" aria-label="搜索">
  <button id="theme-toggle" class="theme-toggle" type="button" aria-pressed="false" title="切换深色模式">🌙</button>
</div>
```

**防闪烁内联脚本**（`<head>` 内，紧接 `theme-dark.css` 的 `<link>` 之后；与既有 `LA.init` 内联脚本同位置，有先例）：

```html
<script>
try { if (localStorage.getItem('xmyd.theme') === 'dark') document.documentElement.dataset.theme = 'dark'; } catch (e) {}
</script>
```

**`site/js/theme.js`**：导出 `THEME_KEY = 'xmyd.theme'`、`getStoredTheme(storage)`（读失败返回 `'light'`，存储不可用静默降级）、`applyTheme(root, theme)`（只负责 `root.dataset.theme` 与按钮 `aria-pressed`/`title`/图标）、`toggleTheme(root, storage)`、`initThemeToggle()`（绑定 `#theme-toggle` 的 click）。`main.js` 末尾一行调用 `initThemeToggle()`。

**交互约定**

| 项 | 约定 |
|---|---|
| 触控尺寸 | `.theme-toggle` 44×44（适老红线），`flex: 0 0 auto` 防被挤压 |
| 图标 | 浅色显示 🌙（动作：切深色）；深色显示 ☀️（动作：切浅色） |
| 无障碍 | `aria-pressed` 表示"当前是否为深色"；`title` 描述将执行的动作；`type="button"` |
| 唯一事实来源 | `documentElement.dataset.theme`，CSS 只认这一个属性 |
| 持久化 | `localStorage['xmyd.theme']`，值 `'dark'` / `'light'` |
| 过渡动画 | **无**（不加 `transition`） |

**响应式**：桌面沿用既有三列 grid（`1fr auto 1fr`），`.topbar-right` 占第 3 列（`justify-self: end`），搜索框 260px 不变。手机（≤780px）保持两行式：`.topbar-right` 取代原 `.search` 占据第 2 行全宽，内部 `display: flex`，`.search` 改 `flex: 1; width: auto; min-width: 0`，按钮 44px 固定。

## 7. 无障碍与适老合规（逐条对照既有红线）

| 红线 | 本设计的合规方式 |
|---|---|
| 尊重 `prefers-reduced-motion` | 主题切换**不加任何过渡动画**；`cardsfx.css` 既有 reduce 关闭块不动；皮肤层不新增任何动画 |
| 不破坏对比度守护 | `style.css` 的 `:root` 浅色令牌一字不改 → `contrast.test.js` 原封通过；深色令牌由新增 `theme-dark.test.js` 用同一公式守护（第 4 节 7 组实测值） |
| 特效纯装饰，不改字号/触控/布局 | 皮肤层不改任何 `font-size`、`padding`、`margin`、尺寸；唯一新增的可交互元素（切换键）为 44×44；桌面三列 grid 与手机两行式顶栏结构均保持 |

补充：`html` 无 `data-theme` 时（JS 失败、无痕模式）完全按浅色渲染；`localStorage` 读写全部 try/catch，存储不可用时切换仍在当次会话生效（只是不持久化）。

## 8. 深色背景质感

深色 `body` 在 `--bg: #0b1020` 实色之上叠加**纯静态、零 JS、零重绘**装饰层（与浅色侧 `cardsfx` 同一套手法，不引入图片）：

- 4 个星点（`radial-gradient` 1.3~1.8px 白点，`no-repeat`，固定位置）
- 48px 科技网格（`linear-gradient` 1px 线，`rgba(139,124,246,.07)`）
- 双极光（右上亮紫 `rgba(139,124,246,.22)`、左下青 `rgba(56,182,214,.16)`）
- 统一 `background-attachment: fixed`；≤780px 降级为 `scroll`（iOS 对 fixed 背景有性能问题）

卡片保持纯实色 `#141a30` + `border: 1px solid rgba(139,124,246,.14)`，深度感靠描边与投影，不用磨砂。

## 9. 测试规格

**`site-tests/theme-dark.test.js`（新增）** —— 纯 Node、无浏览器：

1. **深色令牌存在性**：解析 `theme-dark.css` 的 `html[data-theme="dark"]{…}` 块，断言第 4 节 10 个令牌全部有 `#rrggbb` 值。
2. **深色对比度 7 条**（同一套公式）：`text/card ≥ 4.5`、`muted/card ≥ 4.5`、`accent/card ≥ 4.5`、`gold/card ≥ 4.5`、`accent-deep/accent-soft ≥ 4.5`、`on-accent/accent ≥ 4.5`、`on-accent/accent-deep ≥ 4.5`。
3. **错误红**：断言皮肤层的错误红覆盖值与 `--bg` 对比度 ≥ 4.5。
4. **皮肤隔离性**：断言 `theme-dark.css` **不出现** `:root` 选择器；断言该文件所有规则选择器均含 `html[data-theme="dark"]`（防泄漏到浅色模式）。
5. **浅色基线未被动**：断言 `style.css` 的 `:root` 中 `--bg`/`--card`/`--text`/`--accent`/`--accent-deep`/`--gold` 值等于白名单硬编码值。
6. **`--on-accent` 接线**：断言 `style.css` 的 `:root` 有 `--on-accent:#ffffff`；断言 4 条紫底选择器（`.now-tag`、`.pager button.on`、`.pb-controls #pb-play`、`.pb-mini #pb-mini-play`，共 5 处声明）已改用 `var(--on-accent)`；同时断言 **6 条深色遮罩选择器仍保留 `color: #fff`**（`.lb-msg`、`.lb-title`、`.lb-btn`、`.video-close`、`.pf-cover-play`、`.card.playing .thumb::after`），防止被全量替换误伤。
7. **触控尺寸**：断言 `style.css` 的 `.theme-toggle` 声明 `width: 44px` 与 `height: 44px`。
8. **接线**：断言 `index.html` 含 `id="theme-toggle"` 与 `aria-pressed`，且 `theme-dark.css` 的 `<link>` 晚于 `cardsfx.css`；断言防闪烁内联脚本在 `<head>` 内且在 `<link>` 之后；断言 `main.js` 调用 `initThemeToggle`。
9. **存储键一致性**：断言 `theme.js` 中 `THEME_KEY` 为 `'xmyd.theme'`。

**`site-tests/contrast.test.js`**：不改。

## 10. 浏览器验收（`tools/fx-cdp-acceptance.mjs`）

既有 **P1~P4 共 43 项不动**（浅色仍是默认，期望色 `rgb(106, 90, 224)` 不变）。新增 **P5 深色阶段**：

1. 浅色默认：`documentElement.dataset.theme !== 'dark'`，`body` 背景 `rgb(245, 246, 248)`。
2. `#theme-toggle` 存在且 `offsetWidth/offsetHeight === 44`。
3. 真实点击后：`dataset.theme === 'dark'`、`aria-pressed === 'true'`、`body` 背景 `rgb(11, 16, 32)`。
4. 卡片实色：`.card` / `.cat-card` computed `backgroundColor === 'rgb(20, 26, 48)'`。
5. `--on-accent` 生效：`getComputedStyle(document.documentElement).getPropertyValue('--on-accent').trim() === '#0b1020'`，且 `#pb-play`（静态存在于 `index.html`，`display:none` 不影响 computed 计算）的 computed `color === 'rgb(11, 16, 32)'`。
6. 深色下 FX 层取到亮紫：桌面悬停 `.card` 后其 computed `border-color === 'rgb(139, 124, 246)'`（即 `#8b7cf6`；浅色下同一断言为 `rgb(106, 90, 224)`，两套期望分离）。
7. 持久化：`Page.reload` 后仍为深色、按钮仍 `aria-pressed=true`。
8. 再点击回浅色：`dataset.theme` 恢复、`body` 背景回 `rgb(245, 246, 248)`。
9. 手机 375×812 深色：`scrollWidth === 375`（无横向滚动），`.theme-toggle` 仍在视口内且 44px。
10. 深色下占位图：`img[src$="placeholder.svg"]` 的 computed `filter !== 'none'`。

## 11. 发布与回滚

部署指南升 **v1.2**：

- **新增 2 个站点文件**：`site/css/theme-dark.css`、`site/js/theme.js`
- **修改 3 个站点文件**：`site/css/style.css`、`site/index.html`、`site/js/main.js`
- 测试与文档单列（`site-tests/theme-dark.test.js`、本规格、计划、部署指南）
- **无需改 IIS/MIME**（无新类型）、无需重扫、无需重启
- 发布清单给出 SHA-256 前 12 位与校验命令

回滚：删除 `theme-dark.css` 与 `theme.js`；还原 `style.css`、`index.html`、`main.js`。因皮肤层完全独立，仅删 `theme-dark.css` 即可让站点退回浅色（此时按钮仍在但点击无效——故完整回滚须同时还原 `index.html` 与 `style.css`）。

## 12. 风险与有意接受的取舍

| 项 | 说明 |
|---|---|
| 两套主题 = 两套验证面 | 已通过"浅色基线零改 + 深色新增独立测试"把浅色回归风险压到零；代价是新增 9 组测试与 P5 阶段 |
| 深色对老年用户的可读性 | 深色 7 组实测均 ≥4.5（多数 ≥5），但深色环境光下的实际阅读体验因人而异；因此**浅色保持默认**，深色为主动选择，不满意可一键切回 |
| 无痕/禁用存储场景 | 切换仅当次会话生效，刷新回浅色；已记录为可接受行为 |
| `logo.png` 徽章底板 | 深色下它会是一块"亮底徽章"而非透明 logo。这是零素材约束下最干净的处置；日后若有透明底亮色版 logo，只需替换该文件并删除这条覆盖 |
| 未做自动切换 | 不跟随系统、不按时间自动切换（明确非目标） |

## 13. 变更记录

| 日期 | 变更 |
|---|---|
| 2026-09-23 | 初版：确立"浅色默认 + 可手切深色皮肤"架构、深色令牌实测值、组件补偿清单、测试与验收规格 |
