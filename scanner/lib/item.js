'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { mediaType } = require('./walk.js');

const COVER_EXT = ['.jpg', '.jpeg', '.png'];

function makeId(relPath) {
  return crypto.createHash('md5').update(relPath).digest('hex').slice(0, 8);
}

function titleFromFile(fileName) {
  return path.basename(fileName, path.extname(fileName));
}

/** 逐段 encodeURIComponent，保留分隔符，保证浏览器可请求中文路径 */
function encodeRel(rel) {
  return rel.split('/').map(encodeURIComponent).join('/');
}

/** 在同目录找同名封面，返回 url 或 null；忽略扩展名大小写（如 .JPG），输出统一小写扩展名 */
function findCover(entry, mediaRoot, baseUrl) {
  const dir = path.dirname(entry.file);
  const base = path.basename(entry.file, path.extname(entry.file));
  const relDir = entry.rel.slice(0, entry.rel.lastIndexOf('/') >= 0 ? entry.rel.lastIndexOf('/') + 1 : 0);
  // 1) 精确小写扩展名优先（最常见的 foo.jpg），依托平台文件系统直接探测
  for (const ext of COVER_EXT) {
    if (fs.existsSync(path.join(dir, base + ext))) return baseUrl + '/' + encodeRel(relDir + base + ext);
  }
  // 2) 忽略扩展名大小写匹配（如 foo.JPG / foo.JPEG）：找到真实文件后归一为小写扩展名输出，
  //    避免大小写敏感文件系统（Linux 扫描机）上漏识别，导致该图被当作独立图片入库（出现“音频+封面”双卡）
  try {
    const lower = base.toLowerCase();
    for (const f of fs.readdirSync(dir)) {
      const dot = f.lastIndexOf('.');
      if (dot <= 0) continue;
      if (f.slice(0, dot).toLowerCase() !== lower) continue;
      const ext = '.' + f.slice(dot + 1).toLowerCase();
      if (COVER_EXT.includes(ext)) return baseUrl + '/' + encodeRel(relDir + base + ext);
    }
  } catch { /* 目录不可读（权限等）：仅依赖上面的精确小写匹配 */ }
  return null;
}

/**
 * 构建一条索引记录。duration 由调用方后续填充（默认 null）。
 */
function buildItem(entry, mediaRoot, baseUrl) {
  const stat = fs.statSync(entry.file);
  const type = mediaType(path.basename(entry.file));
  return {
    id: makeId(entry.rel),
    title: titleFromFile(entry.file),
    category: entry.category,
    type,
    url: baseUrl + '/' + encodeRel(entry.rel),
    // 图片条目本身即内容，不做同名封面查找（否则会自引用自身），封面语义仅属音频/视频
    cover: type === 'image' ? null : findCover(entry, mediaRoot, baseUrl),
    size: stat.size,
    mtime: Math.floor(stat.mtimeMs / 1000),
    created: Math.floor(stat.birthtimeMs / 1000), // 文件创建时间（Windows NTFS 可靠），前端"创建日期"展示用
    duration: null
  };
}

module.exports = { buildItem, makeId, titleFromFile };
