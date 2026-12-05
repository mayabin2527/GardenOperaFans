'use strict';
const { execFileSync } = require('node:child_process');

/**
 * 用 ffprobe 提取媒体时长（秒，整数）。
 * 任何失败（未安装、超时、非法输出）都返回 null —— 时长是可选增强。
 */
function probeDuration(ffprobePath, filePath) {
  try {
    const out = execFileSync(
      ffprobePath,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
      { encoding: 'utf8', timeout: 30000, windowsHide: true }
    );
    const n = parseFloat(out.trim());
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  } catch {
    return null;
  }
}

module.exports = { probeDuration };
