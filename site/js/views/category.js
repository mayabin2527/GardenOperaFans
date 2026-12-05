import { itemsByCategory, sortItems, paginate } from '../store.js';
import { trackRowHtml, bindTrackList, pagerHtml, bindPager, emptyHtml, esc } from './render.js';

const PAGE_SIZE = 50;
let page = 1;
let lastCat = null;

export function renderCategory(app, ctx, category) {
  if (category !== lastCat) { page = 1; lastCat = category; }
  const sortKey = ctx.sortKey || 'newest';
  const all = sortItems(itemsByCategory(ctx.items, category), sortKey);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  page = Math.min(page, totalPages);
  const rows = paginate(all, page, PAGE_SIZE);

  app.innerHTML = `
    <div class="list-head">
      <strong>${esc(category)}</strong> · 共 ${all.length} 条
      <select id="sort-sel">
        <option value="newest" ${sortKey === 'newest' ? 'selected' : ''}>最新添加</option>
        <option value="name" ${sortKey === 'name' ? 'selected' : ''}>名称</option>
      </select>
    </div>
    ${rows.length ? `<div id="track-list">${rows.map(i => trackRowHtml(i, ctx)).join('')}</div>` : emptyHtml('该剧种暂无作品')}
    ${pagerHtml(page, totalPages)}`;

  const list = app.querySelector('#track-list');
  if (list) bindTrackList(list, { ...ctx, playById: id => ctx.openOrPlay(id, all) });
  // 分页器每次渲染都是新元素，绑定在其自身上，避免长寿命容器上的闭包捕获旧剧种名（幂等守卫在 app 上会锁死首次的 category）
  const pager = app.querySelector('.pager');
  if (pager) bindPager(pager, p => { page = p; renderCategory(app, ctx, category); });
  app.querySelector('#sort-sel').addEventListener('change', e => {
    ctx.sortKey = e.target.value; page = 1; renderCategory(app, ctx, category);
  });
}
