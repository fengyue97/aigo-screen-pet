#!/usr/bin/env node
/**
 * 从本机已安装的 AIGO 中提取桌宠动画帧（APNG -> PNG 序列）。
 * 原版角色动画版权归 AIGO 所有，本脚本只在你自己的电脑上本地提取，不联网下载。
 *
 * 用法：
 *   node tools/extract_assets.mjs --aigo "D:\sotfware\AIGO"
 *   node tools/extract_assets.mjs --aigo "C:\Program Files\AIGO" --out companion_pet/assets/frames
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const ACTION_MAP = {
  'swing24-1c63c535.png': 'swing',
  'walkLeft24-278f978e.png': 'walkLeft',
  'walkRight24-df906b5e.png': 'walkRight',
  'happy24-df70f664.png': 'happy',
  'wink24-7c9f6a5a.png': 'wink',
  'sleepy24-a7049924.png': 'sleepy',
  'grievance24-fc74e40d.png': 'grievance',
  'popHeadFlop24_once-e15e836a.png': 'open',
  'exit24_once-eba6ef95.png': 'balling',
  'exit24r_once-bb9cd37d.png': 'unBalling',
  'blinkLeft12-3a78fa03.png': 'blinkLeft',
  'blinkRight12-e2595d86.png': 'blinkRight',
  'jumpOutLeft24_once-27d3de53.png': 'jumpOutLeft',
  'jumpOutRight24_once-63ac7aea.png': 'jumpOutRight',
  'popOutLeft24_once-d1081a22.png': 'popOutLeft',
  'popOutRight24_once-1e626c1c.png': 'popOutRight',
  'popOutLeft12r_once-7bb7b026.png': 'popInLeft',
  'popOutRight24r_once-39b6cd4a.png': 'popInRight',
};
const FPS_12 = new Set(['blinkLeft', 'blinkRight', 'popInLeft']);

function usage(code = 0) {
  console.log(`用法: node tools/extract_assets.mjs [--aigo <AIGO安装目录>] [--out <帧输出目录>] [--ffmpeg <ffmpeg路径>]`);
  console.log(`默认 AIGO 目录会自动尝试: D:\\sotfware\\AIGO, C:\\Program Files\\AIGO, C:\\Program Files (x86)\\AIGO, 环境变量 AIGO_DIR`);
  console.log(`默认输出目录: ${path.join(REPO_ROOT, 'companion_pet', 'assets', 'frames')}`);
  process.exit(code);
}

const args = process.argv.slice(2);
let aigoDir = process.env.AIGO_DIR || '';
let outDir = path.join(REPO_ROOT, 'companion_pet', 'assets', 'frames');
let ffmpegArg = '';
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--aigo' && args[i + 1]) aigoDir = args[++i];
  else if (a === '--out' && args[i + 1]) outDir = path.resolve(args[++i]);
  else if (a === '--ffmpeg' && args[i + 1]) ffmpegArg = args[++i];
  else if (a === '-h' || a === '--help') usage(0);
  else { console.error('未知参数:', a); usage(1); }
}

if (!aigoDir) {
  const candidates = [
    'D:\\sotfware\\AIGO',
    'C:\\Program Files\\AIGO',
    'C:\\Program Files (x86)\\AIGO',
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'resources', 'app.asar'))) { aigoDir = c; break; }
  }
}
if (!aigoDir) {
  console.error('未找到 AIGO 安装目录，请使用 --aigo "你的 AIGO 安装目录" 指定');
  process.exit(1);
}
aigoDir = path.resolve(aigoDir);
const asarPath = path.join(aigoDir, 'resources', 'app.asar');
if (!fs.existsSync(asarPath)) {
  console.error('找不到:', asarPath);
  process.exit(1);
}
let ffmpeg = ffmpegArg || path.join(aigoDir, 'ffmpeg.exe');
if (!fs.existsSync(ffmpeg)) ffmpeg = 'ffmpeg';

// ---- minimal asar reader (header is a Chromium pickle: 8-byte outer header + size-prefixed JSON)
function readAsarHeader(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(8);
    fs.readSync(fd, head, 0, 8, 0);
    const headerPickleSize = head.readUInt32LE(4);
    const h = Buffer.alloc(headerPickleSize);
    fs.readSync(fd, h, 0, headerPickleSize, 8);
    const jsonLen = h.readUInt32LE(4);
    const json = h.toString('utf8', 8, 8 + jsonLen);
    return { fd, header: JSON.parse(json), dataStart: 8 + headerPickleSize };
  } catch (e) {
    try { fs.closeSync(fd); } catch {}
    throw e;
  }
}

function findEntry(header, segments) {
  let node = header;
  for (const seg of segments) {
    if (!node.files || !node.files[seg]) return null;
    node = node.files[seg];
  }
  if (node.files) return null; // directory
  return node;
}

function readEntryBuffer(fd, dataStart, entry) {
  const size = entry.size;
  const offset = dataStart + Number(entry.offset || 0);
  const buf = Buffer.alloc(size);
  let read = 0;
  while (read < size) {
    const n = fs.readSync(fd, buf, read, size - read, offset + read);
    if (n <= 0) break;
    read += n;
  }
  return buf.slice(0, read);
}

console.log('AIGO 目录:', aigoDir);
console.log('app.asar:', asarPath);
console.log('输出目录:', outDir);
console.log('ffmpeg:', ffmpeg);

const probe = spawnSync(ffmpeg, ['-version'], { encoding: 'utf8' });
if (probe.error || probe.status !== 0) {
  console.error('无法运行 ffmpeg，请确认 AIGO 安装目录下有 ffmpeg.exe，或使用 --ffmpeg 指定:', probe.error ? probe.error.message : probe.stderr);
  process.exit(1);
}

const { fd, header, dataStart } = readAsarHeader(asarPath);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aigo-extract-'));
const meta = {};
let failed = 0;

try {
  for (const [fileName, action] of Object.entries(ACTION_MAP)) {
    const entry = findEntry(header, ['out', 'renderer', 'assets', fileName]);
    if (!entry) {
      console.error(`  [跳过] asar 中找不到 ${fileName}`);
      failed++;
      continue;
    }
    const apngBuf = readEntryBuffer(fd, dataStart, entry);
    const tmpFile = path.join(tmpDir, fileName);
    fs.writeFileSync(tmpFile, apngBuf);

    const actionDir = path.join(outDir, action);
    fs.rmSync(actionDir, { recursive: true, force: true });
    fs.mkdirSync(actionDir, { recursive: true });
    const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', tmpFile, '-vsync', '0', path.join(actionDir, '%04d.png')], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`  [失败] ${action}: ${r.stderr}`);
      failed++;
      continue;
    }
    const frames = fs.readdirSync(actionDir).filter((x) => x.endsWith('.png')).sort();
    const fps = FPS_12.has(action) ? 12 : 24;
    meta[action] = { frames: frames.length, fps };
    console.log(`  ${action.padEnd(13)} ${String(frames.length).padStart(3)} frames ${fps}fps`);
  }
} finally {
  try { fs.closeSync(fd); } catch {}
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (Object.keys(meta).length > 0) {
  const metaPath = path.join(path.dirname(outDir), 'anim_meta.json');
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
  console.log('动画元数据:', metaPath);
}
if (failed > 0) {
  console.error(`完成，但有 ${failed} 个动作失败。请确认 AIGO 版本为 1.5.8 左右。`);
  process.exit(1);
}
console.log('全部动画帧提取完成，现在可以运行 companion_pet/AigoPet.exe');
