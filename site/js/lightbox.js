// 图片大图查看器（灯箱）：适老设计——深色遮罩、48px 大按钮、←/→ 在当前列表的图片间翻页、
// ↺/↻ 左右旋转 90°（只作用于当前图片，换图/重开归零）、Esc / ✕ / 点遮罩关闭；
// 打开时不打断播放器（浏览图片时背景音频可继续播放）
let box = null;
let imgs = [];
let idx = 0;
let angle = 0; // 当前图片的旋转角度（0/90/180/270），随图片生命周期重置

/** 旋转步进：角度按 90° 递增/递减并规范到 [0,360)；导出供单测 */
export function stepAngle(deg, delta) {
  return ((deg + delta) % 360 + 360) % 360;
}

function applyAngle() {
  const img = box.querySelector('.lb-stage');
  img.classList.toggle('rot-q', angle % 180 === 90); // 90°/270° 时视觉宽高互换，切到 rot-q 交换可用空间限制
  img.style.transform = angle ? `rotate(${angle}deg)` : '';
}

function close() {
  if (!box) return;
  box.classList.add('hidden');
  document.body.classList.remove('lb-open'); // 解锁背景滚动
  box.querySelector('.lb-stage').removeAttribute('src'); // 释放大图内存
  imgs = [];
}

function show(i) {
  if (!imgs.length) return;
  idx = Math.min(Math.max(0, i), imgs.length - 1);
  const it = imgs[idx];
  const img = box.querySelector('.lb-stage');
  img.classList.add('hidden'); // 换图间隙先隐藏旧图，避免加载完成前闪现
  box.querySelector('.lb-msg').classList.add('hidden');
  angle = 0; // 旋转跟随图片生命周期：换图即回正（上一张的角度不带过来）
  applyAngle();
  img.src = it.url;
  img.alt = it.title;
  box.querySelector('.lb-title').textContent = `${it.category} · ${it.title}`;
  box.querySelector('.lb-count').textContent = `${idx + 1} / ${imgs.length}`;
  box.querySelector('.lb-prev').disabled = idx <= 0;
  box.querySelector('.lb-next').disabled = idx >= imgs.length - 1;
}

function build() {
  box = document.createElement('div');
  box.className = 'lightbox hidden';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', '图片查看');
  box.innerHTML = `
    <img class="lb-stage" alt="">
    <div class="lb-msg hidden">图片加载失败或已被移除</div>
    <div class="lb-bar">
      <span class="lb-title"></span>
      <span class="lb-count"></span>
    </div>
    <button type="button" class="lb-btn lb-prev" aria-label="上一张">←</button>
    <button type="button" class="lb-btn lb-next" aria-label="下一张">→</button>
    <button type="button" class="lb-btn lb-rot-l" aria-label="向左旋转 90 度">↺</button>
    <button type="button" class="lb-btn lb-rot-r" aria-label="向右旋转 90 度">↻</button>
    <button type="button" class="lb-btn lb-close" aria-label="关闭">✕</button>`;
  document.body.appendChild(box);
  const img = box.querySelector('.lb-stage');
  img.addEventListener('load', () => {
    box.querySelector('.lb-msg').classList.add('hidden');
    img.classList.remove('hidden');
  });
  img.addEventListener('error', () => {
    img.classList.add('hidden');
    box.querySelector('.lb-msg').classList.remove('hidden'); // 文件缺失/类型损坏：明确提示而非空白
  });
  // 点遮罩（图片/按钮以外区域）关闭
  box.addEventListener('click', e => { if (e.target === box) close(); });
  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
  box.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
  box.querySelector('.lb-rot-l').addEventListener('click', () => { angle = stepAngle(angle, -90); applyAngle(); });
  box.querySelector('.lb-rot-r').addEventListener('click', () => { angle = stepAngle(angle, 90); applyAngle(); });
  document.addEventListener('keydown', e => {
    if (!box || box.classList.contains('hidden')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
}

/** 打开灯箱：list 为当前页面上下文（卡片所属列表），startId 为点开的图片条目 id */
export function openLightbox(list, startId) {
  imgs = (list || []).filter(i => i.type === 'image');
  const start = imgs.findIndex(i => i.id === startId);
  if (!imgs.length || start < 0) return;
  if (!box) build();
  box.classList.remove('hidden');
  document.body.classList.add('lb-open'); // 锁定背景滚动（灯箱全屏查看）
  show(start);
  box.querySelector('.lb-close').focus();
}
