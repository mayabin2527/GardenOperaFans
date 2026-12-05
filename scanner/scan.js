'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { walkMediaRoot } = require('./lib/walk.js');
const { buildItem } = require('./lib/item.js');
const { probeDuration } = require('./lib/duration.js');

// 锁文件超过该时长视为陈旧（进程被硬杀后残留），自动删除重试；正常扫描远小于此
const STALE_LOCK_MS = 10 * 60 * 1000;

/** 归一化 URL 末尾扩展名到小写（路径其余部分保留原始大小写），
 *  用于封面图过滤的扩展名大小写无关比对：findCover 归一小写输出封面，而图片条目 url 保留原扩展名大小写（如 .JPG） */
function normExtKey(u) {
  const i = u.lastIndexOf('.');
  return i >= 0 ? u.slice(0, i) + u.slice(i).toLowerCase() : u;
}

function loadPreviousIndex(outputPath) {
  try {
    const data = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    const map = new Map();
    for (const item of data.items || []) map.set(item.url, item);
    return map;
  } catch {
    return new Map();
  }
}

function atomicWriteJson(outputPath, obj) {
  // tmp 文件名加 pid 后缀，避免两个进程交叉发布窗口
  const tmp = outputPath + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  try {
    fs.renameSync(tmp, outputPath);
  } catch (err) {
    // 重命名失败时清理临时文件，不留下残留
    try { fs.unlinkSync(tmp); } catch { /* 忽略清理失败 */ }
    throw err;
  }
}

/**
 * 执行一次完整扫描。
 * 正常返回报告 { added, kept, removed, total }；
 * 锁文件已存在（上次扫描仍在进行，EEXIST）时返回 { skipped: true }，不影响旧索引。
 * 输出目录不存在时自动创建。
 * mediaRoot 不存在时直接抛错（调用方保证旧索引不受影响）。
 * configDir 是配置文件所在目录，用于解析 output 相对路径。
 */
function runScan(config, configDir = __dirname) {
  const mediaRoot = path.resolve(configDir, config.mediaRoot);
  const output = path.resolve(configDir, config.output);

  // 先确保输出目录存在（全新部署时 site/ 可能尚未创建），
  // 否则下方 openSync 会因父目录缺失抛 ENOENT，被误判为锁冲突而跳过；
  // 锁文件与输出同目录，此处一并覆盖
  fs.mkdirSync(path.dirname(output), { recursive: true });

  // 并发重叠保护：独占创建锁文件；仅当 EEXIST（锁文件已存在）时视为上次扫描未结束；
  // 锁文件同时写入 { pid, ts } 用于陈旧判定——进程被硬杀（计划任务重启/崩溃）残留的锁
  // 若无过期机制会导致此后每次扫描都永久 skipped（媒体变更永远不生效且无告警）；
  // 其他错误（如权限问题）向上抛出，由 CLI 的既有错误处理兜底
  const lockPath = output + '.lock';
  let lockFd;
  try {
    lockFd = fs.openSync(lockPath, 'wx');
  } catch (err) {
    if (err.code === 'EEXIST') {
      // 锁已存在：读取其时间戳，超过 10 分钟（正常扫描远小于此）或内容不可解析/缺 ts
      // （残留/被截断）视为陈旧锁，删除后重试一次；否则判定为真正并发，跳过本次
      let stale = false;
      try {
        const ts = JSON.parse(fs.readFileSync(lockPath, 'utf8')).ts;
        stale = !Number.isFinite(ts) || Date.now() - ts > STALE_LOCK_MS;
      } catch {
        stale = true;
      }
      if (stale) {
        try { fs.unlinkSync(lockPath); } catch { /* 删除失败则按并发跳过 */ return { skipped: true }; }
        return runScan(config, configDir);
      }
      return { skipped: true };
    }
    throw err;
  }
  // 锁内容写入失败（如磁盘满）时主动清理锁与 fd，避免残留导致下次被误判
  try {
    fs.writeSync(lockFd, JSON.stringify({ pid: process.pid, ts: Date.now() }));
  } catch (err) {
    try { fs.closeSync(lockFd); } catch { /* 忽略 */ }
    try { fs.unlinkSync(lockPath); } catch { /* 忽略 */ }
    throw err;
  }

  try {
    const entries = walkMediaRoot(mediaRoot, config.skipPrefix);
    const previous = loadPreviousIndex(output);

    const items = [];
    const raw = []; // 附带 unchanged 标记，供封面图过滤后修正 added/kept 统计
    let added = 0, kept = 0;
    for (const entry of entries) {
      const item = buildItem(entry, mediaRoot, config.baseUrl);
      const old = previous.get(item.url);
      const unchanged = old && old.size === item.size && old.mtime === item.mtime;
      if (unchanged) {
        item.duration = old.duration ?? null;
        kept += 1;
      } else {
        // 图片无时长概念，跳过 ffprobe（仅音频/视频提取时长）
        item.duration = item.type === 'image' ? null : probeDuration(config.ffprobe, entry.file);
        added += 1;
      }
      raw.push({ item, unchanged });
    }

    // 封面图过滤：被音频/视频作为同名封面引用的图片不单独入库（避免列表出现"音频+封面"双卡）；
    // 未被引用的图片（剧照/照片）正常入库展示。图片条目本身 cover 恒为 null（buildItem 保证），
    // 故 cover 非空者必属音频/视频，其引用即需排除的目标；被排除条目的 added/kept 同步扣减
    const coverUrls = new Set();
    for (const { item } of raw) if (item.cover) coverUrls.add(normExtKey(item.cover));
    for (const { item, unchanged } of raw) {
      // 扩展名大小写无关比对：被识别为封面的图（含 .JPG 等大写变体）不作为独立图片入库
      if (item.type === 'image' && coverUrls.has(normExtKey(item.url))) {
        if (unchanged) kept -= 1; else added -= 1;
        continue;
      }
      items.push(item);
    }

    // removed 按 url 集合差计算：旧索引中存在、本次扫描不再出现的条目数，
    // 避免被修改的文件（计入 added）同时被重复计入 removed；基于过滤后的 items
    const currentUrls = new Set(items.map(i => i.url));
    let removed = 0;
    for (const url of previous.keys()) if (!currentUrls.has(url)) removed += 1;

    items.sort((a, b) => b.mtime - a.mtime);
    const catMap = new Map();
    for (const it of items) catMap.set(it.category, (catMap.get(it.category) || 0) + 1);
    const categories = [...catMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const index = {
      generatedAt: new Date().toISOString(),
      stats: {
        total: items.length,
        audio: items.filter(i => i.type === 'audio').length,
        video: items.filter(i => i.type === 'video').length,
        image: items.filter(i => i.type === 'image').length
      },
      categories,
      items
    };
    atomicWriteJson(output, index);
    return { added, kept, removed, total: items.length };
  } finally {
    // 无论成功或失败都释放锁；skipped 提前返回路径不进入此处
    fs.closeSync(lockFd);
    fs.unlinkSync(lockPath);
  }
}

/* 直接执行入口：node scan.js [config路径] */
if (require.main === module) {
  const configPath = process.argv[2] || path.join(__dirname, 'config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  // ffprobe 可用性提示（可选依赖，不可用只影响时长字段）
  try {
    execFileSync(config.ffprobe, ['-version'], { stdio: 'ignore', windowsHide: true });
  } catch {
    console.log('提示：ffprobe 不可用，本次扫描不提取时长（duration 字段为空）');
  }
  try {
    const r = runScan(config, path.dirname(path.resolve(configPath)));
    if (r.skipped) {
      console.log('上次扫描仍在进行，跳过本次');
    } else {
      console.log(`扫描完成：共 ${r.total} 条（新增/更新 ${r.added}，保留 ${r.kept}，移除 ${r.removed}）`);
    }
  } catch (err) {
    console.error(`扫描失败，旧索引保持不变：${err.message}`);
    process.exit(1);
  }
}

module.exports = { runScan };
