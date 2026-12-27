#!/usr/bin/env node
/**
 * 把 themes/ 下的自定义主题追加安装到 AIGO 的 store.json 中。
 * 不修改、不删除原有主题；只追加/更新本仓库自带的主题（按 id 匹配）。
 *
 * 用法：
 *   1. 先完全退出 AIGO（托盘图标右键退出）
 *   2. node tools/install_themes.mjs --aigo "D:\sotfware\AIGO"
 *   3. 重新打开 AIGO，在“我的主题”里选择并应用
 *
 * 可选：
 *   --apply "赛博霓虹"   安装后把当前主题切换为指定主题
 *   --dry-run            只检查不写入
 *   --store <路径>       指定 store.json（默认 %APPDATA%\aigo\store.json）
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const THEMES_DIR = path.join(REPO_ROOT, 'themes');

function usage(code = 0) {
  console.log('用法: node tools/install_themes.mjs [--aigo <AIGO安装目录>] [--store <store.json>] [--apply <主题名>] [--dry-run]');
  process.exit(code);
}

const args = process.argv.slice(2);
let aigoDir = process.env.AIGO_DIR || '';
let storePath = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'aigo', 'store.json');
let applyName = '';
let dryRun = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--aigo' && args[i + 1]) aigoDir = args[++i];
  else if (a === '--store' && args[i + 1]) storePath = path.resolve(args[++i]);
  else if (a === '--apply' && args[i + 1]) applyName = args[++i];
  else if (a === '--dry-run') dryRun = true;
  else if (a === '-h' || a === '--help') usage(0);
  else { console.error('未知参数:', a); usage(1); }
}

if (!aigoDir) {
  for (const c of ['D:\\sotfware\\AIGO', 'C:\\Program Files\\AIGO', 'C:\\Program Files (x86)\\AIGO']) {
    if (fs.existsSync(path.join(c, 'resources', 'app.asar'))) { aigoDir = c; break; }
  }
}
if (!aigoDir) {
  console.error('未找到 AIGO 安装目录，请使用 --aigo "你的 AIGO 安装目录" 指定');
  process.exit(1);
}
aigoDir = path.resolve(aigoDir);
if (!fs.existsSync(path.join(aigoDir, 'resources', 'app.asar'))) {
  console.error('目录不像 AIGO 安装目录（找不到 resources/app.asar）:', aigoDir);
  process.exit(1);
}
if (!fs.existsSync(storePath)) {
  console.error('找不到 store.json:', storePath, '（请先运行一次 AIGO）');
  process.exit(1);
}

if (!dryRun) {
  const tl = spawnSync('tasklist', ['/FI', 'IMAGENAME eq AIGO.exe', '/NH'], { encoding: 'utf8' });
  const out = (tl.stdout || '') + (tl.stderr || '');
  if (/AIGO\.exe/i.test(out)) {
    console.error('检测到 AIGO 正在运行。请先在托盘图标右键退出 AIGO，再运行本脚本（运行中的 AIGO 会覆盖 store.json）。');
    process.exit(1);
  }
}

const appDataAigo = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'aigo');
const themeMediaDir = path.join(appDataAigo, 'media', 'theme');
fs.mkdirSync(themeMediaDir, { recursive: true });

const themeDirs = fs.readdirSync(THEMES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(THEMES_DIR, d.name, 'theme.json')))
  .map((d) => d.name)
  .sort();
if (themeDirs.length === 0) {
  console.error('themes/ 下没有找到任何 theme.json');
  process.exit(1);
}

console.log('AIGO 目录:', aigoDir);
console.log('store.json:', storePath);
console.log('主题目录:', themeDirs.join(', '));
if (dryRun) console.log('*** DRY RUN：只检查，不写入任何文件 ***');

const rawStore = fs.readFileSync(storePath, 'utf8').replace(/^\uFEFF/, '');
const store = JSON.parse(rawStore);
if (!Array.isArray(store.customizationTheme)) store.customizationTheme = [];
if (!Array.isArray(store.recentUsedTheme)) store.recentUsedTheme = [];

let backupPath = '';
if (!dryRun) {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  backupPath = `${storePath}.bak-${stamp}`;
  fs.copyFileSync(storePath, backupPath);
  console.log('已备份原配置:', backupPath);
}

let installed = 0;
let skipped = 0;
let appliedId = null;

for (const dirName of themeDirs) {
  const themeDir = path.join(THEMES_DIR, dirName);
  const src = path.join(themeDir, 'theme.json');
  let theme;
  try {
    theme = JSON.parse(fs.readFileSync(src, 'utf8'));
  } catch (e) {
    console.error(`[跳过] ${dirName}: theme.json 解析失败: ${e.message}`);
    skipped++;
    continue;
  }

  // --- resolve background path
  let bgPath = theme.background && theme.background.path ? String(theme.background.path) : '';
  if (bgPath.includes('{AIGO_DIR}')) {
    const rel = bgPath.replace('{AIGO_DIR}', '').replace(/^[\\/]+/, '');
    bgPath = path.join(aigoDir, rel);
    if (!fs.existsSync(bgPath)) {
      console.warn(`[提示] ${theme.name}: AIGO 中未找到原版背景 ${bgPath}，仍会写入主题配置（背景可能空白）`);
    }
  } else if (bgPath && !path.isAbsolute(bgPath)) {
    const from = path.join(themeDir, bgPath);
    const ext = path.extname(bgPath) || '.png';
    const target = path.join(themeMediaDir, `${theme.id}_bg${ext}`);
    if (!fs.existsSync(from)) {
      console.error(`[跳过] ${theme.name}: 缺少背景文件 ${from}`);
      skipped++;
      continue;
    }
    console.log(`  ${theme.name}: 复制背景 -> ${target}`);
    if (!dryRun) fs.copyFileSync(from, target);
    bgPath = target;
  } else if (bgPath && !fs.existsSync(bgPath)) {
    console.warn(`[提示] ${theme.name}: 背景路径不存在 ${bgPath}`);
  }
  if (theme.background) theme.background.path = bgPath;

  // --- write OSD preview png from embedded pathData
  const osdPathTarget = path.join(themeMediaDir, `${theme.id}.png`);
  const pd = theme.osd && typeof theme.osd.pathData === 'string' ? theme.osd.pathData : '';
  const m = /^data:image\/png;base64,(.+)$/s.exec(pd);
  if (m) {
    console.log(`  ${theme.name}: 写入 OSD 预览 -> ${osdPathTarget}`);
    if (!dryRun) fs.writeFileSync(osdPathTarget, Buffer.from(m[1], 'base64'));
    theme.osd.path = osdPathTarget;
  } else if (theme.osd && !theme.osd.path) {
    theme.osd.path = '';
  }

  // --- upsert into customizationTheme
  const idx = store.customizationTheme.findIndex((t) => t && t.id === theme.id);
  if (idx >= 0) store.customizationTheme[idx] = theme;
  else store.customizationTheme.push(theme);
  console.log(`  ${theme.name}: ${idx >= 0 ? '更新' : '新增'}主题 (id=${theme.id}, ${theme.osd && theme.osd.widget ? theme.osd.widget.length : 0} 个控件)`);
  installed++;
  if (applyName && theme.name === applyName) appliedId = theme.id;
}

if (applyName) {
  if (appliedId != null) {
    if (store.devicesInfo && typeof store.devicesInfo === 'object') {
      for (const k of Object.keys(store.devicesInfo)) {
        store.devicesInfo[k].currentThemeId = appliedId;
        store.devicesInfo[k].currentThemeBg = '';
      }
    }
    const theme = store.customizationTheme.find((t) => t.id === appliedId);
    store.recentUsedTheme = [theme, ...store.recentUsedTheme.filter((t) => t && t.id !== appliedId)].slice(0, 12);
    console.log(`应用主题: ${applyName} (id=${appliedId})`);
  } else {
    console.warn(`--apply: 找不到名为 "${applyName}" 的主题，未切换当前主题`);
  }
}

if (!dryRun && installed > 0) {
  fs.writeFileSync(storePath, JSON.stringify(store, null, '\t'), 'utf8');
  console.log(`完成：新增/更新 ${installed} 套主题${skipped ? `，跳过 ${skipped} 套` : ''}。请重新启动 AIGO 查看。`);
  console.log(`回滚：将 ${backupPath} 覆盖回 ${storePath} 即可（先退出 AIGO）。`);
} else if (dryRun) {
  console.log(`DRY RUN 完成：可安装/更新 ${installed} 套，跳过 ${skipped} 套，未写入文件。`);
} else {
  console.log('没有可安装的主题。');
}
