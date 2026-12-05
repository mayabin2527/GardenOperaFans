# 学习园地设计规格（增补）：卡片科幻特效层

日期：2026-09-22

关联文档：本文件是 [`2026-08-27-opera-fans-garden-design.md`](./2026-08-27-opera-fans-garden-design.md) 与 [`2026-08-29-mobile-elderly-design.md`](./2026-08-29-mobile-elderly-design.md) 的**增补规格**，只描述新增的卡片特效层。除第 8 节明确修订的条款外，原规格其余部分继续有效。

## 1. 背景与目标

用户要求引入科技感特效，并明确聚焦「卡片等科幻效果」。参考项目 `E:\Projects\My`（个人作品集）已用 particles.js / vanilla-tilt / Typed.js 实现过同类效果；本次评估后**只引入 vanilla-tilt**，排除另两个库，理由见第 9 节。

成功标准：

- 桌面：剧种卡随指针 3D 倾斜 + 随动高光 + hover 时边框流光 + 紫色光晕。
- 手机：`:active` 紫色发光反馈；无横向滚动；不影响列表滚动。
- 键盘与读屏：既有语义完全不变。
- `prefers-reduced-motion: reduce`：全部动效停止，tilt 不初始化。
- `site/vendor/vanilla-tilt.min.js` 缺失或 404：页面完全正常，仅无倾斜。

非目标：不改动任何字号、触控尺寸、布局位置；不引入粒子背景与打字机；不改动卡片可聚焦性（见第 7 节）。

## 2. 关键决策记录

| 决策项 | 结论 | 理由 |
|---|---|---|
| 引入哪些库 | **仅 `vanilla-tilt@1.8.1`** | particles 背景在浅色底 + 不透明卡片布局下几乎不可见；Typed.js 与老年用户「立刻可读」冲突且无挂载点（详见第 9 节） |
| 引入方式 | **本地自托管**，不用 CDN | 站点有自有 IIS（参考项目走 CDN 是因其部署在 GitHub Pages，无自有服务器）；站上已有 51.la 外链 403 先例；自托管零外部请求、免 SRI / crossorigin / 超时降级整套工程、断网内网均可用、不把访客 IP 暴露给第三方 |
| 特效范围 | 剧种卡完整 + 条目卡轻量 | 剧种卡数量少、信息稀疏，是首页视觉焦点；条目卡每页 20 条且内含 44px 收藏键，位移会让触控目标跑掉 |
| 手机端策略 | 不初始化 tilt，改用 `:active` 发光 | vanilla-tilt 仅在 `(hover:hover) and (pointer:fine)` 下成立；触屏靠合成鼠标事件会与列表滚动打架，陀螺仪方案需持续读传感器（参考项目规格已明确禁止 gyroscope） |
| 配色方向 | 沿用本站紫色体系，不引入新色 | 保护适老对比度基线，`contrast.test.js` 的守护不被绕过 |
| 动效幅度 | 倾斜 ±6°、缩放 1.02、流光透明度 ≤0.28 | 克制优先，服务适老 |
| 文件布局 | 新增 `cardsfx.css` / `cardsfx.js`，不改 `style.css` | 隔离成可整块回滚，把回归风险压到最低 |

## 3. 外部依赖（自托管）

2026-09-22 实测落盘并校验：

| 文件 | 字节 | 校验 |
|---|---|---|
| `site/vendor/vanilla-tilt.min.js` | 8 887 | `sha384-0k1dj5tm+KUH/4vkNk/i90XsjDA8Ltmt+ybcrFoH4t0dgv/WZsPpVBnkhcroX8UL` —— 与参考项目**独立记录**的 SRI 逐字节一致 |
| `site/vendor/vanilla-tilt.LICENSE.txt` | 1 092 | MIT 原文，`Copyright (c) 2017 Șandor Sergiu` |

- 来源：`https://cdn.jsdelivr.net/npm/vanilla-tilt@1.8.1/dist/vanilla-tilt.min.js`
- 哈希与 npm 官方发布逐字节一致，且为同源自托管（无中间人面），因此**不需要 `integrity` 属性**。
- MIT 要求保留版权与许可声明 → `vanilla-tilt.LICENSE.txt` **必须与库文件一同部署**。
- 升级版本时必须重新校验哈希，并同步更新本节。

## 4. 文件结构（增补）

| 文件 | 状态 | 职责 |
|---|---|---|
| `site/vendor/vanilla-tilt.min.js` | 新增 | 唯一的库 |
| `site/vendor/vanilla-tilt.LICENSE.txt` | 新增 | MIT 许可声明（部署必须随文件一起发布） |
| `site/css/cardsfx.css` | 新增 | 全部 FX 样式；整块删除即完全回滚 |
| `site/js/cardsfx.js` | 新增 | ES module：`shouldTilt(env)` 纯函数 + `readEnv(win)` 能力探测 + `initCardFx(root)` 挂载 + `destroyCardFx(root)` 回收 |
| `site/js/main.js` | 修改 | 两行：`route()` **顶部**加一行 `destroyCardFx(app)` 回收 + **末尾**加一行 `initCardFx(app)` 挂载 |
| `site/index.html` | 修改 | 一行 `<link>` + 一行 `<script>` |
| `site-tests/cardsfx.test.js` | 新增 | JS 单测：15 条，纯 Node 可跑，无需浏览器 |
| `site-tests/cardsfx-css.test.js` | 新增 | `cardsfx.css` 的静态约定：6 条纯文本断言，守护「不用强制优先级 / 不定义自定义属性 / 只用既有令牌 / 动画必须可关」 |
| `site-tests/wiring.test.js` | 新增 | 接线顺序：4 条纯文本断言（`cardsfx.css` 的 `<link>` 晚于 `style.css`、vendor 脚本早于 module、`main.js` 的 import 同时含两个函数名） |
| `site/css/style.css` | **不变** | 既有设计令牌与布局 |
| `site/js/views/*.js` | **不变** | 卡片渲染函数 |

加载顺序（`</body>` 之前，vendor 必须在 module 之前）：

```html
<script src="vendor/vanilla-tilt.min.js" defer></script>
<script type="module" src="js/main.js"></script>
```

`cardsfx.css` 的 `<link>` 追加在 `css/style.css` 之后（同特异性靠更靠后的源码顺序覆盖，不使用强制优先级）。

**顺序本身有守护**：`site-tests/wiring.test.js` 会断言 `<link>` 的先后与 vendor/module 的先后 —— 这两处顺序错了页面不报错、只静默失效，正是最容易被后续维护误改的地方。

之所以能依赖顺序：classic `defer` 脚本与 module 脚本都按**文档顺序**在解析完成后执行，因此 vendor 先执行，模块内可直接读到 `window.VanillaTilt`。尽管如此，模块内仍做一次存在性检查，缺失即静默跳过（见第 5.5 节）。

## 5. 动效设计

### 5.1 剧种卡 `.cat-card`（完整，桌面）

初始化（在 `initCardFx` 内，且仅当 `shouldTilt(env)` 为真）：

```js
window.VanillaTilt.init(cards, {
  max: 6, scale: 1.02, speed: 400, perspective: 800,
  glare: true, 'max-glare': 0.25,
  gyroscope: false
});
```

- **`gyroscope: false` 是必需项**：库默认 `true`（已核验 1.8.1 源码 `extendSettings` 的默认值表），会注册 `deviceorientation` 并让卡片被设备朝向驱动倾斜。
- **选项名必须是 `max` 与 `max-glare`**：库的 `extendSettings` 只遍历默认键表（`for (var s in e) if (s in t)`），**未知键会被静默丢弃**——写成 `maxTilt` / `maxGlare` 既不报错也不告警，只会悄悄退回默认值（`max` 默认 15、`max-glare` 默认 1）。今后新增或修改任何选项，都必须先在 `defaultSettings` 里核对键名。

CSS 侧（`cardsfx.css`）：

- `.cat-card { position: relative; overflow: hidden; }`
  - `overflow: hidden` 把库注入的 `.js-tilt-glare` 裁剪进圆角。安全性：`.cat-card` 是 grid item（块级盒），`overflow` 非 `visible` 不会改变其基线判定（与参考项目 `.badge` 的 `inline-flex` 陷阱不同）；元素**自身**的 `box-shadow` 不受自身 `overflow` 裁剪，故 hover 光晕照常显示。
  - 库在 `prepareGlare` 中已给 `.js-tilt-glare` 写入 `border-radius: inherit`，故 `overflow: hidden` 属**双保险**，两者都保留。
- hover 光晕（静态声明，非动画）：

```css
.cat-card:hover {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), 0 4px 16px rgba(106, 90, 224, .25);
}
```

  `rgb(106, 90, 224)` 即 `--accent` `#6a5ae0` 的十进制写法，仅用于透明度表达，**不新增颜色**。
  该规则与既有 `.cat-card:hover { box-shadow: 0 4px 16px rgba(0,0,0,.08) }` 同特异性（0,2,0），靠 `cardsfx.css` 更靠后的源码顺序**替换**既有黑色阴影（与第 5.2 节同理）。
- hover 边框流光（一次性，非常驻循环）：

```css
.cat-card::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  border-radius: inherit;
  background-image: linear-gradient(90deg, transparent 0%, rgba(106, 90, 224, .28) 50%, transparent 100%);
  background-size: 40% 100%;
  background-repeat: no-repeat;
  opacity: 0;
}
@media (hover: hover) {
  .cat-card:hover::after { animation: cfxSweep 1.1s linear 1; }
}
@keyframes cfxSweep {
  from { opacity: 1; background-position: -100% 0; }
  to   { opacity: 1; background-position: 200% 0; }
}
```

  - **关键帧两端必须让光带完全移出元素**：`background-position` 百分比参照 `(容器宽 − 背景图宽) = 0.6×容器宽`，故 `-100%` 对应偏移 `-0.6×容器宽`（带宽 `0.4×容器宽`，落于 `[-0.6, -0.2]`）、`200%` 对应 `+1.2×容器宽`（落于 `[1.2, 1.6]`）。若按容器宽直接相乘（如 `-40% → 140%`）两端会各残留 40% 带宽在元素内，循环点可见「尾巴瞬移」。此坑参考项目已验证。
  - 触发时机是 **hover 时播放一次**（`animation-iteration-count: 1`）而非常驻无限循环：常驻动效会持续吸引注意，对适老不利。

### 5.2 条目卡 `.card`（轻量，不位移）

```css
.card:hover {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), 0 4px 16px rgba(106, 90, 224, .22);
}
```

- **不写 `:focus-within`**：`.card` 内无可聚焦子元素（`.fav` 是 `<span>`），该选择器永不命中，属死代码（与第 7 节一致）。
- **与既有 `.card:hover { box-shadow: 0 4px 16px rgba(0,0,0,.08) }` 同特异性（0,2,0）**，靠 `cardsfx.css` 更靠后的源码顺序覆盖 —— 即既有黑色阴影被紫色光晕**替换**（而非叠加）。这是有意为之：紫色光晕更贴合「科幻感」，且同时提供边框提亮作为状态线索。
- **不做 transform / 倾斜 / 缩放**：卡内含 44px 收藏键，一旦位移，触控目标随之移动，老年用户容易点空或点错。
- **不叠加常驻呼吸光**：`.playing` 已有紫色描边 + 淡紫底 + `🔊 正在播放` 徽章 + `aria-current` 四重状态表达，再叠动画会削弱状态确定性（该状态规范见既有的「播放卡片选中效果规范」）。

### 5.3 手机端（两类一致）

```css
@media (hover: none) {
  .cat-card:active, .card:active {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent), 0 4px 16px rgba(106, 90, 224, .22);
  }
}
```

- **只变色，不下沉、不位移** → 与列表滚动零冲突。
- tilt 在手机端不初始化（由 `shouldTilt` 门槛保证）。

### 5.4 降级矩阵

| 条件 | 剧种卡倾斜 | 随动高光 | 边框流光 | 发光描边 |
|---|---|---|---|---|
| 桌面（`pointer: fine` + `hover: hover`，无 reduced-motion） | 开 | 开 | 开（hover 一次） | 开（hover） |
| 触屏 / `pointer: coarse` | **关** | **关** | **关** | 开（`:active`） |
| `prefers-reduced-motion: reduce` | **关** | **关** | **关** | **开（静态变色，非动画）** |
| vendor 文件缺失 / 404 | **关** | **关** | **关** | 开 |

> **说明：** 发光描边是 `:hover` / `:active` 上的**静态声明**，不产生运动，因此 `prefers-reduced-motion` 下保留。reduced-motion 关闭的是**运动**（`animation`），不是颜色状态本身；关于 `transition` 的取舍见第 6 节。

### 5.5 挂载、回收与失败兜底

**挂载点**：`site/js/main.js` 的 `route()` 末尾、紧接 `syncPlayingCard()` 之后调用 `initCardFx(app)`。
**原因**：`route()` 每次都执行 `app.innerHTML = ...` 重建整个视图，`.cat-card` / `.card` 元素**每次切路由都会被销毁重建**，tilt 实例必须跟着重建。

**回收点**：`route()` **顶部**（算出 `hash` 之后、进入各 render 分支之前）调用 `destroyCardFx(app)`。

- **为什么必须回收**（2026-09-22 代码审查发现，已逐条核验库源码）：`glare: true` 时库的 `addEventListeners()` 会注册 `window.addEventListener("resize", this.onWindowResizeBind)`，而 `onWindowResizeBind = this.onWindowResize.bind(this)` 是**强引用实例**的回调；全库唯一的移除路径是 `destroy()` → `removeEventListeners()`。本版若不回收，每个实例都被 `window` 长期持有，连同整棵已脱离文档的旧卡片 DOM 树 —— **每次回到首页泄漏 9 个实例**（首页 9 个剧种卡），此后每次窗口 resize 都还会遍历全部泄漏实例做无用几何计算。库的 `"vanillaTilt" in element` 幂等守卫**挡不住**这一点：重建出的是新元素，旧实例仍挂在 `window` 上。
- 回收必须发生在 `app.innerHTML = ...` **之前**（元素还在文档中时销毁最干净）。`destroy()` 同时会清掉 `willChange` / `transition` / `transform` 残留，因此第 11 节原先记录的 `will-change` 残留问题一并解决。
- `destroyCardFx(root)` 逐个调用 `el.vanillaTilt.destroy()` 并返回实际销毁数量；单个实例销毁失败只 `console.warn` 跳过，不影响其余实例，也不向外抛。
- `initCardFx` 内部按序做**四条**检查，任一不满足即静默返回：
  1. 非浏览器环境（`win` 取不到，含纯 Node 直跑）—— 这条是「依赖注入」设计的前置守卫，也是「模块在纯 Node 不炸」的唯一保障
  2. `win.VanillaTilt` 存在（vendor 加载失败或未部署时不报错）
  3. `shouldTilt(env)` 为真
  4. `root.querySelectorAll('.cat-card').length > 0`
- `initCardFx` 整段包在 `try/catch` 中，`console.warn` 记录但不抛出，**不得影响 `main.js` 已绑定的任何既有行为**。

### 5.6 reduced-motion 关闭块

`cardsfx.css` 中所有 `animation` 必须在文件末尾集中于同一个媒体块内关闭（靠同特异性 + 更靠后的源码顺序，不使用强制优先级）。本版只有一条：

```css
@media (prefers-reduced-motion: reduce) {
  .cat-card:hover::after { animation: none; opacity: 0; }
}
```

**约定**：今后新增的任何动画，都必须为「同一选择器」在本块内补一条关闭声明（由第 10 节测试项 2 守护）。该断言只是必要条件——用 `animation-*` 长写属性、写错选择器、把复位写进别的媒体块、或让复位特异性更低，都能绕过它，因此新增动画时请人工确认「同一选择器 + 同一媒体块 + 特异性不低于」三件事。

## 6. 无障碍与适老要求

- `prefers-reduced-motion: reduce` 下，`cardsfx.css` 内所有 `animation` 置 `none`（即取消边框流光）；tilt 不初始化。
- **不关闭 `transition`**：既有 `.card` / `.cat-card` 的 `transition: box-shadow .15s` 只产生颜色与阴影的渐变，不产生位移，不属 `prefers-reduced-motion` 所针对的运动范畴，故保留（也因此无需改动 `style.css`）。
- 特效**全部为装饰**，不承载任何信息；状态仍由既有 `.playing` / `.fav` / `aria-current` 表达。
- 不改变任何字号、触控尺寸、布局位置。
- 新增伪元素一律 `pointer-events: none`，不拦截点击，不影响既有事件委托。
- FX 层**不得定义任何 `:root` 配色变量**（由测试守护）→ 保证它无法绕过 `contrast.test.js` 的对比度基线。
- 不引入焦点遮挡风险：`outline` 绘制在元素外围，`inset: 0` 的伪元素不会盖住它。

## 7. 已知缺口（既有问题，本次不修）

`.cat-card` 与 `.card` 是 `div` + 事件委托，**本身不可聚焦**，因此键盘用户既无法操作卡片，也拿不到本次的悬停类反馈。将卡片改为可聚焦（`tabindex` + 回车触发 + `:focus-visible` 样式）属**交互行为变更**的独立议题，本次不做，单独排期。

## 8. 对既有规格的修订

| 原条款 | 原文要求 | 修订为 |
|---|---|---|
| 2026-08-27 §5「无框架、无构建」 | 纯 HTML + CSS + JavaScript，无框架、无构建步骤 | **新增一个自托管第三方库** `vanilla-tilt@1.8.1`（8 887 B）。仍无框架、无构建、无包管理器引入的运行时依赖；库文件随站点一同部署到 IIS |
| 部署指南「静态文件清单」 | 手工 HTML / CSS / JS | **新增 `site/vendor/` 目录**（库文件 + 许可文件）。部署时**必须一并拷贝**，否则倾斜失效（页面内容与导航仍完全正常） |

**IIS 侧无需任何额外配置**：`.js` 与 `.txt` 均在 IIS 默认 MIME 映射内，本增补不新增文件类型。

## 9. 为何未引入 particles.js 与 Typed.js

- **particles.js**：本站 `--bg: #f5f6f8`（近白），且所有内容位于**不透明**卡片上（`.card` / `.cat-card` 均为 `background: var(--card)` = `#ffffff`）。固定背景层只能从 1080px 容器外的留白与 10–12px 的卡片缝隙露出；手机端容器近乎满屏，则几乎不可见。参考项目的星链观感依赖近黑底（`#04060D`），移植到近白底需换底色，而 `--muted` / `--accent-deep` / `--gold` 的对比度**全按白底计算**并由 `contrast.test.js` 守护 → 换底色等于推翻适老配色基线。结果是 canvas 常驻重绘、低端机掉帧、耗电等代价照付，视觉收益却≈0。
- **Typed.js**：逐字出现 + 循环重打，与老年用户「文字立刻可读」的需求直接冲突（参考项目规格自述「打字机每轮重排文字，正文可持续阅读性受影响」）。且本站无合适挂载点——顶栏是 logo 图片（用户已决定保留），没有可承载打字机的大标题元素。

## 10. 验证方式

自动化（`node --test "site-tests/*.test.js"`），新增 `site-tests/cardsfx.test.js`：

1. `shouldTilt(env)`：`{ hoverHover: true, pointerFine: true, reducedMotion: false }` → `true`；`hoverHover: false`、`pointerFine: false`、`reducedMotion: true` 任一为真 → `false`。
2. FX CSS 约定：`cardsfx.css` 中**每一条** `animation:` 声明，都能在同一文件的 `@media (prefers-reduced-motion: reduce)` 块内找到对应选择器的 `animation: none`。
3. `cardsfx.css` 不含 `!important`。
4. `cardsfx.css` 不定义 `:root` 变量（防绕过对比度守护）。

浏览器实测（沿用既有 iframe 精确尺寸 + CSSOM 几何测量法，须强制重载避免读到旧 DOM）：

5. 桌面 hover 剧种卡：元素出现行内 `transform`（含 `perspective` / `rotateX` / `rotateY`）、`.js-tilt-glare` 存在、高光不溢出圆角。
6. 桌面 hover 条目卡：**无**行内 `transform`（确认未倾斜）。
7. 手机 375：无横向溢出（`scrollWidth ≤ 375`）、`:active` 有描边变化、tilt **未初始化**（无 `.js-tilt-glare`、无行内 `transform`）。
8. 列表滚动不受影响：卡片无 `touch-action` 变更、手指拖动时无 transform 跟随。
9. 模拟 `prefers-reduced-motion: reduce`：无任何 animation 在跑、tilt 未初始化。
10. 临时移除 `site/vendor/vanilla-tilt.min.js` 后刷新：页面完全正常，控制台无未捕获错误。
11. **实例回收**：先取一张首页 `.cat-card` 的引用与其实例（`window.__probe = { el, instance: el.vanillaTilt }`，前置断言 `instance !== null`），执行「首页 → 收藏 → 首页」往返 2 次后断言 `__probe.el.isConnected === false`、`__probe.el.vanillaTilt == null`、`__probe.el.style.transform === ''`；证明旧实例真的被 `destroy()` 回收、不留残留。
    **等价性说明**：`destroy()` 是全库唯一的 `removeEventListeners()` 调用点（已核验源码），故「旧元素上实例为 null」⇔「该实例注册的 `window` resize 监听已被移除」。若验收环境支持「页面脚本执行前注入」（Puppeteer 的 `evaluateOnNewDocument` / Playwright 的 `addInitScript`），可加做直接计数：包裹 `window.addEventListener` / `removeEventListener` 统计 `resize`，往返 2 次后断言 `add 次数 − remove 次数 === 当前首页剧种卡数`（即 9），而**不是**累积到 27。

## 11. 风险与开放项

- **运行期切换 reduced-motion 停不掉已初始化的 tilt**：门槛只在初始化时判定一次，之后系统切成「减少动态效果」不会停止已运行的实例，需刷新页面。参考项目存在同一残留边界（其规格第 11 节已记录）。本版接受。
- **`scale: 1.02` 会让卡片略微溢出网格单元**：`.cat-grid` gap 为 12px，约 150px 宽的卡片缩放后溢出约 1.5px，无重叠风险。
- **`overflow: hidden` 的边界**：若日后给 `.cat-card` 加入需要溢出显示的元素（角标、tooltip 等），需重新评估该规则。
- **库维护状况**：`vanilla-tilt@1.8.1` 为 MIT，源码已核验；若日后需要替换，其 `data-tilt-*` 属性式 API 可平滑迁移。
- **`will-change: transform` 常驻**：库在 `onMouseEnter()` 里写 `element.style.willChange = "transform"`，而构造时的 `reset()` 就会调到它。**本版每次 `route()` 都会 `destroy()` 旧实例，而 `destroy()` 会把该残留连同 `transition` / `transform` 一起清掉，故不再是问题**；悬停期间每张卡各占一层，剧种卡数量在既有规模内（< 20）可接受。
- **触屏点按后 `:hover` 强调色可能残留（sticky hover）—— 最终审查 2026-09-23 提出，本版有意接受**：两条 `:hover` 规则未加 `(hover: hover)` 限定，因此触屏设备点按卡片后，iOS Safari / Android Chrome 既有的「点按即置 hover 并保持」行为会让该卡保留紫色描边与光晕。接受理由：① 既有 `style.css` 的 `.cat-card:hover` / `.card:hover`（黑阴影，Task 21 起）本身就有同样的残留行为，仅靠 `cardsfx.css` 无法消除，彻底修法须改 `style.css`，与本层「`style.css` 一行不改」的隔离前提冲突；② 点按卡片本来就等于播放/查看该卡，紫色描边与用户刚做的动作一致，不会误导（`.playing` 另有淡紫底 + `🔊` 徽章可区分）；③ `(hover: none)` 下的 `:active` 仍提供瞬时的、与滚动零冲突的反馈。若日后要消除，把两条 `:hover` 规则包进 `@media (hover: hover)` 即可（需同步改第 5.1 / 5.2 节代码块并重跑验收）。

## 12. 假设

- 部署时会把 `site/vendor/` 整个目录拷贝到 IIS（见第 8 节修订）。
- 用户接受「手机端无 3D 倾斜、只有配色反馈」这一取舍。
- 页面规模在既有范围内：剧种卡 < 20 张，条目卡每页 20 条。
