import { formatDuration, formatRelativeTime } from '../format.js';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

/** 卡片元数据类型段：图片→"图片"；音频/视频缺时长（旧索引无 duration）时兜底类型名 */
export function typeLabel(item) {
  if (item.type === 'image') return '图片';
  return formatDuration(item.duration) || (item.type === 'video' ? '视频' : '音频');
}

/** 卡片缩略图区：图片条目直接展示原图（<img> 自动缩放为缩略图）；音频/视频优先封面；无封面时文件名前 6 字大字占位（适老：≥24px） */
export function thumbHtml(item) {
  if (item.type === 'image') return `<img src="${esc(item.url)}" loading="lazy" alt="">`;
  if (item.cover) return `<img src="${esc(item.cover)}" loading="lazy" alt="">`;
  return `<div class="ph">${esc((item.title.trim() || '曲目').slice(0, 6))}</div>`;
}

/** 单条作品卡片（分类页/收藏页通用，展示参考首页"最近添加"卡片）。ctx 需包含 localData */
export function trackRowHtml(item, ctx) {
  const fav = ctx.localData.isFavorite(item.id) ? '❤️' : '♡'; // 适老：爱心（已收藏实心红 / 未收藏空心可着色）
  const progress = ctx.localData.getProgress(item.id);
  const badge = (progress && item.duration)
    ? `<span class="badge">已听 ${Math.min(99, Math.round(progress / item.duration * 100))}%</span>` : '';
  const dur = typeLabel(item);
  const date = formatRelativeTime(item.created ?? item.mtime); // 创建日期，旧索引无 created 时降级为修改时间
  const thumb = thumbHtml(item);
  const n = (ctx.counts || {})[item.id];
  const played = (typeof n === 'number' && n > 0) ? ` · 播放 ${n} 次` : ''; // 播放次数：≥1 才显示（0 次/无记录不占位）
  return `<div class="card" data-id="${esc(item.id)}">
    <div class="thumb">${thumb}</div>
    <div class="info">
      <div class="t">${esc(item.title)}</div>
      <div class="m">${esc(item.category)} · ${dur} · ${date}${played}</div>
      ${badge}
    </div>
    <span class="fav" data-fav="${esc(item.id)}">${fav}</span>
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
      favEl.textContent = on ? '❤️' : '♡';
      ctx.rerender?.();
      return;
    }
    const row = e.target.closest('.card[data-id]');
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
