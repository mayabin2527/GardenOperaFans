'use strict';
const fs = require('node:fs');
const path = require('node:path');

const AUDIO_EXT = new Set(['.mp3', '.m4a', '.flac', '.wav', '.aac']);
const VIDEO_EXT = new Set(['.mp4', '.webm']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp']); // 浏览器 <img> 原生支持，可入库展示

/** 返回 'audio' | 'video' | 'image' | null */
function mediaType(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  if (IMAGE_EXT.has(ext)) return 'image';
  return null;
}

/**
 * 遍历媒体根目录，返回条目数组：
 * { file: 绝对路径, category: 剧种, rel: 相对路径(正斜杠) }
 * 约定：第一层文件夹名 = 剧种；下划线开头目录跳过；根目录文件归"未分类"。
 */
function walkMediaRoot(mediaRoot, skipPrefix = '_') {
  if (!skipPrefix) skipPrefix = null; // 空字符串视为"不跳过"
  if (!fs.existsSync(mediaRoot) || !fs.statSync(mediaRoot).isDirectory()) {
    throw new Error(`媒体根目录不存在: ${mediaRoot}`);
  }
  const results = [];

  function walkDir(dir, category) {
    const names = fs.readdirSync(dir).sort();
    for (const name of names) {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        if (skipPrefix && name.startsWith(skipPrefix)) continue;
        walkDir(full, category);
      } else if (mediaType(name)) {
        const rel = path.relative(mediaRoot, full).split(path.sep).join('/');
        results.push({ file: full, category, rel });
      } else {
        // 浏览器无法播放/展示的格式：跳过并记录警告（目录本身不提示）
        console.warn(`跳过不支持的文件（浏览器无法播放）：${name}`);
      }
    }
  }

  // 根目录直属文件 → 未分类；第一层子目录 → 剧种
  for (const name of fs.readdirSync(mediaRoot).sort()) {
    const full = path.join(mediaRoot, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (!(skipPrefix && name.startsWith(skipPrefix))) walkDir(full, name);
    } else if (mediaType(name)) {
      results.push({ file: full, category: '未分类', rel: name });
    } else {
      console.warn(`跳过不支持的文件（浏览器无法播放）：${name}`);
    }
  }
  return results;
}

module.exports = { walkMediaRoot, mediaType };
