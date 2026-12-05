# 学习园地 — 生产部署指南

> 适用版本：v1.0（2026-08-29 实施完成，扫描器 28 测试 + 前端 16 测试全绿，3000 条规模与端到端验收通过）
>
> **v1.1 增补（2026-09-23）**：新增「卡片科幻特效层」（自托管 vanilla-tilt）。当前测试基线：前端 **53** + 扫描器 **35** 全绿。发布文件清单、专项验收与回滚见 **第 11 节**。
>
> 部署目标：Windows Server + IIS + Node.js 定时任务。本文档是 [实施计划](superpowers/plans/2026-08-27-opera-fans-garden.md) Task 15 的完整可执行版本。

---

## 1. 架构总览

系统由三个完全解耦的部分组成：

```
媒体文件夹（服务器磁盘）         扫描工具（定时任务）          静态网站（IIS 托管）
D:\xiqu-media\          ──→   scanner（Node.js 脚本）  ──→   HTML + CSS + JS
你手动投放/删除文件             遍历 → 识别 → 生成 index.json    加载索引，浏览器内
                                                            浏览/搜索/播放，
媒体流由 IIS 直接提供
```

- **媒体文件夹**：一层剧种子目录，音视频文件放在其中，随时手动增删，网站不参与此过程。
- **扫描工具**：Windows 任务计划程序每分钟触发的 Node.js 脚本，增量对比后生成 `index.json` 到网站目录。
- **静态网站**：零服务端逻辑。加载 `index.json` 后在浏览器内存中完成分类浏览、搜索、分页；播放时浏览器直接向 IIS 请求媒体文件（IIS 原生支持 HTTP Range，进度条可拖动）；断点续播与收藏存浏览器 localStorage。

**关键设计**：扫描工具故障不影响已有索引继续服务；索引损坏重跑一次扫描即可恢复。

---

## 2. 前置条件

| 项目 | 要求 | 说明 |
|---|---|---|
| 操作系统 | Windows Server 2016+ / Windows 10+ | IIS 功能已启用（见 5.1） |
| Node.js | v18 及以上 | `node --version` 可用即可，绿色版亦可（扫描器零依赖） |
| ffprobe | **可选** | ffmpeg 工具包中的 `ffprobe.exe`，绿色解压即用；未安装仅时长字段为空，其余功能不受影响 |
| 媒体库 | 准备真实曲库目录 | 如 `D:\xiqu-media`，按剧种分子目录 |

---

## 3. 目录规划（建议）

```
E:\inetpub\xiqu\            ← 应用根目录（可自行调整）
├── site\                   ← 静态网站根（IIS 站点物理路径）
│   ├── index.html
│   ├── index.json          ← 扫描器自动生成（勿手工编辑）
│   ├── css\
│   ├── js\
│   ├── vendor\             ← 第三方库 vanilla-tilt + 其 MIT 许可（必须一并部署）
│   └── assets\
├── scanner\                ← 扫描器（Node.js 脚本）
│   ├── config.json         ← 唯一需要修改的配置文件
│   ├── scan.js
│   └── lib\
└── (media 媒体目录在别处，如 D:\xiqu-media，通过 IIS 虚拟目录挂入)
```

> **重要**：`scanner\` 与 `site\` 必须保持同级目录关系——`config.json` 中的 `output` 相对路径 `..\site\index.json` 是相对于**配置文件所在目录**（即 `scanner\`）解析的。

---

## 4. 发布步骤

### 4.1 复制文件

将开发仓库中的 `site\` 与 `scanner\` 目录复制到服务器（保留相对关系）：

```powershell
# 在服务器上执行（示例路径）
Copy-Item -Recurse <仓库>\site    E:\inetpub\xiqu\site
Copy-Item -Recurse <仓库>\scanner E:\inetpub\xiqu\scanner
```

> `tools\` 目录（规模数据生成、端到端验证脚本）仅开发用，**不需要**部署到生产服务器。

> `site\vendor\` 目录（第三方库 `vanilla-tilt.min.js` 与其 MIT 许可 `vanilla-tilt.LICENSE.txt`）**必须一并拷贝**：缺失时页面内容与导航完全正常，仅剧种卡的 3D 倾斜失效（前端已有静默兜底），但 MIT 许可文件缺失属授权合规问题。IIS 侧无需任何额外配置——`.js` 与 `.txt` 均在 IIS 默认 MIME 映射内。

### 4.2 修改扫描配置

编辑 `E:\inetpub\xiqu\scanner\config.json`：

```json
{
  "mediaRoot": "D:\\xiqu-media",
  "output": "..\\site\\index.json",
  "baseUrl": "/media",
  "ffprobe": "ffprobe",
  "skipPrefix": "_"
}
```

| 字段 | 说明 |
|---|---|
| `mediaRoot` | 媒体根目录绝对路径（或相对 config 所在目录的路径） |
| `output` | 索引输出路径，相对 **config.json 所在目录**解析；默认 `..\site\index.json` 即写到 `E:\inetpub\xiqu\site\index.json` |
| `baseUrl` | 媒体文件的 URL 前缀，**必须与 IIS 虚拟目录别名一致**（本文档统一用 `/media`） |
| `ffprobe` | ffprobe 可执行文件路径；安装后建议写绝对路径（如 `C:\tools\ffmpeg\bin\ffprobe.exe`）；本机无 ffprobe 时保持 `ffprobe` 即可（会自动降级，不影响扫描） |
| `skipPrefix` | 以此开头的文件夹名跳过（默认 `_`，用于暂存） |

### 4.3 首次扫描验证

```powershell
cd E:\inetpub\xiqu\scanner
node scan.js
```

预期输出（示例）：

```
提示：ffprobe 不可用，本次扫描不提取时长（duration 字段为空）   ← 未装 ffprobe 时的提示，可忽略
扫描完成：共 326 条（新增/更新 326，保留 0，移除 20）
```

- 若已有演示索引（20 条），首次扫描会正确增量替换（移除 20）。
- `E:\inetpub\xiqu\site\index.json` 应已更新，修改时间为刚才。
- 媒体根目录不存在时会报错退出且**不动旧索引**，先确认路径。

---

## 5. IIS 配置

### 5.1 启用 IIS（若尚未启用）

服务器管理器 → 添加角色和功能 → 勾选 **Web 服务器 (IIS)**（含"静态内容"）。

或 PowerShell（管理员）：

```powershell
Install-WindowsFeature Web-Server -IncludeManagementTools
```

### 5.2 新建网站

IIS 管理器（`inetmgr`）→ 网站 → 添加网站：

| 项目 | 值 |
|---|---|
| 网站名称 | XimiGarden（自定） |
| 物理路径 | `E:\inetpub\xiqu\site` |
| 端口 | `8080`（自选；若用 80 需确保无冲突且防火墙放行） |
| 主机名 | 留空（IP 直访）或按需填写 |

确认默认文档包含 `index.html`（IIS 默认已有；若被改过：功能视图 → 默认文档 → 添加 `index.html`）。

### 5.3 创建 media 虚拟目录

网站 XimiGarden → 右键 → 添加虚拟目录：

| 项目 | 值 |
|---|---|
| 别名 | `media`（**必须与 config.json 的 `baseUrl` 一致**） |
| 物理路径 | `D:\xiqu-media` |

权限：确保网站匿名用户（IUSR）对媒体目录有 **读取** 权限（右键目录 → 属性 → 安全 → 添加 `IUSR` 读取）。

### 5.4 开启静态压缩（强烈推荐）

索引 gzip 后可压缩 80%+（3000 条约 935KB → 约 100KB）：

IIS 管理器 → 站点 → 压缩 → 勾选 **静态内容压缩**。

或 PowerShell（管理员）：

```powershell
Set-WebConfigurationProperty -pspath 'MACHINE/WEBROOT/APPHOST' -filter "system.webServer/httpCompression" -name "doStaticCompression" -value $true
```

### 5.5 确认 MIME 类型

站点 → MIME 类型，确认以下扩展名已存在（IIS 默认均自带，装过其他应用被精简时需补）：

`.json`、`.js`、`.css`、`.svg`、`.jpg`、`.jpeg`、`.png`、`.txt`、`.mp3`、`.m4a`、`.flac`、`.wav`、`.aac`、`.mp4`、`.webm`

缺失时：MIME 类型 → 添加 → 扩展名 `.mp3` 类型 `audio/mpeg`、`.mp4` 类型 `video/mp4`、`.json` 类型 `application/json`（其余类似）。

---

## 6. 定时扫描任务（每 1 分钟）

管理员 PowerShell（或 `schtasks` 命令）：

```powershell
schtasks /Create /TN "XimiGardenScan" /TR "node E:\inetpub\xiqu\scanner\scan.js" /SC MINUTE /MO 1 /F
```

要点：

- 计划任务默认以创建者身份运行；该账户需对媒体目录**读取**、对 `E:\inetpub\xiqu\site` **写**（生成 index.json）权限。
- 建议在"任务计划程序"中将任务设为：**不管用户是否登录都运行**（需存密码）或保证创建账户长期有效。
- 立即手动刷新随时可执行：`node E:\inetpub\xiqu\scanner\scan.js`

验证：

```powershell
# 等待约 1 分钟，检查索引更新时间在刷新
Get-Item E:\inetpub\xiqu\site\index.json | Select-Object LastWriteTime

# 投放一个测试文件后 1 分钟，浏览器刷新可见
```

---

## 7. 验证清单（上线前逐项确认）

1. 浏览器访问 `http://<服务器>:8080/` → 首页出现"最近添加"卡片与剧种胶囊，数量与真实曲库一致；
2. 点剧种胶囊 → 分类页列表 + 分页正确（每页 50 条）；
3. 搜索关键词 → 实时过滤命中；
4. 播放音频 → 底部播放条出现、进度条可拖动（拖动依赖 IIS Range，正常即代表配置正确）；
5. 播放视频 → 浮层大播放器出现，✕ 可收起；
6. 播放到一半刷新 → 断点续播生效，"已听 N%"徽标显示（需 ffprobe 已安装）；
7. 收藏 → 收藏页可见、播放全部连播正常；
8. 有同名 .jpg 的条目显示封面，无封面条目显示占位图；
9. 删除一个媒体文件 → 重跑扫描（或等 1 分钟）→ 刷新后点开该条目 → 提示"文件可能已被移除"并从列表消失；
10. 浏览器控制台（F12）无红色报错；
11. 桌面端鼠标悬停「按爱好浏览」的剧种卡 → 卡片 3D 倾斜 + 浅紫流光划过（手机端不倾斜属正常；专项验收见第 11 节）。

---

## 8. 日常运维

### 8.1 投放媒体（文件夹约定）

```
D:\xiqu-media\
├── 京剧\
│   ├── 贵妃醉酒-梅兰芳.mp3
│   ├── 贵妃醉酒-梅兰芳.jpg    ← 可选：同名封面图（.jpg/.jpeg/.png），缺失用占位图
│   └── 霸王别姬\              ← 允许子目录，扫描递归进入；分类仍取第一层文件夹名
├── 豫剧\
└── _回收站\                   ← 以 _ 开头的文件夹跳过不扫描，用于暂存
```

- 剧种 = 第一层文件夹名；根目录直属文件归"未分类"。
- 文件名（去扩展名）= 标题，无需任何元数据维护。
- 支持格式：音频 `.mp3 .m4a .flac .wav .aac`；视频 `.mp4 .webm`。其他格式自动跳过并在扫描输出中打印警告。
- 投放/删除后**最多 1 分钟**网站自动更新；想立即生效就手动跑一次扫描。

### 8.2 ffprobe 安装（可选，提升体验）

1. 下载 ffmpeg 绿色版（如 gyan.dev 或 BtbN 的 release 包），解压到如 `C:\tools\ffmpeg\`；
2. 将 `config.json` 的 `ffprobe` 改为绝对路径：`"ffprobe": "C:\\tools\\ffmpeg\\bin\\ffprobe.exe"`；
3. 手动跑一次扫描（全部文件会重新提取时长），此后新增/修改的文件自动带时长。

### 8.3 备份

- `site\index.json` 是扫描产物，**无需备份**（重跑扫描即恢复）。
- 真正需要备份的是**媒体目录** `D:\xiqu-media`。
- localStorage（续播/收藏）在用户浏览器本地，重装浏览器会清空，个人使用场景可接受。

---

## 9. 故障排查

| 现象 | 原因与处理 |
|---|---|
| 网站显示"索引加载失败：请确认已运行扫描工具" | 扫描从未成功或输出路径错误。按 4.3 手动跑一次扫描，确认 `site\index.json` 生成 |
| 网站内容一直不更新 | 检查计划任务是否在运行（`schtasks /Query /TN XimiGardenScan`）、任务账户是否有写权限；手动跑一次扫描对比索引修改时间 |
| 点播放提示"文件可能已被移除" | 文件确实被删/被移出媒体根目录；重跑扫描后该条目自动消失 |
| 播放无声音/无画面但列表正常 | 检查 media 虚拟目录是否创建、别名是否与 `baseUrl` 一致（不一致时 URL 404） |
| 列表不显示时长、"已听 N%"徽标不出现 | ffprobe 未安装或路径错误（`duration` 为 null）。按 8.2 安装后重扫；不影响播放 |
| 扫描提示"上次扫描仍在进行，跳过本次" | 正常并发保护。若持续超过 10 分钟仍如此：锁文件为陈旧残留（如进程被强杀），扫描器会自动判定并清除（写入时间戳超过 10 分钟或内容损坏时自动删锁重试），无需人工干预 |
| 扫描报"媒体根目录不存在" | `mediaRoot` 路径错误或盘符未挂载；修正后重跑，旧索引不受影响 |
| 中文文件名在浏览器里显示乱码/404 | 扫描器已对 URL 逐段编码，正常情况下不会出现；若出现请确认站点与虚拟目录均使用 UTF-8，且未部署反向代理改写 URL |
| 打开网站白屏且控制台报错 | 确认 `index.json` 为完整合法 JSON（可手工 `node -e "JSON.parse(require('fs').readFileSync('E:/inetpub/xiqu/site/index.json','utf8'))"` 校验）；损坏时重跑一次扫描即可恢复 |

---

## 10. 上线检查表（速查）

- [ ] `site\` 与 `scanner\` 已复制到服务器且同级
- [ ] `config.json` 的 `mediaRoot` / `output` / `baseUrl` / `ffprobe` 已按环境修改
- [ ] `node scanner\scan.js` 手动扫描成功，`site\index.json` 已生成
- [ ] IIS 网站物理路径指向 `site\`，默认文档含 `index.html`
- [ ] `media` 虚拟目录指向媒体目录，别名与 `baseUrl` 一致，IUSR 可读
- [ ] 静态压缩已开启（推荐）
- [ ] `site\vendor\` 已一并拷贝（`vanilla-tilt.min.js` 8 887 B + `vanilla-tilt.LICENSE.txt` 1 092 B）
- [ ] 计划任务 `XimiGardenScan` 已创建，1 分钟后索引自动刷新
- [ ] 第 7 节验收清单 11 项全部通过

---

## 11. 卡片科幻特效层（v1.1 增补，2026-09-23）

本节是「卡片科幻特效层」的专项发布说明，适用于**已在运行 v1.0 的服务器增量升级**。设计依据 [规格](superpowers/specs/2026-09-22-card-scifi-fx-design.md)，实施依据 [计划](superpowers/plans/2026-09-22-card-scifi-fx.md)。

### 11.1 发布文件清单

**新增（4 个，其中 `vendor\` 为整目录）**

| 文件 | 大小 | SHA-256 前 12 位 | 说明 |
|---|---|---|---|
| `site\vendor\vanilla-tilt.min.js` | 8 887 B | `de6fa8d3f40d` | 唯一引入的第三方库（vanilla-tilt@1.8.1，MIT） |
| `site\vendor\vanilla-tilt.LICENSE.txt` | 1 092 B | `a140b5858ea5` | MIT 许可声明，**合规必需**，不可省略 |
| `site\css\cardsfx.css` | 2 851 B | `02699877c1d7` | 全部特效样式（独立文件，删除即回滚） |
| `site\js\cardsfx.js` | 4 703 B | `db66fdc4187a` | 特效挂载与回收（独立文件，删除即回滚） |

**修改（2 个）**

| 文件 | 大小 | SHA-256 前 12 位 | 改动 |
|---|---|---|---|
| `site\index.html` | 4 408 B | `077f4317b13e` | +2 行：`css/cardsfx.css` 的 `<link>`（**必须晚于** `style.css`）、`vendor/vanilla-tilt.min.js` 的 `<script defer>`（**必须早于** `js/main.js`） |
| `site\js\main.js` | 7 821 B | `e97b9cd62609` | +3 行：导入两个函数；`route()` 顶部 `destroyCardFx(app)`、末尾 `initCardFx(app)` |

> 校验方法（服务器上执行，逐项与上表比对）：
>
> ```powershell
> Get-ChildItem E:\inetpub\xiqu\site\vendor | Select-Object Name, Length
> foreach ($f in @('css\cardsfx.css','js\cardsfx.js','css\..\index.html','js\main.js')) {
>   $p = Join-Path E:\inetpub\xiqu\site $f
>   "$((Get-FileHash $p -Algorithm SHA256).Hash.Substring(0,12).ToLower())  $f"
> }
> ```

**本次不涉及**：`scanner\`（索引格式未变）、`site\index.json`、`site\css\style.css`、`site\js\views\*.js`、`site-tests\`（测试文件不部署）、`tools\`（开发脚本不部署）。

### 11.2 增量发布步骤

1. 在开发机→服务器之间只拷贝上表 6 个文件（**不要整目录覆盖**，避免把开发机的演示 `index.json` 带上去）：

```powershell
$src = '<仓库>\site'; $dst = 'E:\inetpub\xiqu\site'
Copy-Item -Force "$src\css\cardsfx.css" "$dst\css\cardsfx.css"
Copy-Item -Force "$src\js\cardsfx.js"   "$dst\js\cardsfx.js"
Copy-Item -Recurse -Force "$src\vendor"  "$dst\vendor"
Copy-Item -Force "$src\index.html"       "$dst\index.html"
Copy-Item -Force "$src\js\main.js"       "$dst\js\main.js"
```

2. 按 11.1 的表核对 `vendor\` 两个文件的字节数。
3. **无需**改动 IIS 配置（`.js` / `.txt` 均在 IIS 默认 MIME 映射内）、**无需**重跑扫描（索引格式未变）、**无需**重启网站。
4. 浏览器 **强制刷新（Ctrl+F5）** 后再验收——`index.html`、`.css`、`.js` 都变了，旧缓存会让改动"看起来没生效"。

### 11.3 专项验收清单

| # | 步骤 | 预期 |
|---|---|---|
| 1 | 桌面端鼠标悬停「按爱好浏览」的剧种卡 | 卡片随指针做 3D 倾斜 + 缩放 1.02，浅紫流光自左向右掠过一次，鼠标移开后卡片回正 |
| 2 | 桌面端鼠标悬停任意条目卡（最近添加/分类页/收藏页） | 仅出现紫色边框与柔和光晕，**不倾斜** |
| 3 | 桌面端点某个剧种进分类页，再点 logo 回首页 | 剧种卡仍能正常倾斜（视图重建后特效自动重新挂载） |
| 4 | 手机/平板上打开页面 | 剧种卡与条目卡**都不倾斜**；页面可正常上下滚动；手指按住卡片时边框变紫 |
| 5 | F12 控制台 | 无红色报错 |
| 6 | （可选）Windows 设置 → 辅助功能 → 视觉效果 → 关闭"动画效果"，然后刷新 | 倾斜与流光全部消失，页面浏览/播放/搜索功能不受影响 |

> **自动化复验（可选，开发机执行）**：在仓库根目录先跑 `npx --yes http-server site -p 8080`，再跑 `node tools\fx-cdp-acceptance.mjs`，脚本会用本机 Chrome 自动完成上表 1～5 项（另加实例回收、resize 监听不泄漏计数、reduced-motion 媒体模拟、vendor 缺失降级），共 **43 项**断言，全通过时退出码 0。本脚本属开发工具，**不需要也不可能部署到服务器**。

### 11.4 回滚

该特效层是完全隔离的，回滚不影响其它任何功能：

```powershell
Remove-Item E:\inetpub\xiqu\site\css\cardsfx.css
Remove-Item E:\inetpub\xiqu\site\js\cardsfx.js
Remove-Item -Recurse E:\inetpub\xiqu\site\vendor
```

再还原两个修改过的文件：从 v1.0 备份覆盖 `site\index.html` 与 `site\js\main.js`；若没有备份，手工删掉 `index.html` 里指向 `css/cardsfx.css` 的 `<link>` 与指向 `vendor/vanilla-tilt.min.js` 的 `<script>`，并删掉 `main.js` 里的 `import { initCardFx, destroyCardFx }` 一行、`route()` 里的 `destroyCardFx(app);` 与 `initCardFx(app);` 两行即可。

### 11.5 常见问题

| 现象 | 原因与处理 |
|---|---|
| 悬停剧种卡没有倾斜，其它一切正常 | 多半是 `site\vendor\` 没拷贝或漏了库文件。浏览器直接访问 `http://<服务器>:8080/vendor/vanilla-tilt.min.js`，应返回 200 与 8 887 字节；404 就补拷贝（前端已静默降级，不会报错，所以只看页面是看不出来的） |
| 手机端没有任何特效 | 设计如此：触屏没有 hover，能力门槛不初始化 tilt，只用按压变色的静态反馈 |
| 有用户反馈"看不到流光/倾斜" | 先确认其系统是否开启了"减少动画"；开启时按无障碍要求全部停止（属预期） |
| 倾斜生效但流光没出现 | 确认 `index.html` 里 `cardsfx.css` 的 `<link>` 排在 `style.css` **之后**（顺序颠倒会被既有样式覆盖） |
| 升级后看不出任何变化 | 旧缓存。强制刷新（Ctrl+F5）；IIS 若开了输出缓存，回收一次应用程序池 |
