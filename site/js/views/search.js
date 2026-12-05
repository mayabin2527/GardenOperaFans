import { searchItems } from '../store.js';
import { trackRowHtml, bindTrackList, emptyHtml, esc } from './render.js';

export function renderSearch(app, ctx, query) {
  const hits = searchItems(ctx.items, query);
  app.innerHTML = `
    <div class="list-head">搜索 "${esc(query)}" · 命中 ${hits.length} 条</div>
    ${hits.length ? `<div id="track-list">${hits.map(i => trackRowHtml(i, ctx)).join('')}</div>` : emptyHtml('没有找到匹配的作品')}`;
  const list = app.querySelector('#track-list');
  if (list) bindTrackList(list, { ...ctx, playById: id => ctx.openOrPlay(id, hits) });
}
