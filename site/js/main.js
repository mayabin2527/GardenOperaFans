import { loadIndex } from './store.js';
import { createLocalData } from './localdata.js';
import { createPlayer } from './player.js';
import { openLightbox } from './lightbox.js';
import { renderHome } from './views/home.js';
import { renderCategory } from './views/category.js';
import { renderSearch } from './views/search.js';
import { renderFavorites } from './views/favorites.js';
import { esc } from './views/render.js';
import { initCardFx, destroyCardFx } from './cardsfx.js';

const app = document.getElementById('app');
const searchInput = document.getElementById('search-input');

async function boot() {
  let index;
  try {
    index = await loadIndex('index.json');
    // 形状校验：旧版扫描器/手工编辑产生缺 items 的 JSON 时给出明确提示而非白屏
    if (!Array.isArray(index.items)) throw new Error('index.json 结构无效（缺少 items）');
    if (!Array.isArray(index.categories)) throw new Error('index.json 结构无效（缺少 categories）');
  } catch (err) {
    app.innerHTML = `<div class="error-box">索引加载失败：${esc(err.message)}<br>请确认已运行扫描工具生成 index.json</div>`;
    return;
  }

  const ctx = {
    items: index.items,
    categories: index.categories,
    localData: createLocalData(),
    sortKey: 'newest',
    rerender: () => route(),
    onTrackChange: id => { ctx.playingId = id ?? null; syncPlayingCard(); }
  };
  const player = createPlayer(ctx);
  function bumpCount(id) {
    // 计数 +1 并就地刷新当前页可见卡片的"播放 N 次"（不整页重渲染，避免打断滚动与播放中状态）
    const n = ctx.localData.bumpCount(id); // localdata 返回最新次数
    ctx.counts = { ...ctx.counts, [id]: n }; // 同步内存映射，后续整页渲染不回落
    const suffix = ` · 播放 ${n} 次`;
    document.querySelectorAll('.card[data-id]').forEach(card => {
      if (card.dataset.id !== id) return;
      const m = card.querySelector('.m');
      if (m) m.textContent = m.textContent.replace(/ · 播放 \d+ 次$/, '') + suffix;
    });
  }
  ctx.playListAndPlay = (list, id) => {
    // 纯播放调度（"播放全部"、连播切歌等批量路径也走这里）；计数只在单条点播入口（openOrPlay/playById）发生
    const playable = list.filter(i => i.type !== 'image'); // 图片走灯箱查看，不进入播放队列；全为图片时不打扰当前播放
    if (!playable.length) return;
    player.playList(playable, id);
  };
  // 列表卡片统一入口：点开即计一次（口径：点开就算，含图片查看）
  ctx.openOrPlay = (id, list) => {
    const pool = list || ctx.items;
    const item = pool.find(i => i.id === id);
    if (!item) return;
    bumpCount(id);
    if (item.type === 'image') { openLightbox(pool, id); return; } // 图片：开大图灯箱（翻页上下文=当前列表）
    ctx.playListAndPlay(pool, id);
  };
  ctx.playById = id => {
    // 首页卡片单条点击：单条队列 + 后续不连播（既有设计）
    const item = ctx.items.find(i => i.id === id);
    if (!item) return;
    bumpCount(id);
    ctx.playListAndPlay([item], id);
  };
  ctx.onMissing = item => {
    ctx.items = ctx.items.filter(i => i.id !== item.id);
    ctx.localData.removeProgress(item.id); // 顺带清理该条目的续播记录，避免残留占用 localStorage
    route();
  };

  function updateNav(hash) {
    document.querySelectorAll('.nav a').forEach(a => {
      a.classList.remove('active');
      a.removeAttribute('aria-current');
    });
    if (hash === '/') document.querySelector('[data-nav="home"]').classList.add('active');
    if (hash === '/favorites') document.querySelector('[data-nav="favorites"]').classList.add('active');
    const active = document.querySelector('.nav a.active');
    if (active) active.setAttribute('aria-current', 'page'); // 读屏可感知当前位置
  }

  function dec(s) { try { return decodeURIComponent(s); } catch { return s; } }

  function route() {
    ctx.counts = ctx.localData.getCounts(); // 每次渲染前刷新播放次数映射（渲染函数只读 ctx.counts，不重复解析 localStorage）
    const hash = location.hash.slice(1) || '/';
    destroyCardFx(app); // 卡片特效回收：必须在下一次 innerHTML 重建之前（元素还在文档中时销毁最干净）
    if (hash.startsWith('/category/')) {
      const cat = dec(hash.slice(10));
      if (cat) renderCategory(app, ctx, cat); else renderHome(app, ctx);
    } else if (hash.startsWith('/search/')) {
      const q = dec(hash.slice(8));
      if (q) renderSearch(app, ctx, q); else renderHome(app, ctx);
    } else if (hash === '/favorites') renderFavorites(app, ctx);
    else renderHome(app, ctx);
    updateNav(hash);
    syncPlayingCard(); // 视图重渲染后同步播放中卡片高亮（切页后新列表初始状态正确）
    initCardFx(app);   // 卡片特效挂载：route() 每次重建视图，tilt 实例须跟着重建（内部自带四条检查与整段 try/catch）
  }

  // 列表选中效果：给当前播放条目的卡片加 .playing 高亮与"正在播放"徽章；
  // ctx.playingId 为 null（空队列隐藏播放条）时清除全部高亮
  function syncPlayingCard() {
    const old = app.querySelector('.card.playing');
    if (old) {
      old.classList.remove('playing');
      old.removeAttribute('aria-current');
      old.querySelector('.now-tag')?.remove();
    }
    if (!ctx.playingId) return;
    const el = app.querySelector(`.card[data-id="${CSS.escape(String(ctx.playingId))}"]`);
    if (!el) return; // 当前条目不在本视图列表（切到其他分类/搜索等），无需高亮
    el.classList.add('playing');
    el.setAttribute('aria-current', 'true');
    const t = el.querySelector('.t');
    if (t && !t.querySelector('.now-tag')) {
      const tag = document.createElement('span');
      tag.className = 'now-tag';
      tag.textContent = '🔊 正在播放';
      t.appendChild(tag);
    }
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

// 置顶悬浮按钮：点击回顶；按住可拖拽移动（超过 4px 判定为拖拽，不触发回顶）
(function initToTop() {
  const btn = document.getElementById('to-top');
  if (!btn) return;
  let active = false, moved = false, sx = 0, sy = 0;
  btn.addEventListener('pointerdown', e => {
    active = true; moved = false;
    sx = e.clientX; sy = e.clientY;
    btn.setPointerCapture(e.pointerId);
  });
  btn.addEventListener('pointermove', e => {
    if (!active) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (!moved) return;
    btn.classList.add('dragging');
    const r = btn.getBoundingClientRect();
    btn.style.left = Math.max(8, Math.min(r.left + dx, innerWidth - r.width - 8)) + 'px';
    btn.style.top = Math.max(8, Math.min(r.top + dy, innerHeight - r.height - 8)) + 'px';
    btn.style.right = 'auto';
    btn.style.bottom = 'auto'; // 拖拽后改为 left/top 定位，不再跟随播放条
    sx = e.clientX; sy = e.clientY;
  });
  const end = () => {
    active = false;
    btn.classList.remove('dragging');
    if (!moved) window.scrollTo({ top: 0, behavior: 'smooth' }); // 未拖拽视为点击：平滑回顶
  };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
})();

boot();

// 3D 特效层（规格 2026-10-31 §5.4 / §6）：首屏零成本 —— 等 load 之后、浏览器空闲时才动态加载。
// 必须是动态 import：静态 import 会把 three.js（670KB）拖进首屏关键路径。
// 任何失败（vendor 缺失、WebGL 不可用、旧浏览器）都只导致"没有特效"，不影响既有功能。
(function initFx3dLater() {
  const kick = () => {
    import('./bgfx.js')
      .then(m => m.startBgFx())
      .catch(err => console.warn('[main] 3D 背景层加载失败，已跳过：', err));
    // 播放页唱片层只订阅 DOM 信号（#player-bar 的 class / #pb-title / #audio-el 事件），
    // 从不调用 player.js 的接口 —— 所以两者可以并行启动，互不依赖
    import('./discfx.js')
      .then(m => m.startDiscFx())
      .catch(err => console.warn('[main] 播放页唱片层加载失败，已跳过：', err));
  };
  // requestIdleCallback 只在部分浏览器存在；缺失时退化为 800ms 后执行
  const idle = window.requestIdleCallback
    ? window.requestIdleCallback.bind(window)
    : fn => setTimeout(fn, 800);
  if (document.readyState === 'complete') idle(kick);
  else window.addEventListener('load', () => idle(kick), { once: true });
})();
