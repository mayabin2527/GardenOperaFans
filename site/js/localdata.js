const PROGRESS_KEY = 'xmyd.progress';
const FAVORITES_KEY = 'xmyd.favorites';
const RESUME_KEY = 'xmyd.resume';
const COUNTS_KEY = 'xmyd.counts';

function read(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch { /* 存储不可用/写满：静默降级 */ }
}

export function createLocalData(storage = localStorage) {
  return {
    getProgress(id) {
      const map = read(storage, PROGRESS_KEY, {});
      return typeof map[id] === 'number' ? map[id] : null;
    },
    setProgress(id, seconds) {
      const map = read(storage, PROGRESS_KEY, {});
      map[id] = seconds;
      write(storage, PROGRESS_KEY, map);
    },
    removeProgress(id) {
      const map = read(storage, PROGRESS_KEY, {});
      if (map[id] !== undefined) {
        delete map[id];
        write(storage, PROGRESS_KEY, map);
      }
    },
    getFavorites() {
      const arr = read(storage, FAVORITES_KEY, []);
      return Array.isArray(arr) ? arr : [];
    },
    getResumeEnabled() {
      // 存储缺失/损坏时默认关闭（严格 true 才视为开启，其他值一律关闭）
      return read(storage, RESUME_KEY, false) === true;
    },
    setResumeEnabled(on) {
      write(storage, RESUME_KEY, !!on);
    },
    isFavorite(id) {
      // 不依赖 this，避免解构/回调用法丢失上下文（页面代码常见）
      const arr = read(storage, FAVORITES_KEY, []);
      return (Array.isArray(arr) ? arr : []).includes(id);
    },
    toggleFavorite(id) {
      const raw = read(storage, FAVORITES_KEY, []);
      const arr = Array.isArray(raw) ? raw : [];
      const i = arr.indexOf(id);
      if (i >= 0) arr.splice(i, 1); else arr.push(id);
      write(storage, FAVORITES_KEY, arr);
      return i < 0; // 返回当前是否为收藏状态（切换后）
    },
    bumpCount(id) {
      // 播放/查看次数 +1（单条点播口径：连播切歌/播放全部不经此调用）；返回最新次数便于调用方即时刷新界面
      const map = read(storage, COUNTS_KEY, {});
      map[id] = (typeof map[id] === 'number' ? map[id] : 0) + 1;
      write(storage, COUNTS_KEY, map);
      return map[id];
    },
    getCounts() {
      // 返回 {id: 次数} 全量映射；损坏/非对象存储时降级为空对象
      const map = read(storage, COUNTS_KEY, {});
      return (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
    }
  };
}
