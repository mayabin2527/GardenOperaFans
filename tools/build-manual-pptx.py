# -*- coding: utf-8 -*-
"""生成《戏迷园地》用户手册 PPT。仅开发脚本，交付物为生成的 .pptx。"""
import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn
from lxml import etree
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SHOTS = os.path.join(HERE, "manual-shots")
BUILD = os.path.join(HERE, "manual-build")
OUT = os.path.join(ROOT, "docs", "戏迷园地-用户手册.pptx")
os.makedirs(BUILD, exist_ok=True)

# ---------- 设计令牌 ----------
PAPER = RGBColor(0xF8, 0xF5, 0xF0)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
INK = RGBColor(0x1E, 0x1C, 0x19)
INK_SOFT = RGBColor(0x4A, 0x45, 0x3D)
MUTED = RGBColor(0x8B, 0x83, 0x76)
LINE = RGBColor(0xDC, 0xD4, 0xC6)
RED = RGBColor(0x8E, 0x2A, 0x21)
GOLD = RGBColor(0xA9, 0x82, 0x4A)
GOLD_LIGHT = RGBColor(0xD8, 0xC0, 0x96)
DARK = RGBColor(0x1E, 0x1B, 0x18)
CREAM = RGBColor(0xEF, 0xE7, 0xD8)

FONT = "Microsoft YaHei"
MONO = "Consolas"

TOTAL = 20


def set_run(run, size, color=INK_SOFT, bold=False, font=FONT, spc=None):
    f = run.font
    f.size = Pt(size)
    f.bold = bold
    f.name = font
    f.color.rgb = color
    rPr = run._r.get_or_add_rPr()
    ea = rPr.find(qn("a:ea"))
    if ea is None:
        ea = etree.SubElement(rPr, qn("a:ea"))
    ea.set("typeface", font)
    if spc is not None:
        rPr.set("spc", str(spc))


def textbox(slide, x, y, w, h, anchor=MSO_ANCHOR.TOP):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    return tf


def par(tf, runs, size=13, color=INK_SOFT, bold=False, font=FONT, align=PP_ALIGN.LEFT,
        before=0, after=6, line=1.32, first=False, spc=None, indent=None):
    p = tf.paragraphs[0] if first else tf.add_paragraph()
    p.alignment = align
    p.space_before = Pt(before)
    p.space_after = Pt(after)
    p.line_spacing = line
    if indent:
        pPr = p._p.get_or_add_pPr()
        pPr.set("marL", str(int(Inches(indent))))
        pPr.set("indent", str(int(-Inches(indent))))
    if isinstance(runs, str):
        runs = [(runs, {})]
    for text, opt in runs:
        r = p.add_run()
        r.text = text
        set_run(r, opt.get("size", size), opt.get("color", color),
                opt.get("bold", bold), opt.get("font", font), opt.get("spc", spc))
    return p


def rect(slide, x, y, w, h, fill=None, line=None, lw=1.0, shape=MSO_SHAPE.RECTANGLE,
         radius=None):
    s = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    s.shadow.inherit = False
    style = s._element.find(qn("p:style"))
    if style is not None:
        s._element.remove(style)
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid()
        s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
        s.line.width = Pt(lw)
    if radius is not None and shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        s.adjustments[0] = radius
    if s.has_text_frame:
        s.text_frame.word_wrap = True
    return s


def new_slide(prs, bg=PAPER):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = bg
    return s


def frame(slide, section, title, page, dark=False):
    kicker_color = GOLD_LIGHT if dark else GOLD
    title_color = CREAM if dark else INK
    rule_color = RGBColor(0x4A, 0x42, 0x36) if dark else LINE
    par(textbox(slide, 0.85, 0.52, 6.0, 0.3), section, size=10, color=kicker_color,
        bold=True, spc=180, first=True)
    par(textbox(slide, 0.85, 0.80, 10.0, 0.62), title, size=25, color=title_color,
        bold=True, line=1.1, first=True)
    rect(slide, 0.85, 1.52, 11.63, 0.012, fill=rule_color)
    fcolor = RGBColor(0x9A, 0x8F, 0x7C) if dark else MUTED
    par(textbox(slide, 0.85, 7.05, 6.0, 0.24), "戏迷园地 · 使用手册", size=8.5,
        color=fcolor, first=True)
    par(textbox(slide, 10.4, 7.05, 2.08, 0.24), f"{page:02d} / {TOTAL}", size=8.5,
        color=fcolor, align=PP_ALIGN.RIGHT, first=True)


def shot(name, out_name=None, box=None):
    """返回（必要时裁剪过的）截图路径。box 为 (l, t, r, b) 像素。"""
    src = os.path.join(SHOTS, name + ".png")
    if not box:
        return src
    out_name = out_name or (name + "-crop")
    dst = os.path.join(BUILD, out_name + ".png")
    Image.open(src).crop(box).save(dst)
    return dst


def img_h(path, w):
    im = Image.open(path)
    return w * im.size[1] / im.size[0]


def picture(slide, path, x, y, w=None, h=None, border=True):
    kw = {}
    if w is not None:
        kw["width"] = Inches(w)
    if h is not None:
        kw["height"] = Inches(h)
    pic = slide.shapes.add_picture(path, Inches(x), Inches(y), **kw)
    if border:
        pic.line.color.rgb = RGBColor(0xD5, 0xCC, 0xBB)
        pic.line.width = Pt(0.75)
    return pic


def bullets(slide, x, y, w, items, size=13, gap=9, line=1.42, marker="·",
            marker_color=GOLD, lead_color=INK, h=4.6):
    tf = textbox(slide, x, y, w, h)
    for i, item in enumerate(items):
        if isinstance(item, tuple):
            lead, rest = item
            runs = [(marker + "  ", {"color": marker_color, "bold": True}),
                    (lead, {"bold": True, "color": lead_color})]
            if rest:
                runs.append(("  " + rest, {}))
        else:
            runs = [(marker + "  ", {"color": marker_color, "bold": True}), (item, {})]
        par(tf, runs, size=size, color=INK_SOFT, after=gap, line=line,
            first=(i == 0), indent=0.2)
    return tf


def code_panel(slide, x, y, w, h, lines, size=11.5, label=None):
    rect(slide, x, y, w, h, fill=DARK, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    tf = textbox(slide, x + 0.28, y + 0.2, w - 0.5, h - 0.36)
    if label:
        par(tf, label, size=8.5, color=RGBColor(0x8F, 0x86, 0x74), bold=True,
            spc=120, after=8, first=True)
        first = False
    else:
        first = True
    for text, color in lines:
        par(tf, text, size=size, color=color, font=MONO, after=2, line=1.5, first=first)
        first = False


def note(slide, x, y, w, text, size=11, h=0.72, label="提示"):
    rect(slide, x, y, w, h, fill=RGBColor(0xF1, 0xE9, 0xDB),
         shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    tf = textbox(slide, x + 0.24, y + 0.14, w - 0.48, h - 0.24)
    par(tf, [(label + "  ", {"bold": True, "color": RED}), (text, {})],
        size=size, color=INK_SOFT, line=1.42, first=True)


def table(slide, x, y, w, col_widths, rows, size=11, row_h=0.42,
          header_fill=DARK, header_color=CREAM, zebra=RGBColor(0xF1, 0xEB, 0xE0)):
    nrows, ncols = len(rows), len(rows[0])
    shape = slide.shapes.add_table(nrows, ncols, Inches(x), Inches(y), Inches(w),
                                   Inches(row_h * nrows))
    tbl = shape.table
    tbl.first_row = True
    tbl.horz_banding = False
    for c, cw in enumerate(col_widths):
        tbl.columns[c].width = Inches(cw)
    for r in range(nrows):
        tbl.rows[r].height = Inches(row_h)
        for c in range(ncols):
            cell = tbl.cell(r, c)
            cell.margin_left = Inches(0.12)
            cell.margin_right = Inches(0.08)
            cell.margin_top = Inches(0.04)
            cell.margin_bottom = Inches(0.04)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            is_head = r == 0
            cell.fill.solid()
            if is_head:
                cell.fill.fore_color.rgb = header_fill
            elif r % 2 == 0:
                cell.fill.fore_color.rgb = zebra
            else:
                cell.fill.fore_color.rgb = PAPER
            tf = cell.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = ""
            run = p.add_run()
            run.text = str(rows[r][c])
            set_run(run, size, header_color if is_head else INK_SOFT, bold=is_head)
    return shape


# ---------- 开始 ----------
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

# ============ 01 封面 ============
s = new_slide(prs, DARK)
rect(s, 8.35, -1.6, 7.2, 7.2, fill=None, line=RGBColor(0x39, 0x33, 0x29), lw=0.75,
     shape=MSO_SHAPE.OVAL)
rect(s, 9.35, -0.6, 5.2, 5.2, fill=None, line=RGBColor(0x33, 0x2D, 0x24), lw=0.75,
     shape=MSO_SHAPE.OVAL)
par(textbox(s, 1.1, 1.12, 6.4, 0.3), "个人戏曲媒体库 · 使用手册", size=11, color=GOLD_LIGHT,
    bold=True, spc=260, first=True)
par(textbox(s, 1.05, 1.95, 6.6, 1.2), "戏迷园地", size=58, color=CREAM, bold=True,
    line=1.05, first=True)
rect(s, 1.1, 3.22, 1.35, 0.045, fill=GOLD)
par(textbox(s, 1.1, 3.55, 6.2, 0.9), "从投放文件到在线听戏", size=22,
    color=RGBColor(0xC9, 0xBE, 0xAB), first=True)
par(textbox(s, 1.1, 4.12, 6.2, 0.9), "一份写给使用者的完整操作说明", size=13,
    color=RGBColor(0x9C, 0x91, 0x7E), first=True)
par(textbox(s, 1.1, 6.32, 6.6, 0.3), "v1.1   ｜   2026 年 10 月   ｜   Windows + IIS 部署",
    size=10, color=RGBColor(0x8E, 0x84, 0x72), first=True)
rect(s, 7.05, 1.55, 5.55, 4.32, fill=RGBColor(0x2B, 0x27, 0x22))
picture(s, shot("01-home"), 7.25, 1.75, w=5.15, border=False)

# ============ 02 目录 ============
s = new_slide(prs)
par(textbox(s, 0.85, 0.85, 6.0, 0.3), "目录", size=10, color=GOLD, bold=True, spc=240, first=True)
par(textbox(s, 0.85, 1.15, 8.0, 0.7), "这本手册怎么读", size=26, color=INK, bold=True, first=True)
rect(s, 0.85, 1.95, 11.63, 0.012, fill=LINE)
toc = [
    ("01", "认识它", "三个部分怎样配合，用起来只有三步", "P03"),
    ("02", "整理媒体库", "目录约定、标题与封面、支持哪些格式", "P05"),
    ("03", "生成索引", "配置文件、手动扫描、每分钟自动扫描", "P07"),
    ("04", "使用网站", "首页、分类、搜索、播放条", "P10"),
    ("05", "个性化", "断点续播、收藏连播、图片大图、手机端", "P14"),
    ("06", "维护与排错", "常见问题速查、备份与迁移", "P18"),
]
for i, (num, name, desc, ref) in enumerate(toc):
    col = i % 2
    row = i // 2
    x = 0.85 + col * 6.0
    y = 2.4 + row * 1.5
    par(textbox(s, x, y, 1.0, 0.45), num, size=22, color=GOLD, bold=True, first=True)
    par(textbox(s, x + 0.95, y + 0.02, 4.4, 0.35),
        [(name, {"bold": True, "size": 16, "color": INK}),
         ("    " + ref, {"size": 9.5, "color": GOLD, "bold": True})],
        size=16, first=True)
    par(textbox(s, x + 0.95, y + 0.5, 4.4, 0.5), desc, size=11.5, color=MUTED, first=True)
par(textbox(s, 0.85, 6.35, 11.63, 0.4),
    "读完 01–04 就能正常使用；05 是按需开启的个性化功能，06 留到出问题时查。",
    size=10.5, color=MUTED, first=True)

# ============ 03 架构 ============
s = new_slide(prs)
frame(s, "一 · 先看全貌", "三个部分，各管一段", 3)
blocks = [
    ("媒体文件夹", "你唯一动手的地方", "D:\\xiqu-media\\ 按剧种分文件夹，音视频直接放进去，随时增删。", RED),
    ("扫描器", "把文件夹变成清单", "每分钟遍历一次，识别格式、读取时长，生成 index.json。", GOLD),
    ("静态网站", "浏览器里看和听", "IIS 托管纯静态页面，读清单后完成浏览、搜索、播放。", RGBColor(0x6B, 0x5B, 0x4A)),
]
for i, (title, sub, desc, color) in enumerate(blocks):
    x = 0.85 + i * 4.02
    rect(s, x, 1.95, 3.72, 2.3, fill=WHITE, line=LINE)
    rect(s, x, 1.95, 3.72, 0.06, fill=color)
    par(textbox(s, x + 0.28, 2.22, 3.2, 0.4), title, size=17, color=INK, bold=True, first=True)
    par(textbox(s, x + 0.28, 2.66, 3.2, 0.3), sub, size=11, color=color if i else RED,
        bold=True, first=True)
    par(textbox(s, x + 0.28, 3.06, 3.16, 1.1), desc, size=11.5, color=INK_SOFT, line=1.5, first=True)
    if i < 2:
        par(textbox(s, x + 3.74, 2.95, 0.3, 0.4), "→", size=17, color=GOLD, bold=True,
            align=PP_ALIGN.CENTER, first=True)
note(s, 0.85, 4.62, 11.63,
     "三者互不依赖：扫描器停了，旧索引照常能听；索引损坏或删了，重跑一次扫描即可恢复；网站本身没有任何后台逻辑。",
     size=11.5, h=0.8)
par(textbox(s, 0.85, 5.75, 11.63, 0.8),
    "数据只朝一个方向流动 —— 文件是源，索引是快照，网页只是读快照。所以标题、分类永远以文件名和文件夹名为准，"
    "不需要在网页上编辑任何信息。", size=11, color=MUTED, line=1.55, first=True)

# ============ 04 三步 ============
s = new_slide(prs)
frame(s, "一 · 先看全貌", "用起来只有三步", 4)
steps = [
    ("放", "把音视频拷进对应剧种的文件夹", "文件名就是标题，同目录放一张同名图片就是封面。"),
    ("扫", "等计划任务，或手动跑一次扫描", "默认每分钟一次；想立刻生效就执行 node scan.js。"),
    ("看", "刷新网页，新内容已在「最近添加」", "浏览、搜索、播放都在浏览器里完成，无需登录。"),
]
for i, (num, title, desc) in enumerate(steps):
    x = 0.85 + i * 4.02
    rect(s, x, 1.95, 3.72, 2.25, fill=WHITE, line=LINE)
    rect(s, x + 0.3, 2.22, 0.62, 0.62, fill=RED, shape=MSO_SHAPE.OVAL)
    par(textbox(s, x + 0.3, 2.33, 0.62, 0.4), str(i + 1), size=17, color=CREAM, bold=True,
        align=PP_ALIGN.CENTER, first=True)
    par(textbox(s, x + 1.05, 2.26, 2.4, 0.5), num, size=19, color=INK, bold=True, first=True)
    par(textbox(s, x + 0.32, 3.02, 3.1, 0.6), title, size=12.5, color=INK, bold=True,
        line=1.4, first=True)
    par(textbox(s, x + 0.32, 3.62, 3.12, 0.5), desc, size=10.5, color=MUTED, line=1.45, first=True)
note(s, 0.85, 4.62, 11.63,
     "改文件名、移动文件等于换了一条记录：它的播放进度和收藏会失效。内容没变、只是重新扫描，不受影响。",
     size=11.5, h=0.8)
par(textbox(s, 0.85, 5.75, 11.63, 0.5),
    "其余一切自动：封面识别、时长读取、去重、增量更新、打不开的文件自动剔除，都不需要人工干预。",
    size=11, color=MUTED, first=True)

# ============ 05 目录约定 ============
s = new_slide(prs)
frame(s, "二 · 整理媒体库", "媒体库怎么摆：一个文件夹就是一个剧种", 5)
code_panel(s, 0.85, 1.95, 7.1, 3.6, [
    ("D:\\xiqu-media\\", CREAM),
    ("    京剧\\", CREAM),
    ("        贵妃醉酒-梅兰芳.mp3", CREAM),
    ("        贵妃醉酒-梅兰芳.jpg    ← 同名封面（可选）", RGBColor(0x9C, 0x8F, 0x76)),
    ("        霸王别姬\\", CREAM),
    ("            看大王在帐中和衣睡稳.mp3", CREAM),
    ("    豫剧\\", CREAM),
    ("    越剧\\", CREAM),
    ("    _回收站\\                 ← 下划线开头，不扫描", RGBColor(0x9C, 0x8F, 0x76)),
], size=12.5, label="媒体根目录（config.json 的 mediaRoot）")
bullets(s, 8.35, 2.0, 4.15, [
    ("第一层 = 剧种", "文件夹名原样成为分类名，想加剧种就新建文件夹。"),
    ("子目录随意", "再深的分层只影响路径，分类永远只取第一层。"),
    ("根目录散文件", "直接放在根目录下的，归入「未分类」。"),
    ("下划线开头", "整个文件夹跳过不扫描，适合放暂存、回收站。"),
    ("图片同样入库", "剧照、戏单放进剧种文件夹，会成为图片条目。"),
], size=11.5, gap=12)
par(textbox(s, 0.85, 5.75, 7.1, 0.5),
    "封面的同名图片不会单独成卡片 —— 它只作为那条音视频的缩略图。",
    size=10.5, color=MUTED, first=True)

# ============ 06 命名 / 封面 / 格式 ============
s = new_slide(prs)
frame(s, "二 · 整理媒体库", "标题、封面、格式：只有三条规矩", 6)
rules = [
    ("标题就是文件名", "去掉扩展名，整段作为标题，不做拆分。想改标题就改文件名。"),
    ("封面是同名图片", "同目录下同名 .jpg / .jpeg / .png（大小写不限）自动成为缩略图；没有就用占位图。"),
    ("不认识就不收", "浏览器放不了的格式（avi、rmvb、flv…）扫描时跳过，并在控制台打印警告。"),
]
for i, (t, d) in enumerate(rules):
    y = 1.95 + i * 1.12
    par(textbox(s, 0.85, y, 5.6, 0.32), t, size=14, color=INK, bold=True, first=True)
    par(textbox(s, 0.85, y + 0.36, 5.6, 0.55), d, size=11, color=INK_SOFT, line=1.45, first=True)
rows = [
    ["类型", "支持的扩展名", "点开后的行为"],
    ["音频", "mp3  m4a  flac  wav  aac", "底部播放条播放"],
    ["视频", "mp4  webm", "列表上方弹出大播放器"],
    ["图片", "jpg  jpeg  png  gif  webp  bmp", "打开大图查看器"],
]
table(s, 7.15, 1.95, 5.35, [1.0, 2.6, 1.75], rows, size=10.5, row_h=0.56)
rect(s, 0.85, 5.05, 11.63, 1.0, fill=WHITE, line=LINE)
par(textbox(s, 1.1, 5.2, 11.1, 0.3),
    [("举例  ", {"bold": True, "color": RED}),
     ("京剧\\贵妃醉酒-梅兰芳.mp3", {"font": MONO}),
     ("  ＋  ", {"color": MUTED}),
     ("贵妃醉酒-梅兰芳.jpg", {"font": MONO})],
    size=11.5, color=INK_SOFT, first=True)
par(textbox(s, 1.1, 5.6, 11.1, 0.3),
    "→ 卡片标题显示「贵妃醉酒-梅兰芳」，缩略图用那张 jpg；没有 jpg 时用文件名前几个字占位。",
    size=10.5, color=MUTED, first=True)
par(textbox(s, 0.85, 6.35, 11.63, 0.4),
    "时长由 ffprobe 读取：没装或读取失败只是不显示时长，播放、搜索、收藏都不受影响。",
    size=10.5, color=MUTED, first=True)

# ============ 07 配置 ============
s = new_slide(prs)
frame(s, "三 · 生成索引", "一份配置文件，五个字段", 7)
code_panel(s, 0.85, 1.95, 5.9, 3.0, [
    ("{", CREAM),
    ('  "mediaRoot":  "D:\\\\xiqu-media",', CREAM),
    ('  "output":     "..\\\\site\\\\index.json",', CREAM),
    ('  "baseUrl":    "/media",', CREAM),
    ('  "ffprobe":    "ffprobe",', CREAM),
    ('  "skipPrefix": "_"', CREAM),
    ("}", CREAM),
], size=11.5, label="scanner / config.json")
par(textbox(s, 0.85, 5.2, 5.9, 0.9),
    "部署后只需要改这一个文件。路径既可以写绝对路径，也可以写相对 config.json 所在目录的路径。",
    size=11, color=MUTED, line=1.55, first=True)
note(s, 0.85, 6.05, 5.9,
     "JSON 里反斜杠要写成两个（\\\\），或者干脆用正斜杠 /，Windows 一样能认。",
     size=10, h=0.75)
rows = [
    ["字段", "作用与注意点"],
    ["mediaRoot", "媒体根目录，放音视频的那个文件夹"],
    ["output", "索引写到哪里；默认写到同级 site 目录"],
    ["baseUrl", "媒体 URL 前缀，必须与 IIS 虚拟目录别名一致"],
    ["ffprobe", "ffprobe.exe 的路径；没有就保持原样"],
    ["skipPrefix", "以此开头的文件夹跳过，默认下划线"],
]
table(s, 7.15, 1.95, 5.35, [1.35, 4.0], rows, size=10.5, row_h=0.6)

# ============ 08 手动扫描 ============
s = new_slide(prs)
frame(s, "三 · 生成索引", "手动跑一次，立刻生效", 8)
code_panel(s, 0.85, 1.95, 6.3, 1.4, [
    ("cd E:\\inetpub\\xiqu\\scanner", CREAM),
    ("node scan.js", CREAM),
], size=12.5, label="PowerShell")
code_panel(s, 0.85, 3.55, 6.3, 1.3, [
    ("提示：ffprobe 不可用，本次扫描不提取时长…", RGBColor(0x9C, 0x8F, 0x76)),
    ("扫描完成：共 326 条（新增/更新 326，保留 0，移除 20）", RGBColor(0x9A, 0xC4, 0x8F)),
], size=10.5, label="正常输出")
bullets(s, 7.35, 1.95, 5.15, [
    ("新增/更新", "第一次出现，或文件大小、修改时间变了。"),
    ("保留", "没变化，直接复用上次结果，不会重复读时长。"),
    ("移除", "文件被删掉或移出了媒体目录。"),
], size=11.5, gap=14)
note(s, 7.35, 4.4, 5.15,
     "同一时间只会跑一个扫描。重叠的那次会打印「上次扫描仍在进行，跳过本次」，旧索引不受影响。",
     size=10, h=0.95, label="并发")
note(s, 7.35, 5.55, 5.15,
     "文件没变就不会重读时长，所以几千条的库，扫描通常几秒就结束。",
     size=10, h=0.75, label="增量")
note(s, 0.85, 5.15, 6.3,
     "报错「媒体根目录不存在」时直接退出，旧索引一个字都不改 —— 先确认 mediaRoot 路径。",
     size=10, h=0.85)

# ============ 09 定时扫描 ============
s = new_slide(prs)
frame(s, "三 · 生成索引", "让计划任务每分钟扫一次", 9)
code_panel(s, 0.85, 1.95, 11.63, 1.05, [
    ('schtasks /Create /TN "XimiGardenScan" /SC MINUTE /MO 1 /F '
     '/TR "node E:\\inetpub\\xiqu\\scanner\\scan.js"', CREAM),
], size=10.5, label="管理员 PowerShell")
par(textbox(s, 0.85, 3.2, 11.63, 0.34), "四件事确认一次，之后就不用再管", size=13,
    color=INK, bold=True, first=True)
items = [
    ("账户权限", "任务账户要能读媒体目录、能写 site 目录（生成 index.json）。"),
    ("长期运行", "设为「不管用户是否登录都运行」，并保证该账户密码长期有效。"),
    ("验证生效", "Get-Item …\\site\\index.json 的修改时间应每分钟在变。"),
    ("临时刷新", "改完文件想马上看到，直接 node scan.js，不必等下一分钟。"),
]
for i, (t, d) in enumerate(items):
    x = 0.85 + (i % 2) * 5.95
    y = 3.62 + (i // 2) * 1.16
    rect(s, x, y, 5.65, 1.0, fill=WHITE, line=LINE)
    par(textbox(s, x + 0.25, y + 0.16, 1.3, 0.3), t, size=11, color=RED, bold=True, first=True)
    par(textbox(s, x + 1.55, y + 0.16, 3.9, 0.7), d, size=10.5, color=INK_SOFT, line=1.45, first=True)
note(s, 0.85, 6.1, 11.63,
     "网站内容一直不更新时，先看任务是否还在运行（schtasks /Query /TN XimiGardenScan）—— 计划任务因改密码失效是最常见的原因。",
     size=11, h=0.72)

# ============ 10 首页 ============
s = new_slide(prs)
frame(s, "四 · 使用网站", "首页：剧种入口 + 最近添加", 10)
picture(s, shot("01-home"), 5.55, 1.98, w=6.95)
bullets(s, 0.85, 2.05, 4.3, [
    ("按爱好浏览", "一个剧种一张卡，数字是该剧种的条目数。"),
    ("最近添加", "按文件时间倒序，取最新 12 条。"),
    ("顶部导航", "首页 / 收藏，右侧是搜索框。"),
    ("♡ 直接收藏", "点卡片上的心，不会打断浏览和播放。"),
    ("置顶按钮", "右下角箭头点一下回顶部，按住还能拖到顺手的位置。"),
], size=11.5, gap=12)

# ============ 11 分类 ============
s = new_slide(prs)
frame(s, "四 · 使用网站", "分类页：按剧种看全部", 11)
cat_path = shot("02-category", "cat-strip", (0, 0, 2880, 800))
picture(s, cat_path, 0.85, 1.95, w=11.63)
cards = [
    ("数量与排序", "标题旁是总条数；右侧下拉切换「最新添加 / 名称」。"),
    ("分页", "每页 50 条，底部数字按钮翻页。"),
    ("卡片信息", "封面、标题、剧种、时长、添加日期、播放次数。"),
]
for i, (t, d) in enumerate(cards):
    x = 0.85 + i * 3.95
    par(textbox(s, x, 5.5, 3.6, 0.3), t, size=12.5, color=INK, bold=True, first=True)
    par(textbox(s, x, 5.86, 3.65, 0.7), d, size=10.5, color=INK_SOFT, line=1.45, first=True)
par(textbox(s, 0.85, 6.55, 11.63, 0.4),
    "收藏过的条目显示红心；听过一部分的显示「已听 N%」；正在播放的卡片高亮并标注「正在播放」。",
    size=10.5, color=MUTED, first=True)

# ============ 12 搜索 ============
s = new_slide(prs)
frame(s, "四 · 使用网站", "搜索：输入即筛，只匹配标题", 12)
search_path = shot("03-search", "search-strip", (0, 0, 2880, 560))
picture(s, search_path, 0.85, 1.95, w=11.63)
cards = [
    ("输入即筛", "停顿 0.15 秒后出结果，不用按回车。"),
    ("匹配范围", "只做标题子串匹配，不搜剧种、不搜其他字段。"),
    ("结果页", "和分类页一样能播放、收藏；清空搜索框回到首页。"),
]
for i, (t, d) in enumerate(cards):
    x = 0.85 + i * 3.95
    par(textbox(s, x, 4.55, 3.6, 0.3), t, size=12.5, color=INK, bold=True, first=True)
    par(textbox(s, x, 4.91, 3.65, 0.7), d, size=10.5, color=INK_SOFT, line=1.45, first=True)
rect(s, 0.85, 5.85, 11.63, 0.85, fill=WHITE, line=LINE)
par(textbox(s, 1.1, 6.0, 11.1, 0.55),
    [("举例  ", {"bold": True, "color": RED}),
     ("搜「贵妃」只命中标题里含这两个字的条目；想找某位名家的全部作品，直接搜人名（如「梅兰芳」）。", {})],
    size=11, color=INK_SOFT, line=1.4, first=True)

# ============ 13 播放条 ============
s = new_slide(prs)
frame(s, "四 · 使用网站", "播放条：所有控制都在底部一排", 13)
picture(s, shot("04-playing"), 5.55, 1.98, w=6.95)
items = [
    ("上一曲 / 下一曲", "按当前列表顺序换曲"),
    ("播放 / 暂停", "点标题、点封面也一样"),
    ("循环", "关 → 列表循环 → 单曲循环"),
    ("进度条", "随便拖，拖动即跳转"),
    ("断点续播", "↻ 开关，见下页"),
    ("音量 / 收藏", "拖滑块、点红心"),
]
tf = textbox(s, 0.85, 2.05, 4.3, 3.4)
for i, (k, v) in enumerate(items):
    par(tf, [(k + "　", {"bold": True, "color": INK}), (v, {})],
        size=11, color=INK_SOFT, after=10, line=1.35, first=(i == 0))
note(s, 0.85, 5.35, 4.35,
     "视频不占播放条：点开后在列表上方弹出大播放器，右上角 ✕ 收起，声音与进度照常。",
     size=10, h=1.15)

# ============ 14 断点续播 ============
s = new_slide(prs)
frame(s, "五 · 个性化", "断点续播：默认关，开一次就一直记得", 14)
resume_list = shot("06-resume", "resume-list", (0, 0, 2880, 1000))
resume_bar = shot("06-resume", "resume-bar", (1940, 1635, 2876, 1796))
picture(s, resume_list, 5.55, 1.98, w=6.95)
picture(s, resume_bar, 5.55, 4.62, w=6.95)
par(textbox(s, 5.55, 5.85, 6.95, 0.4),
    "播放条上的 ↻ 就是续播开关，开启时变成金色 —— 上面放大了它所在的右侧控制区。",
    size=9.5, color=MUTED, first=True)
bullets(s, 0.85, 2.0, 4.35, [
    ("先打开开关", "点播放条上的 ↻，按钮变金色即开启；状态存在浏览器里，刷新、重开都还在。"),
    ("自动接着听", "点开听过的条目，直接从上次的位置继续。"),
    ("每 5 秒记一次", "听完自动清除；列表上的「已听 N%」就是进度。"),
    ("关掉就作废", "关闭后从头发音，并清掉该条目的旧进度。"),
], size=10.8, gap=13)
note(s, 0.85, 5.95, 4.35,
     "记录存在本机浏览器（localStorage），换电脑、清缓存会丢；按文件路径绑定，改名或移动后失效。",
     size=10, h=1.0)

# ============ 15 收藏 ============
s = new_slide(prs)
frame(s, "五 · 个性化", "收藏：攒一批，一次听完", 15)
fav_path = shot("05-favorites", "fav-strip", (0, 0, 2880, 1340))
picture(s, fav_path, 5.55, 1.98, w=6.95)
bullets(s, 0.85, 2.0, 4.3, [
    ("随处可收藏", "列表卡片和播放条上的 ♡ 都能点，再点取消。"),
    ("播放全部", "按收藏页顺序连播；纯图片收藏不显示这个按钮。"),
    ("连播与循环", "一首播完自动下一首；配合播放条上的循环按钮，可单曲或列表循环。"),
    ("只存 id", "收藏记录很小；索引里找不到的条目会被静默跳过。"),
], size=11, gap=13)
par(textbox(s, 0.85, 5.95, 4.3, 0.7),
    "收藏是「我的清单」，不占用服务器空间，也不影响别人 —— 本站只有你一个人在用。",
    size=10, color=MUTED, line=1.5, first=True)

# ============ 16 图片 ============
s = new_slide(prs)
frame(s, "五 · 个性化", "图片：剧照、戏单也能放进同一个库", 16)
picture(s, shot("07-lightbox"), 5.55, 1.98, w=6.95)
bullets(s, 0.85, 2.0, 4.3, [
    ("同一套索引", "图片和音视频一起扫描，卡片直接显示缩略图。"),
    ("点开看大图", "深色遮罩，顶部是「剧种 · 标题」和页码。"),
    ("键盘可翻页", "← → 翻页，Esc 或 ✕ 关闭，点空白处也关。"),
    ("不打断播放", "看大图时背景音频继续，关掉就回到原处。"),
], size=11, gap=13)
note(s, 0.85, 6.0, 4.3,
     "被音视频当作封面的同名图片，不会单独生成卡片。", size=10, h=0.7)

# ============ 17 手机 ============
s = new_slide(prs)
frame(s, "五 · 个性化", "手机：迷你条 + 全屏播放页", 17)
picture(s, shot("09-mobile-playing"), 6.55, 1.95, h=4.95)
picture(s, shot("10-mobile-expanded"), 9.05, 1.95, h=4.95)
bullets(s, 0.85, 2.0, 5.35, [
    ("顶栏两行", "窄屏时搜索框占满一整行，不挤占导航。"),
    ("迷你条", "播放/暂停、标题、下一曲、收藏，再加一个 ▲ 展开。"),
    ("全屏播放页", "点 ▲ 打开：大封面、大进度条、上一曲/下一曲/循环/音量/收藏；点「收起」或 Esc 返回。"),
    ("为手指设计", "按钮不小于 44px，字更大，长标题换行不截断。"),
    ("添加到主屏", "在手机浏览器里「添加到主屏幕」，用起来接近一个 App。"),
], size=10.5, gap=12, line=1.45)

# ============ 18 常见问题 ============
s = new_slide(prs)
frame(s, "六 · 维护与排错", "常见问题速查", 18)
rows = [
    ["现象", "原因与处理"],
    ["首页提示「索引加载失败」", "扫描从未成功或输出路径不对：手动跑一次 node scan.js，确认 site\\index.json 有更新。"],
    ["新放的文件看不到", "等满一分钟；仍不出现就查计划任务是否在跑、账户有没有写权限。"],
    ["条目不显示时长", "没装 ffprobe 或读取失败：装好后把路径写进 config.json，再跑一次扫描。"],
    ["点开提示「文件可能已被移除」", "文件被删或改名了，重跑扫描；该条目会自动从列表消失。"],
    ["收藏、播放次数全没了", "这些数据存在浏览器本地，清缓存、换浏览器、换设备都会丢，属正常现象。"],
    ["进度条拖不动、一直 0:00", "媒体虚拟目录或 MIME 没配好：确认 /media 可访问，且 .mp3 / .mp4 有对应 MIME。"],
]
table(s, 0.85, 1.95, 11.63, [3.55, 8.08], rows, size=10.5, row_h=0.6)
par(textbox(s, 0.85, 6.35, 11.63, 0.4),
    "排错第一步永远是：手动跑一次 node scan.js，看它打印什么。", size=10.5, color=MUTED, first=True)

# ============ 19 维护 ============
s = new_slide(prs)
frame(s, "六 · 维护与排错", "日常维护：其实只有两件事", 19)
cards = [
    ("备份媒体目录", "D:\\xiqu-media 是唯一需要备份的东西。index.json 随时能从文件重建，不必备份。"),
    ("增删改文件", "照常操作即可，扫描会跟上。改名等于新条目，旧的续播与收藏失效。"),
    ("迁移或重装", "拷走 site + scanner + 媒体目录，改 config.json 的 mediaRoot / baseUrl，建好虚拟目录，跑一次扫描。"),
    ("播放异常", "先换最新版浏览器；手机用系统浏览器打开同一网址，问题多半在浏览器而不在站上。"),
]
for i, (t, d) in enumerate(cards):
    x = 0.85 + (i % 2) * 5.95
    y = 1.95 + (i // 2) * 1.85
    rect(s, x, y, 5.65, 1.6, fill=WHITE, line=LINE)
    rect(s, x, y, 0.055, 1.6, fill=GOLD)
    par(textbox(s, x + 0.3, y + 0.22, 4.9, 0.34), t, size=14, color=INK, bold=True, first=True)
    par(textbox(s, x + 0.3, y + 0.66, 5.0, 0.85), d, size=10.5, color=INK_SOFT, line=1.5, first=True)
note(s, 0.85, 5.85, 11.63,
     "浏览器本地数据（收藏、进度、播放次数）不会跟着服务器走：换设备就是空的，这属于设计而不是故障。",
     size=11, h=0.8)

# ============ 20 封底 ============
s = new_slide(prs, DARK)
rect(s, 8.2, 4.6, 7.0, 7.0, fill=None, line=RGBColor(0x35, 0x2F, 0x26), lw=0.75,
     shape=MSO_SHAPE.OVAL)
par(textbox(s, 1.1, 1.25, 6.0, 0.3), "记住这三步就够了", size=11, color=GOLD_LIGHT, bold=True,
    spc=240, first=True)
par(textbox(s, 1.05, 1.9, 9.6, 0.85), "放文件  →  等一分钟  →  刷新页面", size=34,
    color=CREAM, bold=True, first=True)
rect(s, 1.1, 2.95, 1.35, 0.045, fill=GOLD)
par(textbox(s, 1.1, 3.25, 8.4, 0.9),
    "剩下的交给扫描器和浏览器：分类、搜索、封面、时长都会自己长出来。",
    size=14, color=RGBColor(0xBF, 0xB4, 0xA0), first=True)
par(textbox(s, 1.1, 4.15, 4.0, 0.3), "命令备忘", size=9.5, color=GOLD_LIGHT, bold=True,
    spc=200, first=True)
cmds = [
    ("node E:\\inetpub\\xiqu\\scanner\\scan.js", "手动扫描一次"),
    ("schtasks /Query /TN XimiGardenScan", "查看定时任务"),
    ("Get-Item …\\site\\index.json", "看索引更新时间"),
]
for i, (cmd, desc) in enumerate(cmds):
    y = 4.55 + i * 0.52
    par(textbox(s, 1.1, y, 5.1, 0.3), cmd, size=10, color=RGBColor(0xD9, 0xCF, 0xBC),
        font=MONO, first=True)
    par(textbox(s, 6.3, y, 3.0, 0.3), desc, size=9.5, color=RGBColor(0x8E, 0x84, 0x72),
        first=True)
par(textbox(s, 1.1, 6.6, 8.0, 0.3), "戏迷园地 · 用户手册   v1.1   ｜   2026 年 10 月",
    size=9.5, color=RGBColor(0x7E, 0x75, 0x65), first=True)

prs.save(OUT)
print("saved:", OUT, os.path.getsize(OUT), "bytes")
print("slides:", len(prs.slides._sldIdLst))
