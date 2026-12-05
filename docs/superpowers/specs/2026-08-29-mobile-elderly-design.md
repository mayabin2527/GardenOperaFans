# 戏迷园地 手机端适老化优化 设计

> 状态：已确认（2026-08-29 用户批准设计）
> 基于：[主规格](2026-08-27-opera-fans-garden-design.md)（v1 完成）+ Task 17 断点续播开关与移动端适配

## 1. 概述

面向老年戏迷的手机端适老化优化，三项变更：顶部导航改为 Tab 栏（图标 + 高亮放大）、首页"按剧种浏览"提前到顶部并改为大字卡片、全站高对比度配色（WCAG AA：文字与背景对比度 ≥ 4.5:1，杜绝浅灰文字）。

**适用边界**：三项均为全局生效（桌面与手机一致），不增加"标准/适老"切换开关；每页条数（50）与信息密度不变。

## 2. 顶部 Tab 栏导航

- 结构：`index.html` 的 `<nav class="nav">` 内改为两个 Tab 链接：
  - `<a href="#/" data-nav="home">🏠 首页</a>`
  - `<a href="#/favorites" data-nav="favorites">❤️ 收藏</a>`
  - 图标为 emoji 字符（无需额外资源），图标与文字间距约 6px
- **选中态**（`.nav-tab.active`，由 main.js `updateNav` 现有逻辑维护）：
  - 背景：`--accent-soft` 胶囊（圆角 999px）
  - 文字：`--accent-deep` 加粗（font-weight 700）
  - **放大 1.2 倍**：`transform: scale(1.2)`（不改变布局占位，避免文字换行/溢出）
  - 过渡动画 0.15s（transform + color）
- 未选中态：`--muted` 文字（新加深配色后 ≥4.5:1），无背景
- Tab 间距 gap 10px；顶栏 `.topbar` 改 grid 三列（`1fr auto 1fr`）：品牌左、**Tab 栏水平居中**、搜索右
- 手机（≤780px）顶栏两行式：**第一行品牌 + Tab 栏**（Tab 居中于品牌右侧剩余空间），**第二行搜索框全宽**（`grid-column: 1 / -1`，搜索位于 Tab 栏下方）；Tab 触控高度 44px（`padding: 12px 16px`）

## 3. 首页"按剧种浏览"前置 + 大字卡片

- **首页渲染顺序调整**：`home.js` 中"按剧种浏览"区移至"最近添加"之前（即首页顶部第一区块）
- 剧种区样式由胶囊（`.pill`/`.cat-pills`）改为**大卡片网格** `.cat-grid`：
  - `display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px;`
  - 每张卡片 `.cat-card`：白底、圆角 12px、描边、内边距 14px，点击进入 `#/category/<剧种>`
  - 内容自上而下：**剧种名（17px 加粗，`--text`）→ 数量（13px，`--muted`，格式"N 条"）**，不加图标——剧种标签直接取自当前 index.json 实际读取到的分类（`ctx.categories`），不内置任何图标映射
- 移除 `.pill` / `.cat-pills` 样式与渲染（首页是唯一使用处，避免死代码）
- 首页交互委托逻辑不变（`.cat-card[data-cat]` 替代原 `.pill[data-cat]` 选择器）

## 4. 高对比度配色（WCAG AA）

`style.css` `:root` 变量调整（白底对比度按 WCAG 相对亮度公式实测）：

| 变量 | 新值 | 用途 | 白底对比度 |
|---|---|---|---|
| `--text` | `#2b2f36`（不变） | 主文字 | 13.5:1 |
| `--muted` | `#5a626e` | 次要文字（meta、时间、未选中 Tab 等） | 6.2:1 |
| `--accent` | `#6a5ae0`（不变） | 主点缀色；accent 底白字（播放主键）5.0:1 | 5.0:1 |
| `--accent-deep` | `#4f42b8`（新增） | 徽标/选中 Tab 文字（accent-soft 底 6.4:1、白底 7.5:1） | 7.5:1 |
| `--accent-soft` | `#efecfb`（不变） | 浅紫背景 | — |
| `--gold` | `#8a6d1a` | 已收藏星标（原 #e8b04b 仅 1.9:1，严重不达标） | 4.9:1 |
| `--border` | `#d8dce4` | 描边（非文字，清晰度提升） | — |

- 应用点：`--muted` 一处加深，全站 meta/徽标外文字（`.track .meta`、`.card .m`、`.pb-meta`、`.pb-progress` 时间、`.section-label`、搜索框 placeholder 等）自动达标；`.badge` 文字由 `--accent` 改为 `--accent-deep`；`.pb-extra button.on`、`.track .fav`（已收藏）改 `--gold`；未收藏星沿用 `--muted` 新值
- **对比度回归测试** `site-tests/contrast.test.js`（node:test）：
  - 读取 `site/css/style.css` 的 `:root` 变量（正则解析 hex）
  - 实现 WCAG 相对亮度与对比度函数
  - 断言组合均 ≥ 4.5:1：白底 vs text/muted/accent/accent-deep/gold；accent-soft 底 vs accent-deep；accent 底 vs 白
  - 防止未来配色改动破坏适老对比度

## 5. 测试与验证

- 单测：前端 19 → 20（新增 contrast.test.js，内含全部对比度断言）；扫描器 28 不受影响
- 浏览器验收（手机视口 ≤780px + 桌面回归）：
  1. Tab 栏：🏠/❤️ 图标可见，选中项高亮 + 放大 1.2 倍 + 加粗，切换正确（首页/收藏/分类/搜索页选中态正确回落）
  2. 首页顺序：剧种浏览在最近添加上方；卡片按当前索引实际剧种标签展示，含大字剧种名与数量；点击进入对应分类
  3. 配色：全站无浅灰文字（对比度由单测保证），徽标/收藏星/播放主键视觉正常
  4. 桌面回归：布局无错乱，播放条/列表/搜索/收藏功能正常

## 6. 不做的事

- 不加字体大小手动调节开关、不加"标准/适老"模式切换
- 不改变每页条数（50）、不新增信息降载（用户未要求，YAGNI）
- 不改扫描器、不改数据模型、不改播放器行为

## 7. 最近添加区优化（追加，2026-08-30 用户确认）

- **缩略图文字占位**：无封面图（`item.cover` 为空）的条目，缩略图区显示**文件名（title）前 4 个字**的大字占位：26px 加粗、`--accent-deep` 深紫、浅紫（`--accent-soft`）底，居中；有封面正常显示封面图；不再使用 placeholder.svg 占位（该文件保留给播放条引用）
- **上下滑动排版**：`.recent-row` 由横向滚动改为垂直列表——行式卡片（左缩略图 100×100 + 右标题/分类·时长），`grid-template-columns: repeat(auto-fill, minmax(320px, 1fr))`：手机 1 列、宽屏 2-3 列，整页自然上下滚动；标题 15px（600）、meta 13px muted；**标题（文件名）完整展示**（`white-space: normal; overflow-wrap: anywhere`，无省略号，长标题可换行，卡片高度自适应）
- 改动文件：`site/js/views/home.js`（cardHtml）、`site/css/style.css`（.recent-row/.card 系列）
- 浏览器验证：375/555px 单列垂直（行距 132px、无横向滚动）、1280px 3 列、12 卡占位文字与标题前 4 字 100% 一致、点击播放条正常

## 8. 分类列表适老化与爱心收藏（追加，2026-08-30 用户确认）

- **列表适老化**（`.track`，分类页/收藏页共用）：字号 14→16px、标题 600 加粗、行距加大（padding 14px 16px，行高 54px+）、行间 1px `--border` 分隔线（弱化对 hover 高亮的依赖）、badge 11→13px、meta 12→13px、icon 20→22px；手机媒体查询 padding 14px 12px，标题完整展示规则不变
- **收藏按钮爱心化**：列表 `.track .fav` 与播放条 `#pb-fav` 由 ★/☆ 改为 **❤️（U+2764，已收藏）/ ♡（U+2661，未收藏）**——实心红心天然红色、空心白心用 CSS 着色（列表 gold、播放条 muted）；24px 大字符 + `padding:10px; margin:-10px; display:inline-block; min-width:44px; text-align:center` 保证触控区 ≥44×44px（♡ 窄字形需 min-width 兜底）；空态文案同步（"点列表里的 ♡ 试试"）
- **搜索框防 iOS 聚焦缩放**：`.search` font-size 14→16px（iOS Safari 对 <16px 的 input 聚焦自动缩放页面；16px 起不触发），不动 viewport（不加 maximum-scale，WCAG 反对锁定缩放）
- 改动文件：`site/css/style.css`（.track 系列/.search）、`site/js/views/render.js`、`site/js/player.js`、`site/index.html`（pb-fav 初始字符）、`site/js/views/favorites.js`（空态文案）
- 浏览器验证：桌面/手机 fav 触控区 44.0×44.0px（修复前 ♡ 态仅 36.4px）、♡→❤️ 点击切换与刷新持久、播放条同步、行高 55-56px、搜索框 16px 聚焦 visualViewport.scale=1 无跳动、无横向滚动、控制台零错误

## 9. 剧种图标、列表卡片化与创建日期展示（追加，2026-08-31 用户确认）

- **剧种卡片随机图标**（首页"按剧种浏览"）：`.cat-card` 顶部加 40px emoji 图标（池：🎭🎶🎤🏮🥁🎻🎬📀🎪🎧🎷🪕，共 12 个），**每次刷新随机**（`Math.random`，用户指定）；卡片内容居中（text-align: center）；`aria-hidden` 装饰图标
- **列表卡片化**（分类页/收藏页，用户确认两处一起改）：`trackRowHtml` 输出与首页"最近添加"相同的 `.card` 结构——左缩略图 100×100（无封面文字占位）+ 右标题/`分类 · 时长 · 创建日期` meta/续播徽标 + 右端收藏爱心 ♡❤️；`#track-list` 改 grid `repeat(auto-fill, minmax(320px, 1fr))`（手机 1 列/宽屏 3 列）；`.track` 行式样式全部删除；`.badge`/`.fav` 样式迁移至 `.card`
- **时长展示修正**：视频条目也显示时长（`formatDuration(item.duration)` 优先，无则降级"视频"；原视频恒显"视频"）；时长位在首页与两列表统一
- **创建日期字段**：扫描器 `buildItem` 新增 `created`（`Math.floor(stat.birthtimeMs/1000)`，Windows NTFS 可靠），TDD 红→绿（item.test.js 断言先行）；前端 `formatRelativeTime(item.created ?? item.mtime)` 降级兼容旧索引；演示 index.json 补 created（mtime 回拨 0-7 天）
- **首页监听器作用域限定**（回归修复）：`renderHome` 的 #app 常驻点击委托原先全局拦截 `[data-fav]`/`.card[data-id]`，卡片化后与分类页/收藏页 `bindTrackList` 双重处理（收藏被 toggle 两次致 DOM 与 localStorage 不同步、播放队列被覆盖为单条）——修复为仅响应 `.recent-row` 内卡片与 `.cat-card`
- 改动文件：`scanner/lib/item.js`、`scanner/test/item.test.js`（断言）、`site/js/views/home.js`、`site/js/views/render.js`、`site/css/style.css`、`site/index.json`（演示数据补 created）
- 浏览器验证：剧种图标 8 卡随机（刷新 6/8 变更）、fav 触控 44×44px、meta 三段（分类·时长·创建日期、created 生效如"5天前"）、分类/收藏页卡片式 3 列、收藏切换与刷新持久（复验通过：无双重切换）、收藏页取消不复活、⏭ 队列完整、手机单列无横向溢出、控制台零错误

## 10. 缩略图前 6 字、标题适老化与置顶按钮（追加，2026-08-31 用户确认）

- **缩略图文字占位扩至前 6 字**：所有列表（首页"最近添加"/分类页/收藏页）无封面缩略图 `.ph` 由文件名前 4 字改为**前 6 字**（`slice(0, 6)`，空串兜底"曲目"），首页与两列表统一；实测 12/12、3/3、5/5 逐条匹配
- **"按剧种浏览"改名"按爱好浏览"**：首页区块标题文案修改（数据仍为剧种分类，仅文案，用户指定）
- **区块标题适老化**：`.section-label`（"按爱好浏览"/"最近添加"共用）13px → **16px、600 加粗**，margin 24/12（--muted 6.2:1 对比度不变）
- **置顶悬浮按钮**：`#to-top`（48px 圆形、⬆️ 24px、--card 底 + 1px 描边 + 阴影、z-index 25、`touch-action: none`）；默认右下角 `right/bottom: 16px`，**播放条显示时自动上移**（`.player-bar:not(.hidden) ~ .to-top` 兄弟选择器：桌面 bottom 88px、移动端 176px，实测不重叠）；**点击平滑回顶**（`scrollTo({top:0,behavior:'smooth'})`）；**支持拖拽移动**（pointer 事件 + setPointerCapture，位移 >4px 判定拖拽不触发回顶，left/top 定位并钳制边界 ≥8px，拖拽后不再跟随播放条）；适老触控 48×48 达标
- 改动文件：`site/js/views/home.js`、`site/js/views/render.js`、`site/css/style.css`、`site/index.html`（按钮元素）、`site/js/main.js`（initToTop）
- 浏览器验证：ph 前 6 字逐条吻合、section-label 16px/600、按钮 48×48 点击回顶（scrollY 500→0、smooth 参数捕获确认）、拖拽移动不触发回顶且边界钳制 [8,499,8,635]、播放条联动 88/176px 不重叠、手机无横向溢出、控制台零错误

## 11. 顶栏品牌文字替换为 Logo（追加，2026-08-31 用户确认）

- 顶栏 `.brand` 由文字"戏迷园地"替换为 `<img class="brand-logo" src="logo.png" alt="戏迷园地">`（logo.png 位于 site 根目录，原图 882×369，用户提供）
- `.brand-logo`：`display: block; height: 36px; width: auto`（按高 36px 等比缩放至约 86px 宽，避免大图撑高顶栏）；alt 保留文字兜底（无障碍），`.brand` 原 color 保留供 alt 文字兜底
- 改动文件：`site/index.html`、`site/css/style.css`、`site/logo.png`（新增发布文件）
- 浏览器验证：桌面 logo 36×86.05px（比例 882:369）、topbar 高 61px 无撑高、Tab 居中偏差 0.01px、点击 brand 回首页；手机 375px 与 Tab 同行 centerY 偏差 0、无横向溢出；logo.png 三上下文 200、控制台零错误

## 12. 图片扫描与查看支持（追加，2026-09-02 用户确认：实施 / 同名封面图跳过不入库 / 灯箱+左右翻页）

- **扫描器支持图片类型**：`walk.js` 白名单加 `IMAGE_EXT`（jpg/jpeg/png/gif/webp/bmp，浏览器 `<img>` 原生可显示，无 mpg/wmv 式解码障碍），`mediaType()` 返回新类型 `'image'`；`item.js` 图片条目 `cover` 恒为 null（不做同名封面查找——否则图片会自引用自身）；`scan.js` 图片**跳过 ffprobe**（duration 恒 null），`stats.image` 计数
- **同名封面图跳过**（用户确认策略）：被音频/视频条目作为同名封面引用的图片不单独入库（避免列表出现"音频+封面"双卡，封面仍被音频引用展示）；未被引用的图片（剧照/照片）正常入库；被排除条目的 added/kept 统计同步扣减，removed 基于过滤后集合计算
- **前端展示**：抽取公共函数 `thumbHtml`（图片→原图缩略图、音频/视频→封面、无封面→前 6 字大字占位）与 `typeLabel`（图片→"图片"，音频/视频缺时长兜底）到 render.js，首页与分类/收藏/搜索页卡片统一复用（DRY）；meta 显示"分类 · 图片 · 日期"；图片无进度徽章（从未播放）
- **大图灯箱查看器**（新文件 `site/js/lightbox.js`）：点击图片卡片 → 全屏灯箱（z-index 60 高于播放条 30，`rgba(0,0,0,.88)` 遮罩）；大图居中（max 92vw/80vh）、底部信息条（"分类 · 标题" 18px + 计数 n/m）、←/→ 48px 圆钮在当前列表图片间翻页（首末张禁用）、✕ 48px 右上、Esc / ✕ / 点遮罩（非图区域）关闭；`body.lb-open` 锁定背景滚动；换图间隙 visibility 隐藏防闪烁、加载失败显示"图片加载失败"提示；打开不打断播放器（看图时背景音频可继续）
- **接线与播放队列过滤**：`main.js` 新增 `ctx.openOrPlay(id, list)` 统一入口（图片→灯箱、其余→播放队列）；`playListAndPlay` 过滤 image（防"播放全部"混入；全图时静默返回不打扰当前播放）；首页委托与分类/收藏/搜索视图点击分流；收藏页"播放全部"按钮仅在有音频/视频收藏时显示
- 改动文件：`scanner/lib/walk.js`、`scanner/lib/item.js`、`scanner/scan.js`（+3 测试文件新增用例）、`site/js/views/render.js`、`site/js/views/home.js`、`site/js/lightbox.js`（新）、`site/js/main.js`、`site/js/views/category.js`、`site/js/views/favorites.js`、`site/js/views/search.js`、`site/css/style.css`、`site-tests/render.test.js`（新）、`site/index.json` + `site/demo-img/`（3 张渐变示例图，演示用；真实扫描重跑即被替换）
- 验证：扫描器 33 + 前端 23 测试全绿；浏览器实测——首页前 3 图片卡缩略图为原图（600×400）、meta"图片演示 · 图片 · 今天"、灯箱计数 1/3→3/3 边界禁用、✕/Esc/遮罩三路关闭、音频卡点击不进灯箱照常进播放条、分类页点第 2 张显示 2/3（上下文=全列表）、收藏页图片开灯箱且取消不误开、纯图片收藏时播放全部按钮消失、手机 375px 按钮 48×48 与信息条无重叠无横向溢出、控制台零错误
- 部署提示：生产投放图片到剧种目录后重跑扫描即可（baseUrl /media 下图片直接可访问）；演示数据与 demo-img 目录仅本地演示，真实扫描后 index.json 自动替换
- 后续修订（2026-09-07）：同名封面匹配**忽略扩展名大小写**（如 .JPG/.JPEG）且输出统一小写扩展名；同时 `scan.js` 的**封面图过滤（不入库）也做扩展名大小写无关比对**（`normExtKey`）——否则 findCover 归一小写封面后，大写扩展名的图片条目（url 保留原大写如 .JPG）过滤时对不上，仍会被当作独立图片入库（双卡）；原实现依赖平台 `fs.existsSync` 大小写不敏感行为，在大小写敏感文件系统（Linux/CI 扫描机）会漏识别；均新增单测守护（扫描器 35/35 全绿）；需重跑扫描器重新生成 index.json

## 13. 列表播放选中效果（追加，2026-09-03 用户确认）

- **播放中条目卡片高亮**（所有卡片列表：首页"最近添加"/分类页/收藏页/搜索页）：正在播放条目的 `.card` 加 `.playing`——accent 紫描边 + 淡紫底（--accent-soft）+ 缩略图半透明 ▶ 遮罩 + 标题后深紫实心圆角徽章"🔊 正在播放"（--accent-deep 底白字 13px，与续播徽章同族但实心更醒目）；`aria-current="true"` 供读屏感知；暂停时高亮保留（便于找回继续）；自然播完最后一条保留（点播放条可重播）；无需 .playing 视觉的条目不变
- **状态机**：`main.js` 维护 `ctx.playingId`（null=无当前条目），`syncPlayingCard()` 统一增删高亮/徽章（先清旧卡再标新卡，`.now-tag` 防重复插入），路由重渲染后（route 尾部）同步；`player.js` 三处通知 `ctx.onTrackChange`——`playAt` 成功（列表点击/⏮⏭/自然连播/失败续播均经此）、`playList([])` 空队列隐藏播放条、`onError` 队列清空——后两处传 null 清除全部高亮；徽章/高亮纯 DOM 同步，渲染函数零改动
- 改动文件：`site/js/player.js`（3 处通知）、`site/js/main.js`（ctx.playingId/onTrackChange/syncPlayingCard/route 尾部调用）、`site/css/style.css`（.thumb 加 position: relative、.card.playing 系列、.now-tag）
- 浏览器验证：点击播放四要素全命中（边框 rgb(106,90,224)/底 rgb(239,236,251)/▶ 遮罩/徽章）；分类页队列 ⏭⏮ 高亮跟随正确回跳；暂停保留；切页同步（含正在播放条目的分类页带高亮、不含的整页无高亮且播放条保持）；重复点击同一条目重播无报错；控制台零错误
- 已知边界：首页"最近添加"点卡后 ⏭/⏮ 无反应为既有设计（ctx.playById 单条队列"不连播"），非本改动引入；若需首页卡片也进入整列表队列属独立需求，另行确认

## 14. 手机端播放条迷你/展开双态排版（追加，2026-09-03 用户确认：迷你条 + 展开）

- **背景**：原播放条 ≤780px 三行堆叠实测 151px（占 375×691 屏 21.9%），正在播放卡片被遮 62px；重设计为**常态单行迷你条**
- **常态（迷你条，高 60px）**：从左至右 ▶（accent 实心圆钮）/ 标题 15px 单行截断（点击也可播放暂停，扩大点击区）/ ⏭ 下一曲 / ♡ 收藏 / ▲ 展开；**条顶部 3px accent 只读细进度线**（`#pb-mini-line` 随 timeupdate 更新 width，暂停保留、切曲归零，不占行高）
- **展开态（点 ▲，高 ~149px）**：迷你行隐藏，完整面板恢复原三行布局（封面 44 + 标题/meta + ⏮▶⏭ + 可拖进度条与时间 + ↻ + 音量 + ♡ + **▼ 收起钮**）；面板高度与旧版完全一致，无重复状态源
- **技术实现**：`index.html` 播放条 DOM 重组为 `.pb-mini` + `.pb-full` 两组（原控件原样移入 .pb-full）；桌面（>780px）`.pb-full { display: contents }` 参与原 flex 行、`.pb-mini`/细线/▼ 全隐藏——**桌面布局零变化**；≤780px 默认 `.pb-mini` flex、`.pb-full` none，`.player-bar.expanded` 切显隐并 `height: auto`（内容 149px 撑高）
- **联动基准**：`body.pb-expanded { --bar-h: 151px }`（媒体查询内覆盖 :root 的 60px）——展开时页面留白 padding-bottom 84→175px（滚到底不遮挡末行卡片）、置顶按钮 bottom 76→167px、视频浮层 68→159px 全部自动避让，无需逐条写死；空队列/失败清空隐藏播放条时 `setExpanded(false)` 防 body.pb-expanded 残留
- **双入口状态同步**（同一状态源）：`togglePlay`/`toggleFav` 供面板与迷你条共用；`syncPlayIcons` 同步双 ▶⏸；`syncFavButton`/`updateBar` 同步双 ♡❤️ 与标题；⏭ 双入口同走 playAt；`aria-expanded` 标注展开钮
- **修复记录**：首轮验收发现两处 CSS 缺陷——① `.player-bar.expanded` 未设 height（bar 恒 60px，148px 面板溢出视口、≤810px 高视口下 ▼ 不可点死循环），补 `height: auto`；② 写死 `body.pb-expanded .to-top` 特异性 (0,2,1) 低于 `.player-bar:not(.hidden) ~ .to-top` (0,3,0) 永不生效，改 CSS 变量联动方案根治
- 改动文件：`site/index.html`（播放条 DOM 分组重构）、`site/js/player.js`（迷你条控件接线/双入口/同步/细线）、`site/css/style.css`（.pb-mini/.pb-full 双态 + --bar-h 联动）
- 浏览器验证（375×667 与 1200×800 DOM 实测）：迷你态 bar 60px、按钮全 44×44、细线随播放变宽（2.64→8.66px）；展开态 149px 三行全在视口、行 3 ▼ elementFromPoint 命中可点、to-top 167px 不重叠（间隙 18px）；▼ 收起回 60px 且细线保留展开期间进度（seek 200↔20% 精确）；展开态滚到底 padding 175px 末行卡不被遮；桌面 72px 单行、无迷你行/▲▼/细线、to-top 88px；▶暂停/⏭ 切曲/♡ 收藏双入口双向同步、切曲高亮卡与细线归零、队列末尾 ⏭ no-op、控制台零应用报错
- 注意：style.css 服务器缓存 3600s，旧缓存会使展开态表现为 60px 溢出（假性复现），验收/部署需强刷一次

## 15. 条目播放次数（追加，2026-09-05 用户确认：实施 / 图片也算）

- **计数口径**（用户确认）：**点开就算**——点卡片开始播放/查看即 +1，覆盖全站（首页/分类/收藏/搜索，图片灯箱查看同样 +1）；**不**计“播放全部”批量播放与连播切歌（那是连续播放非点播）；播放失败（文件缺失）的点开也计过，展示按当前索引过滤孤儿键，无害
- **存储**：`localdata.js` 新键 `xmyd.counts` = `{条目id: 次数}`；`bumpCount(id)` +1 并**返回最新次数**（供调用方即时刷新界面），`getCounts()` 全量读取（损坏/非对象降级 `{}`）；try-catch 静默降级同其它键；数据量极小（每条目一个数字）
- **埋点位置（修复后）**：计数只发生在两个单条点播入口——`ctx.openOrPlay`（列表卡片统一入口，图片与非图片都计）与 `ctx.playById`（首页单曲）；`playListAndPlay` 退化为纯播放调度（“播放全部”直接调用它，天然不计）；杜绝“播放全部给首条 +1”误计（首轮验收发现：favorites.js 播放全部显式传 `favs[0].id` 作起点，旧埋点误判为点播）
- **即时反馈**：`main.js` 局部 `bumpCount(id)`——计数后同步 `ctx.counts` 内存映射（整页重渲染不回落）并就地更新当前页全部可见卡片 meta 的“播放 N 次”段（正则去旧尾再拼新值，不整页重渲染，避免打断滚动与播放中状态）
- **展示**：卡片 meta 尾部追加 `· 播放 N 次`（≥1 才显示，0 次/无记录不占位；全站列表同一渲染函数 + 首页 cardHtml 同步）；文字 13px 不变，meta 变长自动换行
- 改动文件：`site/js/localdata.js`（bumpCount 返回新值）、`site/js/main.js`（埋点上移 + 即时反馈）、`site/js/views/render.js`、`site/js/views/home.js`（trackRowHtml/cardHtml meta 段）、`site-tests/localdata.test.js`、`site-tests/render.test.js`（新测试）；计数测试 26/26 全绿（TDD：先红后绿）
- 浏览器验证（localStorage 清零起点）：音频点播 +1 且当前页 meta 点击后立即可见“播放 1 次”（无需刷新）；收藏页“播放全部”后 counts 不变（修复点）；图片灯箱查看 +1 且关闭后 meta 即时更新；重复点播累加 2 次；跨页渲染显示一致不回落；未点过的卡片无“播放”字样；控制台零应用报错
- 注意：浏览器模块缓存会令旧版 localdata.js（bumpCount 无返回值）跑出“播放 undefined 次”假象，硬刷新（Ctrl+Shift+R）即恢复，非代码缺陷

## 16. 手机端全屏播放页（追加，2026-09-07 用户确认：全屏播放页 / 循环+音量条+歌词区 / 不做随机）

- **背景**：§14 的底部三行展开面板（~149px）参考音乐 App 全屏播放页（用户提供参考图）升级为**从底部滑出的近全屏播放页**（`position:fixed; inset:0; z-index:35`，高于播放条30/置顶钮25/顶栏20，低于图片灯箱60）；点迷你条 ▲ 展开，'⬇ 收起'/Esc 收起回迷你条
- **纵向布局**（自上而下）：⬇收起头（含右侧 `#pb-mode` 循环状态指示）/ 圆封面 / 居中曲名+分类 / 进度条（左当前时间、右侧总时长带 "-" 前缀 ::before）/ 歌词区 / 控制行（🔁循环 ⏮ ▶ ⏭）/ 底部音量条（拖拽+静音钮）
- **圆封面**：`.pb-cover` 250px 圆形（`border-radius:50%`+柔和蓝紫双描边环 `--accent-soft`/`#c9c3f0`+浅阴影）；点击封面即播放/暂停（扩大点击区）；`#pf-cover-play` 播放态遮罩（▶/⏸ 半透明圆钮）与 `#pb-play`/`#pb-mini-play` 三处同步
- **循环模式**（新增行为，三态切换）：`#pb-loop` 🔁 none(顺序，默认，播完停)→all(列表循环，🔁 金色 on + 顶部"列表循环")→one(单曲循环，🔂 金色 on + "单曲循环")；`onEnded` 分支：one 重播当前、all 到尾回 0、none 原停止；状态存于 player 内 `loopMode`（不持久化，刷新回默认）
- **歌词/台本区**：当前无真实唱词数据源，居中显示自动摘要占位"分类 · 时长"（用户确认：自动摘要占位）；`.pf-only` 仅手机展开时显示
- **音量静音**：`#pb-volume` 移至全屏页音量条（宽 150px）；`#pb-mute` 切换 🔊/🔇（audioEl.muted）；**拖动音量自动取消静音**
- **保留**：♥ 收藏、↻ 断点续播、进度条拖拽、⏮▶⏭；**不做**：随机播放（用户选择）；现有断点续播/收藏/进度逻辑未变
- **视频条目**：`playAt` 中视频分支自动 `setExpanded(false)`——看视频自动收起全屏页交给视频浮层（避免被 z-index 35 的全屏层覆盖，无需层级博弈）
- **桌面回归**：>780px 保持原单行横幅——`.pb-cover-wrap{display:contents}` 让封面直接参与 flex（与原直排一致）、`.pf-only` 全隐藏（收起头/播放态/歌词/静音钮）、`#pb-collapse` display:none；桌面也多一个 `#pb-loop` 循环钮（激活变金）
- **改动文件**：`site/index.html`（.pb-full 重构为全屏页 DOM：pf-head/pf-cover-wrap/歌词区/循环钮/静音钮）、`site/css/style.css`（全屏布局 + .pf-only + #pb-loop.on + .pf-cover-wrap display:contents）、`site/js/player.js`（loopMode 状态机、setLoop/updateMuteIcon、歌词摘要、封面遮罩同步、视频自动收起、Esc 收起、ui 新增引用）
- 浏览器验证（555×691 手机视口 DOM 实测，媒体以 setup-e2e.js 注入 120s 静音 MP3 blob）：展开后 .pb-full 固定全屏 flex-column/圆封面 250px 圆形/曲名 20px 居中/meta 15px/`#pb-dur` 带"-"/歌词区"京剧 · 9:18"/循环三态 on 金色+顶部指示/静音 🔊→🔇+拖动自动取消静音/封面点击三处播放态同步/双入口同步/⬇收起+Esc 收起/视频条目自动收起全屏页且视频浮层显示/控制台零应用报错；桌面经 CSSOM 移除媒体查询模拟实测：单行横幅、无迷你条/歌词/收起头、循环钮可见可点、布局无错乱

## 17. 站点页脚备案信息（追加，2026-09-18 用户确认：备案号预留 / 不做版权行；当日修订：公安备案改为正式显示 + 警徽占位图标 + 两条竖排对齐）

- **动机**：网站备案要求页脚展示备案号
- **位置**：`index.html` 中 `</main>` 之后、`#video-stage` 之前新增 `<footer class="site-footer">`
  - **必须在 `#app` 之外**：`#app` 每次路由切换被 `innerHTML` 整体重写，放里面会被冲掉；放外面则所有页面常驻、切路由不丢
- **内容（两条备案均正式显示，不是注释）**：① 工信部 `京ICP备00000000号-1` → `https://beian.miit.gov.cn/`；② 公安联网备案 `京公网安备00000000000000号` + 警徽图标 → `https://beian.mps.gov.cn/`；两条均 `target="_blank" rel="noopener"`。均为**占位值/占位图标**，取得真实备案号后替换（替换位置由 HTML 注释标明）——不做版权行（用户未选）
- **警徽图标**：新增 `site/assets/police.svg`（盾形 + 五角星金色占位图，纯文本 SVG，不引入二进制资源）；以 `<img class="police-icon" src="assets/police.svg" alt="" aria-hidden="true">` 引入（图标为装饰，语义由文字承担）；正式备案通过后换成官方警徽图（官方为 png 时改 src 后缀即可）
- **样式**：`.site-footer { display:flex; flex-direction:column; align-items:center; gap:2px; text-align:center; color:var(--muted); font-size:14px; padding:8px 16px calc(var(--bar-h) + 20px) }`
  - 底部内边距复用 `--bar-h`（桌面 72 / 手机 60），实测距固定播放条 20px 不遮挡，无需新增媒体查询覆盖
  - **两条备案的对齐方式：竖排 + 各自水平居中**——父级 flex column + `align-items:center` 保证水平居中；两条链接 `min-height` 恒等 44px → **行高完全一致**，实现严格对齐
  - **刻意不做同行并排**：`京ICP备00000000号-1` 实测宽 168px，`京公网安备…号` 含图标实测宽 247px，合计 415px > 手机 375px 可用宽（减左右内边距仅约 343px），**并排必然折行错位**——这是首轮“没对齐”的根因
  - 链接触控：`display:inline-flex; align-items:center; gap:6px; min-height:44px; padding:0 12px`——适老 44px 标准；**实测纯 padding 方案只有 42.5px（受字体行高影响不可靠），故改用 min-height 精确保证**
  - `.site-footer .police-icon { width:18px; height:18px; flex:0 0 auto }`——图标与文字垂直居中，且不因长文案被压缩
  - hover/focus 转 `--accent-deep` + 下划线
- **顺带修正**：`#player-bar` 由 `<footer>` 改为 `<div>`——原 `#player-bar` 与新增页脚会构成两个 contentinfo 地标；CSS 只用类选择器、JS 用 `getElementById`，改动零风险
- 改动文件：`site/index.html`、`site/css/style.css`、`site/assets/police.svg`（新增，无 JS 变更）
- 验证：前端单测 26/26 保持全绿（无逻辑变更）；配色回归由 `contrast.test.js` 已覆盖 `--muted`
- 浏览器实测（同源 iframe 精确 375×667 / 1280×800）：`.site-footer` 数量恒为 1（首页/收藏/分类/搜索四路由，无重复注入）；备案号文字与 href/target/rel 正确；字号 14px、色 rgb(90,98,110)、居中；padding-bottom 80px(手机)/92px(桌面)；**页脚链接底部与播放条顶部间隙 20px（两种视口均不遮挡）**；滚到底 `elementFromPoint` 命中 `A.icp` 自身；对比度 5.70:1 ≥4.5:1；无横向滚动；`site/js/*.js` 零 error
- 已知边界：手机端展开全屏播放页（§16，`position:fixed; inset:0; z-index:35`）会整屏覆盖页脚——符合"全屏播放页"设计意图，非缺陷；"页脚不被遮挡"仅对迷你条/桌面横幅成立
- 注意：验收环境视口被系统钉在 555×691、截图与 hover 工具失效，故改用**同源 iframe 精确尺寸 + CSSOM 几何实测**（hover 规则经样式表原文与 `--accent-deep` 计算值佐证，未经真实 hover 态实测）
- 第二次验收（同日，两条备案正式显示后，同源 iframe 375×667 / 1280×800）：两条链接 height **均 44px 完全相等**、水平中心差 **0.0078125px**（=1/128px，源于 police 链接分数宽度 246.953125px 的取整，非布局错位）；`a.police.top ≥ a.icp.bottom`（竖排、间距 2px、不重叠）；警徽图标 `naturalWidth=24 naturalHeight=24`（**真实加载成功**、HTTP 200；旧版引用不存在的 police.png 会得 0）、渲染 18×18；375 视口下 `scrollWidth 360 ≤ 375` 无横向溢出、police 链接 height 仍 44（未折行）、right 303 ≤ 375；页脚 `textContent` 无游离文本（首轮手动解注释曾残留可见的 `-->`）；应用代码零 error
- 注意（缓存陷阱）：`http-server -c-1` 只影响新请求，**浏览器里已打开的旧页面不会自动失效**——验收时必须强制重载（ignoreCache）才能看到新 HTML/CSS，否则会基于旧 DOM 得出假阴性结论

## 18. 页脚版权说明 + 站名改为「学习园地」（追加，2026-09-21 用户确认）

- **需求**：① 页脚增加版权说明（说明站内内容部分来自网络、部分为个人收藏）；② 站名由「戏迷园地」改为「学习园地」
- **版权说明位置**：`.site-footer` 内、**两条备案号上方**（备案号按惯例留在页面最底部）；与备案同为 `#app` 之外 → 全路由常驻
- **文案**（单段 `p.copyright`）：`本站内容部分来自网络搜集，部分为个人收藏，仅供戏迷个人欣赏与交流，不作商业用途。如涉版权问题，请联系邮箱删除：`，其下一行为邮箱链接
  - 文案中「戏迷」指**受众**（戏曲爱好者）而非站名 → 站名改「学习园地」后该词**保留不改**（用户未要求调整）
- **邮箱为占位** `xxxxxx@example.com`：`example.com` 是 IANA 保留域（保证不可达）→ **不会误发到陌生人邮箱**；HTML 注释标明取得后需同时替换 `mailto:` 地址与链接文字**两处**
- **邮箱单独成行、做块级链接（关键取舍）**：复用既有 `.site-footer a { min-height:44px }` → 触控高**实测 44.000px 达标**；若改为句内内联链接，触控高仅约 30px（虽合 WCAG 2.5.8「行内目标」例外，但违背 §17 确立的 44px 约定）
- **样式**：`.site-footer .copyright { max-width: 34em; line-height: 1.75; margin: 0 0 2px }`
  - 桌面实测宽 **476.000px**（=34em×14px，精确命中）→ 避免整句被拉成整行难以阅读；手机可用宽 328px < 476，`max-width` 不生效，宽度 328px
  - 字号 14px、色 `rgb(90,98,110)`（=`--muted`，对比度 5.70:1 过 AA）、`line-height: 24.5px`、居中——均由 `.site-footer` 继承
- **站名改动范围**（代码/文案层 4 处）：`site/index.html`（`<title>`、`.brand-logo` 的 `alt`）、`scanner/package.json`（`description`）、`docs/deployment-guide.md`（文档标题）
- **明确不改**（各有理由，非遗漏）：
  - **`site/logo.png` 本身**：882×369 **真实位图**，「戏迷园地」四字是烤入像素的书法字，**改代码无法变更** → 本次不改，处理决定见下
  - **`xmyd.` localStorage 前缀**：`xmyd.progress`/`.favorites`/`.resume`/`.counts` 若随站名换前缀，会**孤立全部既有用户数据**（收藏/进度/播放次数丢失）
  - **IIS 网站名 `XimiGarden` / 计划任务名 `XimiGardenScan`**：改名需重建计划任务、打断已部署环境，且不影响网页显示
  - **历史规格与计划文档**（`2026-08-27-*`）：属历史记录不改写；站名现状以本节为准
- **顺带清理**：删除页脚一条**已过时注释**（原文写“备案号取得后替换京ICP备00000000号-1”，但真实备案号已填入，且该注释夹在两条备案之间易误导）
- **logo 处理决定（2026-09-21 用户选择「logo 图片不变，后续调整图片」）**：本次**不改动 `site/logo.png`**，头部 logo 继续显示「戏迷园地」；由用户后续自行替换该图片（**文件名保持 `logo.png` 即可，无需改任何代码**）。故站名改动的**可见部分暂未生效**，属**已知且有意的中间状态，非遗漏**——向后排查时不要当成 bug 去“修复”
- 改动文件：`site/index.html`、`site/css/style.css`、`scanner/package.json`、`docs/deployment-guide.md`（无 JS 变更）
- 验证：前端单测 26/26、扫描器 35/35 全绿（纯内容/文案改动，无逻辑变更）
- 浏览器实测（同源 iframe 精确 1280×800 / 375×667，强硬重载后）：
  - `document.title` 与 `.brand-logo` 的 `alt` 均为「学习园地」
  - `.site-footer` 在 `#/` 与 `#/favorites` 数量恒为 1（未被路由重渲染冲掉）；子元素恒为 `["P.copyright","A","A.police","A.icp"]`（4 个，顺序正确）
  - `.copyright` 文案逐字一致（长 55，末位为「：」code 65306），无前后空白
  - 邮箱链接 `height = 44.000px`（桌面/手机同值）、`min-height` 解析 44px、`href = mailto:xxxxxx@example.com`
  - `body.innerText` **不含 `-->`**、不含「京ICP备」残留（上轮手动解注释的教训）
  - 手机 375：`scrollWidth 360 ≤ 375` 无横向溢出，各页脚链接 `right ≤ 375`、`height` 均 44；`--bar-h` 解析 60px、`paddingBottom` 80px（桌面 72/92）
  - `site/js/*.js` 零 error
- **遗留观察（非本次引入）**：`index.html` 第 8–9 行第三方统计 `sdk.51.la` 外链返回 **403** → 内联 `LA.init()` 抛 `LA is not defined`，**每次加载稳定产生 1 对控制台 error**；`site/js/*.js` 本身零报错。属既有问题，未在本次处理
