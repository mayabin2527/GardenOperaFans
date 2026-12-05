import { recentItems } from '../store.js';
import { esc, typeLabel, thumbHtml } from './render.js';
import { formatRelativeTime } from '../format.js';

function cardHtml(item, ctx) {
  const dur = typeLabel(item);
  const date = formatRelativeTime(item.created ?? item.mtime); // 创建日期，旧索引无 created 时降级为修改时间
  const fav = ctx.localData.isFavorite(item.id) ? '❤️' : '♡';
  const thumb = thumbHtml(item);
  const n = (ctx.counts || {})[item.id];
  const played = (typeof n === 'number' && n > 0) ? ` · 播放 ${n} 次` : ''; // 播放次数：≥1 才显示（0 次/无记录不占位）
  return `<div class="card" data-id="${esc(item.id)}">
    <div class="thumb">${thumb}</div>
    <div class="info">
      <div class="t">${esc(item.title)}</div>
      <div class="m">${esc(item.category)} · ${dur} · ${date}${played}</div>
    </div>
    <span class="fav" data-fav="${esc(item.id)}">${fav}</span>
  </div>`;
}

// 戏曲/媒体相关图标池，每次刷新随机分配（用户指定"随机"美化，不做稳定映射）
const CAT_ICONS = ['🎭', '🎶', '🎤', '🏮', '🥁', '🎻', '🎬', '📀', '🎪', '🎧', '🎷', '🪕'];
function catCardHtml(c) {
  const icon = CAT_ICONS[Math.floor(Math.random() * CAT_ICONS.length)];
  return `<div class="cat-card" data-cat="${esc(c.name)}">
    <div class="icon" aria-hidden="true">${icon}</div>
    <div class="name">${esc(c.name)}</div>
    <div class="count">${esc(c.count)} 条</div>
  </div>`;
}

export function renderHome(app, ctx) {
  const recent = recentItems(ctx.items, 12);
  const cats = ctx.categories.map(catCardHtml).join('');
  app.innerHTML = `
    <div class="section-label">按爱好浏览</div>
    ${cats ? `<div class="cat-grid">${cats}</div>` : '<div class="empty">还没有藏品，投放文件后运行扫描器试试</div>'}
    ${recent.length ? `<div class="section-label">最近添加</div><div class="recent-row">${recent.map(i => cardHtml(i, ctx)).join('')}</div>` : ''}`;
  if (!app.dataset.homeBound) {
    app.dataset.homeBound = '1';
    app.addEventListener('click', e => {
      // 仅处理首页自身区域（recent-row 卡片与 cat-grid 剧种卡）：分类页/收藏页的卡片
      // 事件由各自视图的委托处理，此处若全局拦截会造成收藏双重切换、播放队列被覆盖
      const cat = e.target.closest('.cat-card[data-cat]');
      if (cat) { location.hash = '#/category/' + encodeURIComponent(cat.dataset.cat); return; }
      if (!e.target.closest('.recent-row')) return;
      const favEl = e.target.closest('[data-fav]');
      if (favEl) { // 收藏爱心优先：点击爱心只切收藏，不触发行播放
        const on = ctx.localData.toggleFavorite(favEl.dataset.fav);
        favEl.textContent = on ? '❤️' : '♡';
        return;
      }
      const card = e.target.closest('.card[data-id]');
      if (card) {
        const item = recent.find(i => i.id === card.dataset.id);
        if (!item) return;
        // 图片卡片：统一走 ctx.openOrPlay 开大图灯箱（翻页上下文=最近添加中的图片）并计一次查看；
        // 音频/视频保持 ctx.playById 单条队列（既有行为），计数由 playListAndPlay 内埋点完成
        if (item.type === 'image') { ctx.openOrPlay(item.id, recent); return; }
        ctx.playById(card.dataset.id);
      }
    }, { once: false });
  }
}
