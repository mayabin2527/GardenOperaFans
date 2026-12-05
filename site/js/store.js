export async function loadIndex(url = 'index.json') {
  const resp = await fetch(url, { cache: 'no-cache' });
  if (!resp.ok) throw new Error(`索引加载失败: HTTP ${resp.status}`);
  return resp.json();
}

export function searchItems(items, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter(it => it.title.toLowerCase().includes(q));
}

export function itemsByCategory(items, category) {
  return items.filter(it => it.category === category);
}

export function sortItems(items, key) {
  const copy = [...items];
  if (key === 'name') return copy.sort((a, b) => a.title.localeCompare(b.title, 'zh'));
  return copy.sort((a, b) => b.mtime - a.mtime); // 默认 newest
}

export function paginate(items, page, pageSize = 50) {
  const p = Math.max(1, page | 0);
  return items.slice((p - 1) * pageSize, p * pageSize);
}

export function recentItems(items, n = 12) {
  return [...items].sort((a, b) => b.mtime - a.mtime).slice(0, n);
}

export function findItem(items, id) {
  return items.find(it => it.id === id) || null;
}
