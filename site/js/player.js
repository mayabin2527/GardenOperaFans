import { formatDuration } from './format.js';

const SAVE_INTERVAL_MS = 5000;

export function createPlayer(ctx) {
  const audioEl = document.getElementById('audio-el');
  const videoEl = document.getElementById('video-el');
  const bar = document.getElementById('player-bar');
  const stage = document.getElementById('video-stage');
  const ui = {
    cover: document.getElementById('pb-cover'),
    title: document.getElementById('pb-title'),
    meta: document.getElementById('pb-meta'),
    play: document.getElementById('pb-play'),
    prev: document.getElementById('pb-prev'),
    next: document.getElementById('pb-next'),
    cur: document.getElementById('pb-cur'),
    dur: document.getElementById('pb-dur'),
    seek: document.getElementById('pb-seek'),
    volume: document.getElementById('pb-volume'),
    resume: document.getElementById('pb-resume'),
    fav: document.getElementById('pb-fav'),
    miniPlay: document.getElementById('pb-mini-play'),
    miniTitle: document.getElementById('pb-mini-title'),
    miniNext: document.getElementById('pb-mini-next'),
    miniFav: document.getElementById('pb-mini-fav'),
    expand: document.getElementById('pb-expand'),
    collapse: document.getElementById('pb-collapse'),
    miniLine: document.getElementById('pb-mini-line'),
    loop: document.getElementById('pb-loop'),
    mute: document.getElementById('pb-mute'),
    lyrics: document.getElementById('pf-lyrics'),
    mode: document.getElementById('pb-mode'),
    coverPlay: document.getElementById('pf-cover-play'),
    coverWrap: document.getElementById('pf-cover-wrap')
  };

  let queue = [];
  let qIndex = -1;
  let lastSave = 0;
  let seeking = false; // 拖动进度条期间不让 timeupdate 覆写滑块位置
  let loopMode = 'none'; // 播放循环：none 顺序 / all 列表循环 / one 单曲循环（点 🔁 三态切换）

  const current = () => (qIndex >= 0 && qIndex < queue.length) ? queue[qIndex] : null;
  const mediaEl = item => (item && item.type === 'video') ? videoEl : audioEl;

  function stopOthers(keepEl) {
    for (const el of [audioEl, videoEl]) {
      if (el !== keepEl) { el.pause(); el.removeAttribute('src'); el.load(); }
    }
    if (keepEl !== videoEl) stage.classList.add('hidden');
  }

  // 播放/暂停图标双同步：完整面板 #pb-play 与迷你条 #pb-mini-play 同一状态源
  function syncPlayIcons(playing) {
    const mark = playing ? '⏸' : '▶';
    ui.play.textContent = mark;
    ui.miniPlay.textContent = mark;
    if (ui.coverPlay) ui.coverPlay.textContent = mark; // 全屏页封面播放态遮罩同步
  }

  function updateBar(item) {
    bar.classList.remove('hidden');
    ui.cover.src = item.cover || 'assets/placeholder.svg';
    ui.title.textContent = item.title;
    ui.meta.textContent = item.category;
    ui.miniTitle.textContent = item.title; // 迷你条标题与完整面板同步
    // 歌词/台本区：自动摘要占位（分类 · 时长），当前无真实唱词数据源
    if (ui.lyrics) {
      const dur = formatDuration(item.duration || null);
      ui.lyrics.textContent = dur ? `${item.category} · ${dur}` : item.category;
    }
    syncFavButton(item);
  }

  function syncFavButton(item) {
    const on = ctx.localData.isFavorite(item.id);
    ui.fav.textContent = on ? '❤️' : '♡'; // 适老：收藏状态爱心（实心红已藏 / 空心未藏）
    ui.fav.classList.toggle('on', on);
    ui.miniFav.textContent = ui.fav.textContent;
    ui.miniFav.classList.toggle('on', on); // 迷你条 ♡ 与面板同步
  }

  function syncResumeButton() {
    const on = ctx.localData.getResumeEnabled();
    ui.resume.classList.toggle('on', on);
    ui.resume.title = `断点续播：${on ? '开' : '关'}`;
  }

  function setLoop(mode) {
    loopMode = mode;
    const label = mode === 'one' ? '单曲循环' : mode === 'all' ? '列表循环' : '关';
    if (ui.loop) {
      ui.loop.classList.toggle('on', mode !== 'none');
      ui.loop.textContent = mode === 'one' ? '🔂' : '🔁';
      ui.loop.title = `循环：${label}`;
    }
    if (ui.mode) ui.mode.textContent = mode === 'none' ? '' : label; // 全屏页顶部循环状态指示
  }

  function updateMuteIcon() {
    if (!ui.mute) return;
    const muted = audioEl.muted;
    ui.mute.textContent = muted ? '🔇' : '🔊';
    ui.mute.classList.toggle('on', muted);
    ui.mute.title = muted ? '取消静音' : '静音';
  }

  function playAt(index) {
    if (index < 0 || index >= queue.length) return;
    qIndex = index;
    lastSave = 0; // 新曲目立即重新计时续播存档，避免跨曲延迟丢进度（切歌时窗口期关页丢进度）
    const item = queue[qIndex];
    const el = mediaEl(item);
    stopOthers(el);
    updateBar(item);
    el.dataset.itemId = item.id; // 供异步媒体事件校验来源，防止旧事件作用于新条目
    el.src = item.url;
    const resumeOn = ctx.localData.getResumeEnabled();
    const saved = resumeOn ? ctx.localData.getProgress(item.id) : null;
    if (!resumeOn) ctx.localData.removeProgress(item.id); // 开关关闭：旧进度作废
    const applyResume = () => {
      // 先注销再校验：陈旧监听器（快速切歌残留）也要移除自身，避免僵尸监听器累积；
      // 校验防止旧续播位置作用到新曲目（与三个媒体事件处理器的 dataset.itemId 防护一致）
      el.removeEventListener('loadedmetadata', applyResume);
      if (el.dataset.itemId !== String(item.id)) return;
      if (!ctx.localData.getResumeEnabled()) return; // 加载期间开关被关闭：不再续播
      if (saved && saved > 1 && saved < (el.duration || Infinity) - 5) el.currentTime = saved;
    };
    el.addEventListener('loadedmetadata', applyResume);
    el.play().catch(() => { /* 浏览器拦截自动播放等，用户可手动点播放 */ });
    if (item.type === 'video') { stage.classList.remove('hidden'); setExpanded(false); } // 看视频自动收起全屏页，交给视频浮层展示（避免被全屏层覆盖）
    ctx.onTrackChange?.(item.id); // 通知列表同步当前播放条目高亮（列表点击/⏮⏭/连播/失败续播均经此）
  }

  function playList(items, startId) {
    if (!items.length) {
      // 空列表：停止播放并隐藏播放条，避免旧条目信息残留且按钮全部失效的矛盾状态（收藏页清空等场景）
      queue = [];
      qIndex = -1;
      bar.classList.add('hidden');
      stopOthers(null);
      setExpanded(false); // 收起展开面板，避免隐藏后 body.pb-expanded 残留影响置顶按钮定位
      ui.miniLine.style.width = '0%';
      ctx.onTrackChange?.(null); // 播放条隐藏：清除列表选中高亮
      return;
    }
    queue = [...items];
    const i = queue.findIndex(it => it.id === startId);
    playAt(i >= 0 ? i : 0);
  }

  // ---- 时间更新与续播保存 ----
  function onTimeUpdate(e) {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (e.target !== el || el.dataset.itemId !== String(item.id)) return; // 竞态防护：旧条目的事件不作用于新条目（同类型条目共用元素，需逐条目校验）
    ui.cur.textContent = formatDuration(el.currentTime);
    ui.dur.textContent = formatDuration(el.duration || item.duration);
    if (el.duration && !seeking) ui.seek.value = Math.round(el.currentTime / el.duration * 1000);
    if (el.duration) ui.miniLine.style.width = (el.currentTime / el.duration * 100) + '%'; // 迷你条顶部只读细进度线
    const now = Date.now();
    if (ctx.localData.getResumeEnabled() && now - lastSave >= SAVE_INTERVAL_MS && el.currentTime > 1) {
      lastSave = now;
      ctx.localData.setProgress(item.id, el.currentTime);
    }
  }

  function onEnded(e) {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (e.target !== el || el.dataset.itemId !== String(item.id)) return; // 同上：只处理当前条目的 ended（同类型条目共用元素，需逐条目校验）
    ctx.localData.removeProgress(item.id); // 听完清续播记录
    if (loopMode === 'one') { playAt(qIndex); return; } // 单曲循环：重播当前
    if (loopMode === 'all' && qIndex + 1 >= queue.length) { playAt(0); return; } // 列表循环：到尾回到首
    if (qIndex + 1 < queue.length) playAt(qIndex + 1);
    else syncPlayIcons(false);
  }

  function onError(e) {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (e.target !== el || el.dataset.itemId !== String(item.id)) return; // 旧条目的 error 不能误伤新条目（同类型条目共用元素，需逐条目校验）
    alert(`《${item.title}》播放失败，文件可能已被移除，请重新运行扫描器更新索引`);
    queue = queue.filter(i => i.id !== item.id);
    // filter 移除的正是 queue[qIndex]，剔除后 qIndex 天然指向下一条：继续连播而不是终止整个队列；
    // 续播分支的舞台状态由 playAt 负责（视频会自动显示），这里不能无条件隐藏，否则续播的视频有声无画；
    // 仅队列为空时才一并隐藏播放条与舞台（playAt 自身对越界静默返回）
    if (queue.length) playAt(Math.min(qIndex, queue.length - 1));
    else {
      qIndex = -1;
      bar.classList.add('hidden');
      stage.classList.add('hidden');
      setExpanded(false);
      ui.miniLine.style.width = '0%';
      ctx.onTrackChange?.(null); // 队列清空隐藏播放条：清除列表选中高亮
    }
    ctx.onMissing?.(item);
  }

  for (const el of [audioEl, videoEl]) {
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);
    el.addEventListener('play', () => syncPlayIcons(true));
    el.addEventListener('pause', () => syncPlayIcons(false));
  }

  // ---- 播放条交互（完整面板与迷你条双入口，同一状态源） ----
  function togglePlay() {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (el.paused) {
      // 视频被收起后再点播放：恢复声音的同时重新显示舞台，避免“有声无画”的隐藏播放
      if (item.type === 'video') stage.classList.remove('hidden');
      el.play();
    } else el.pause();
  }
  ui.play.addEventListener('click', togglePlay);
  ui.miniPlay.addEventListener('click', togglePlay);
  ui.miniTitle.addEventListener('click', togglePlay); // 迷你条标题区也可播放/暂停（适老：扩大点击区）
  ui.next.addEventListener('click', () => playAt(qIndex + 1));
  ui.miniNext.addEventListener('click', () => playAt(qIndex + 1));
  ui.prev.addEventListener('click', () => playAt(qIndex - 1));
  ui.seek.addEventListener('pointerdown', () => { seeking = true; });
  // pointercancel/lostpointercapture 兜底：触屏被系统打断时 pointerup 不触发，避免 seeking 永久卡住
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    ui.seek.addEventListener(ev, () => { seeking = false; });
  }
  ui.seek.addEventListener('input', () => {
    const item = current();
    if (!item) return;
    const el = mediaEl(item);
    if (el.duration) el.currentTime = el.duration * ui.seek.value / 1000;
  });
  ui.volume.addEventListener('input', () => {
    const v = ui.volume.value / 100;
    audioEl.volume = v; videoEl.volume = v;
    if (audioEl.muted) { audioEl.muted = videoEl.muted = false; updateMuteIcon(); } // 拖动音量视为取消静音
  });
  if (ui.mute) {
    ui.mute.addEventListener('click', () => {
      const muted = !audioEl.muted;
      audioEl.muted = videoEl.muted = muted;
      updateMuteIcon();
    });
  }
  updateMuteIcon();
  ui.resume.addEventListener('click', () => {
    ctx.localData.setResumeEnabled(!ctx.localData.getResumeEnabled());
    syncResumeButton(); // 仅影响后续播放行为，不打断当前播放
  });
  syncResumeButton();

  function toggleFav() {
    const item = current();
    if (!item) return;
    ctx.localData.toggleFavorite(item.id);
    syncFavButton(item);
  }
  ui.fav.addEventListener('click', toggleFav);
  ui.miniFav.addEventListener('click', toggleFav);
  if (ui.loop) ui.loop.addEventListener('click', () => setLoop({ none: 'all', all: 'one', one: 'none' }[loopMode]));
  if (ui.coverWrap) ui.coverWrap.addEventListener('click', togglePlay); // 全屏页点封面播放/暂停（扩大点击区）
  setLoop(loopMode); // 初始化循环按钮与顶部状态指示

  // 手机端迷你条 ↔ 完整面板切换（bar.expanded + body.pb-expanded，联动置顶按钮/视频浮层让位）
  function setExpanded(on) {
    bar.classList.toggle('expanded', on);
    document.body.classList.toggle('pb-expanded', on);
    ui.expand.setAttribute('aria-expanded', String(on));
  }
  ui.expand.addEventListener('click', () => setExpanded(true));
  ui.collapse.addEventListener('click', () => setExpanded(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && bar.classList.contains('expanded')) setExpanded(false); }); // Esc 收起全屏页
  document.getElementById('video-close').addEventListener('click', () => {
    videoEl.pause();
    stage.classList.add('hidden');
  });

  return { playList };
}
