import { findItem } from '../store.js';
import { trackRowHtml, bindTrackList, emptyHtml } from './render.js';

export function renderFavorites(app, ctx) {
  const favs = ctx.localData.getFavorites()
    .map(id => findItem(ctx.items, id))
    .filter(Boolean); // 索引中已不存在的收藏静默跳过
  const hasPlayable = favs.some(i => i.type !== 'image'); // 纯图片收藏无需"播放全部"
  app.innerHTML = `
    <div class="list-head">我的收藏 · 共 ${favs.length} 条 ${hasPlayable ? '<button id="play-all">▶ 播放全部</button>' : ''}</div>
    ${favs.length ? `<div id="track-list">${favs.map(i => trackRowHtml(i, ctx)).join('')}</div>` : emptyHtml('还没有收藏，点列表里的 ♡ 试试')}`;
  const list = app.querySelector('#track-list');
  if (list) bindTrackList(list, { ...ctx, playById: id => ctx.openOrPlay(id, favs) });
  const playAll = app.querySelector('#play-all');
  if (playAll) playAll.addEventListener('click', () => ctx.playListAndPlay(favs, favs[0].id));
}
