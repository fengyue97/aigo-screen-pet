import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// 生成背景/预览需要 sharp：先在仓库根目录执行 `npm install`
let sharp;
try { sharp = require('sharp'); } catch (e) { console.error('缺少 sharp 依赖，请先在仓库根目录执行 npm install'); process.exit(1); }

const OUT_DIR = path.dirname(fileURLToPath(import.meta.url));
const NOW = Date.now();
const CANVAS = { width: 592, height: 288 };
const SCREEN = { width: 1480, height: 720, ratio: '37:18' };
const APPDATA_THEME = path.join(process.env.APPDATA, 'aigo', 'media', 'theme');

// frosted glass card used behind the wisteria stats (img widget)
const frostedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="356" height="300" viewBox="0 0 178 150">
  <defs>
    <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFF7FC" stop-opacity="0.66"/>
      <stop offset="0.55" stop-color="#FBE9F7" stop-opacity="0.52"/>
      <stop offset="1" stop-color="#F4DDF2" stop-opacity="0.46"/>
    </linearGradient>
  </defs>
  <rect x="0.6" y="0.6" width="176.8" height="148.8" rx="9" fill="url(#fg)" stroke="#FFFFFF" stroke-opacity="0.82" stroke-width="1"/>
  <rect x="12" y="0" width="44" height="1.6" rx="0.8" fill="#C77BE0" fill-opacity="0.9"/>
  <rect x="12" y="4" width="120" height="0.6" fill="#FFFFFF" fill-opacity="0.5"/>
  <path d="M 168 12 l 3 -3 l 3 3 l -3 3 Z" fill="#FFFFFF" fill-opacity="0.75"/>
</svg>`;
const frostedPng = await sharp(Buffer.from(frostedSvg)).png({ compressionLevel: 9 }).toBuffer();
const FROSTED_B64 = 'data:image/png;base64,' + frostedPng.toString('base64');

const F = {
  display: 'Bahnschrift SemiBold Condensed',
  num: 'Bahnschrift SemiBold',
  sans: 'Bahnschrift',
  cn: 'Microsoft YaHei UI',
  semilight: 'Segoe UI Semilight',
  semibold: 'Segoe UI Semibold',
  georgia: 'Georgia',
};

// ---------------------------------------------------------------- widget helpers
function extent() { return { max: { x: CANVAS.width, y: CANVAS.height }, min: { x: 0, y: 0 } }; }
function baseProps() {
  return { coordBoundary: extent(), screenStatus: 'butt', canvasProperties: { ...CANVAS }, enableMove: false, createTime: NOW };
}
function widget(type, property) {
  return { id: crypto.randomUUID(), type, layerIndex: 0, widgetContent: '', property: [{ ...baseProps(), ...property }] };
}
function labelProps(content, x, y, fontSize, color, fontFamily = F.sans, bold = false) {
  return { controlName: '', content, x, y, fontFamily, fontSize, textColor: color, italic: false, writeMode: 'horizontal-tb', bold, underline: false, rotate: 0, type: 0 };
}
function dataProps(source, x, y, fontSize, color, fontFamily = F.sans, bold = false) {
  return { controlName: '', source, x, y, fontFamily, opacity: 1, fontSize, textColor: color, writeMode: 'horizontal-tb', italic: false, bold, underline: false, rotate: 0, type: 1, valueChangeType: 'none', time: NOW };
}
function barProps(source, x, y, width, height, startColor, endColor, bgColor, maxValue = 100, cornerRadius = 3) {
  return { controlName: '', source, x, y, cornerRadius, width, height, startColor, endColor, bgColor, rotate: 0, minValue: 0, maxValue, type: 3, italicAngle: 0, valueChangeType: 'none', time: NOW };
}

const SAMPLE = {
  'Time2': '20:08', 'Date': '2026-12-27', 'Week': '星期日',
  'CPU Temperature': '22℃', 'GPU Temperature': '32℃',
  'CPU Usage': '13%', 'GPU Usage': '7%',
  'CPU Power': '39W', 'GPU Power': '5W',
  'Memory Usage': '50%', 'Pump Speed': '779RPM',
};
const SAMPLE_NUM = { 'CPU Usage': 13, 'GPU Usage': 7, 'Memory Usage': 50, 'Pump Speed': 779 };

// ---------------------------------------------------------------- OSD preview
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function previewInner(widgets) {
  let out = '';
  const defs = [];
  let defId = 0;
  for (const w of widgets) {
    const p = w.property[0];
    if (w.type === 'text' || w.type === 'data') {
      const content = w.type === 'text' ? p.content : (SAMPLE[p.source] ?? '—');
      const weight = p.bold ? '700' : '400';
      const baseline = p.y + p.fontSize * 0.84;
      out += `<text x="${p.x}" y="${baseline.toFixed(2)}" font-family="${esc(p.fontFamily)}" font-size="${p.fontSize}" font-weight="${weight}" font-style="${p.italic ? 'italic' : 'normal'}" fill="${p.textColor}" xml:space="preserve">${esc(content)}</text>`;
    } else if (w.type === 'img') {
      out += `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="9" fill="rgba(255,247,252,0.55)" stroke="rgba(255,255,255,0.82)" stroke-width="0.8"/><rect x="${p.x + 12}" y="${p.y}" width="44" height="1.6" rx="0.8" fill="#C77BE0" fill-opacity="0.9"/>`;
    } else if (w.type === 'bar') {
      const id = `bg${defId++}`;
      defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.startColor}"/><stop offset="1" stop-color="${p.endColor}"/></linearGradient>`);
      const pct = Math.max(0, Math.min(1, (SAMPLE_NUM[p.source] ?? 50) / p.maxValue));
      out += `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="${p.cornerRadius}" fill="${p.bgColor}"/>`;
      out += `<rect x="${p.x}" y="${p.y}" width="${(p.width * pct).toFixed(2)}" height="${p.height}" rx="${p.cornerRadius}" fill="url(#${id})"/>`;
    }
  }
  return { defs: defs.join(''), body: out };
}
function previewSvg(widgets, width, height) {
  const { defs, body } = previewInner(widgets);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${CANVAS.width} ${CANVAS.height}"><defs>${defs}</defs>${body}</svg>`;
}

// ================================================================ A 紫藤花信
function buildWisteria() {
  const widgets = [];
  const text = (c, x, y, s, col, f = F.cn, b = false) => widgets.push(widget('text', labelProps(c, x, y, s, col, f, b)));
  const data = (src, x, y, s, col, f = F.semibold, b = false) => widgets.push(widget('data', dataProps(src, x, y, s, col, f, b)));
  const bar = (src, x, y, w, h, sc, ec) => widgets.push(widget('bar', barProps(src, x, y, w, h, sc, ec, 'rgba(90,60,130,0.20)', 100, 2.5)));

  // frosted glass card behind stats (added first so bars paint above it)
  widgets.push(widget('img', { controlName: '', x: 382, y: 116, width: 178, height: 150, rotate: 0, maxValue: 100, base64: FROSTED_B64, opacity: 100, type: 5 }));
  const INK = '#3B2A5C', INK2 = '#4A3A66', LBL = '#7B5E9E', SUB = '#8A76A8';
  // header
  text('WISTERIA // 紫藤花信', 390, 25, 8, LBL, F.cn);
  data('Time2', 398, 38, 46, INK, F.semilight);
  data('Date', 398, 93, 14, INK2, F.semibold);
  data('Week', 506, 94, 13, '#B24B9A', F.cn, true);

  // CPU column
  text('CPU', 390, 122, 12, '#7A4FB5', F.sans, true);
  data('CPU Temperature', 390, 136, 22, INK, F.semibold);
  data('CPU Usage', 390, 164, 13, '#6D4AA8', F.semibold);
  bar('CPU Usage', 390, 180, 74, 5, '#9F8CFF', '#FF8FD0');
  text('PWR', 390, 192, 8, SUB, F.sans);
  data('CPU Power', 414, 188, 13, INK2, F.semibold);

  // GPU column
  text('GPU', 482, 122, 12, '#C24FA8', F.sans, true);
  data('GPU Temperature', 482, 136, 22, INK, F.semibold);
  data('GPU Usage', 482, 164, 13, '#A8458F', F.semibold);
  bar('GPU Usage', 482, 180, 74, 5, '#FF8FD0', '#FFC46B');
  text('PWR', 482, 192, 8, SUB, F.sans);
  data('GPU Power', 506, 188, 13, INK2, F.semibold);

  // memory
  text('内存 MEM', 390, 213, 8, LBL, F.cn);
  data('Memory Usage', 510, 209, 13, INK2, F.semibold);
  bar('Memory Usage', 390, 227, 166, 5, '#9F8CFF', '#FF9AD5');

  // pump
  text('水泵/风扇', 390, 241, 8, LBL, F.cn);
  data('Pump Speed', 476, 237, 13, INK2, F.semibold);
  text('MODE // WISTERIA', 390, 253, 7, '#A28BBE', F.sans);

  return {
    id: 1798373390001, slug: 'wisteria', name: '紫藤花信',
    background: { type: 'MP4', path: '{AIGO_DIR}/resources/static/defaultMedia/1480X720/mediaPath/2025-12-22_12-45-07-181.mp4', pathData: '', cropSetting: { naturalWidth: 0, naturalHeight: 0, cropX: 0, cropY: 0, cropWidth: 0, cropHeight: 0 } },
    widgets, mockBg: path.join(OUT_DIR, 'ref_wisteria_bg.png'),
  };
}

// ================================================================ B 女仆终端
function buildMaid() {
  const widgets = [];
  const text = (c, x, y, s, col, f = F.cn, b = false) => widgets.push(widget('text', labelProps(c, x, y, s, col, f, b)));
  const data = (src, x, y, s, col, f = F.display, b = false) => widgets.push(widget('data', dataProps(src, x, y, s, col, f, b)));
  const bar = (src, x, y, w, h, sc, ec) => widgets.push(widget('bar', barProps(src, x, y, w, h, sc, ec, 'rgba(12,28,48,0.62)', 100, 2.5)));

  const WHITE = '#F4FBFF', CYAN = '#63F5FF', PINK = '#FF6E9C', GOLD = '#FFD166';
  // top time row inside red panel
  data('Time2', 88, 42, 24, WHITE, F.display);
  data('Date', 172, 46, 11, '#BFEFFF', F.sans);
  data('Week', 246, 47, 11, '#FF8AB0', F.cn, true);

  // GPU row
  data('GPU Temperature', 222, 86, 30, WHITE, F.display);
  data('GPU Power', 322, 90, 24, PINK, F.display);
  data('GPU Usage', 222, 126, 13, CYAN, F.num);
  bar('GPU Usage', 268, 130, 104, 5, '#35E6FF', '#FF3BD4');

  // CPU row
  data('CPU Temperature', 222, 170, 30, WHITE, F.display);
  data('CPU Power', 322, 174, 24, PINK, F.display);
  data('CPU Usage', 222, 208, 13, CYAN, F.num);
  bar('CPU Usage', 268, 212, 104, 5, '#35E6FF', '#FF3BD4');

  // bottom band
  text('内存 MEM', 112, 249, 8, '#8BE9FF', F.cn, true);
  data('Memory Usage', 174, 245, 13, WHITE, F.num);
  bar('Memory Usage', 226, 251, 76, 5, '#35E6FF', '#8CFFDA');
  text('水泵/风扇', 312, 249, 8, '#FF9AB8', F.cn, true);
  data('Pump Speed', 368, 245, 13, WHITE, F.num);

  return {
    id: 1798373390002, slug: 'maid', name: '女仆终端',
    background: { type: 'MP4', path: '{AIGO_DIR}/resources/static/defaultMedia/1480X720/mediaPath/2025-12-22_14-00-47-888.mp4', pathData: '', cropSetting: { naturalWidth: 0, naturalHeight: 0, cropX: 0, cropY: 0, cropWidth: 0, cropHeight: 0 } },
    widgets, mockBg: path.join(OUT_DIR, 'ref_maid_bg.png'),
  };
}

// ================================================================ C 星月魔法阵
const STAR_CARDS = {
  cpu: { x: 276, y: 24, w: 146, h: 128 },
  gpu: { x: 432, y: 24, w: 146, h: 128 },
  bottom: { x: 276, y: 164, w: 302, h: 64 },
};
function buildStarlight() {
  const widgets = [];
  const text = (c, x, y, s, col, f = F.cn, b = false) => widgets.push(widget('text', labelProps(c, x, y, s, col, f, b)));
  const data = (src, x, y, s, col, f = F.semibold, b = false) => widgets.push(widget('data', dataProps(src, x, y, s, col, f, b)));
  const bar = (src, x, y, w, h, sc, ec, maxValue = 100) => widgets.push(widget('bar', barProps(src, x, y, w, h, sc, ec, 'rgba(255,255,255,0.16)', maxValue, 3)));

  // magic circle clock
  text('STARLIGHT', 106, 93, 8, '#D8C7FF', F.sans);
  data('Time2', 98, 104, 42, '#FFF6FF', F.georgia);
  data('Date', 102, 156, 13, '#EADFFF', F.semibold);
  data('Week', 188, 157, 12, '#FFA9E2', F.cn, true);

  // CPU card
  const c = STAR_CARDS.cpu;
  text('CPU', c.x + 14, c.y + 10, 14, '#9CF7FF', F.sans, true);
  data('CPU Temperature', c.x + 14, c.y + 26, 28, '#FFFFFF', F.semibold);
  text('USAGE', c.x + 14, c.y + 62, 8, '#C9B8FF', F.sans);
  data('CPU Usage', c.x + 14, c.y + 72, 16, '#9CF7FF', F.num);
  bar('CPU Usage', c.x + 14, c.y + 92, 116, 6, '#7DF9FF', '#C08CFF');
  text('功耗', c.x + 14, c.y + 106, 8, '#C9B8FF', F.cn);
  data('CPU Power', c.x + 46, c.y + 102, 14, '#FFD97A', F.num);

  // GPU card
  const g = STAR_CARDS.gpu;
  text('GPU', g.x + 14, g.y + 10, 14, '#FF9BE0', F.sans, true);
  data('GPU Temperature', g.x + 14, g.y + 26, 28, '#FFFFFF', F.semibold);
  text('USAGE', g.x + 14, g.y + 62, 8, '#C9B8FF', F.sans);
  data('GPU Usage', g.x + 14, g.y + 72, 16, '#FF9BE0', F.num);
  bar('GPU Usage', g.x + 14, g.y + 92, 116, 6, '#FF8AD8', '#FFD97A');
  text('功耗', g.x + 14, g.y + 106, 8, '#C9B8FF', F.cn);
  data('GPU Power', g.x + 46, g.y + 102, 14, '#9CF7FF', F.num);

  // bottom card
  const b = STAR_CARDS.bottom;
  text('内存 MEMORY', b.x + 14, b.y + 12, 8, '#C9B8FF', F.cn);
  data('Memory Usage', b.x + 102, b.y + 8, 15, '#9CF7FF', F.num);
  bar('Memory Usage', b.x + 14, b.y + 30, 126, 5, '#7DF9FF', '#C08CFF');
  text('水泵/风扇', b.x + 164, b.y + 12, 8, '#C9B8FF', F.cn);
  data('Pump Speed', b.x + 244, b.y + 8, 15, '#FFD97A', F.num);
  bar('Pump Speed', b.x + 164, b.y + 30, 126, 5, '#FF8AD8', '#FFD97A', 3000);

  return {
    id: 1798373390003, slug: 'starlight', name: '星月魔法阵',
    bgSvg: starlightBgSvg(), widgets,
    backgroundPath: path.join(APPDATA_THEME, '1798373390003_bg.png'),
  };
}

function starlightBgSvg() {
  const cx = 160, cy = 152;
  // deterministic PRNG
  let seed = 20261227;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let stars = '';
  const starCols = ['#FFFFFF', '#FFD9F7', '#BFE8FF', '#FFE3A3'];
  for (let i = 0; i < 130; i++) {
    const x = (rnd() * 592).toFixed(2), y = (rnd() * 288).toFixed(2);
    const r = (0.25 + rnd() * 0.85).toFixed(2), op = (0.25 + rnd() * 0.7).toFixed(2);
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="${starCols[i % 4]}" fill-opacity="${op}"/>`;
  }
  // sparkles (4-point)
  let sparkles = '';
  for (let i = 0; i < 14; i++) {
    const x = 380 + rnd() * 200, y = 4 + rnd() * 20;
    const s = 1.6 + rnd() * 2.2;
    sparkles += `<path d="M ${x} ${y - s} L ${x + s * 0.28} ${y - s * 0.28} L ${x + s} ${y} L ${x + s * 0.28} ${y + s * 0.28} L ${x} ${y + s} L ${x - s * 0.28} ${y + s * 0.28} L ${x - s} ${y} L ${x - s * 0.28} ${y - s * 0.28} Z" fill="#FFF2D6" fill-opacity="${(0.5 + rnd() * 0.45).toFixed(2)}"/>`;
  }
  // magic circle helpers
  const tickMarks = () => {
    let t = '';
    for (let i = 0; i < 72; i++) {
      const a = (Math.PI * 2 * i) / 72;
      const long = i % 6 === 0;
      const r1 = long ? 85 : 87.5, r2 = 90;
      const col = i % 12 === 0 ? '#FFE3A3' : (i % 6 === 0 ? '#FFB3EC' : '#A98CFF');
      t += `<line x1="${(cx + Math.cos(a) * r1).toFixed(2)}" y1="${(cy + Math.sin(a) * r1).toFixed(2)}" x2="${(cx + Math.cos(a) * r2).toFixed(2)}" y2="${(cy + Math.sin(a) * r2).toFixed(2)}" stroke="${col}" stroke-width="${long ? 0.9 : 0.5}" stroke-opacity="${long ? 0.85 : 0.5}" stroke-linecap="round"/>`;
    }
    return t;
  };
  const starPoly = (n, r1, r2, rotDeg, attrs) => {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? r1 : r2;
      const a = ((-90 + (i * 180) / n + rotDeg) * Math.PI) / 180;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return `<polygon points="${pts.join(' ')}" ${attrs}/>`;
  };
  const nodes = () => {
    let s = '';
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 - Math.PI / 2;
      const x = (cx + Math.cos(a) * 72).toFixed(2), y = (cy + Math.sin(a) * 72).toFixed(2);
      s += `<circle cx="${x}" cy="${y}" r="2.4" fill="#140C3A" stroke="${i % 2 ? '#FFB3EC' : '#9CF7FF'}" stroke-width="0.7"/><circle cx="${x}" cy="${y}" r="0.7" fill="#FFF6FF"/>`;
    }
    return s;
  };
  // castle silhouette bottom-left
  const castle = `
  <g fill="#0B0826" opacity="0.92">
    <path d="M 0 288 L 0 262 L 14 262 L 14 250 L 20 250 L 26 236 L 32 250 L 38 250 L 38 268 L 58 268 L 58 244 L 64 244 L 72 224 L 80 244 L 86 244 L 86 260 L 108 260 L 108 238 L 112 238 L 122 214 L 132 238 L 136 238 L 136 264 L 162 264 L 162 248 L 168 248 L 176 230 L 184 248 L 190 248 L 190 270 L 214 270 L 214 254 L 220 254 L 228 240 L 236 254 L 242 254 L 242 288 Z"/>
  </g>
  <g fill="#FFB3EC" opacity="0.7">
    <rect x="70" y="240" width="2" height="3"/><rect x="74" y="252" width="2" height="3"/>
    <rect x="120" y="232" width="2" height="4"/><rect x="126" y="246" width="2" height="3"/>
    <rect x="174" y="244" width="2" height="3"/><rect x="226" y="258" width="2" height="3"/>
  </g>
  <g fill="#9CF7FF" opacity="0.6">
    <rect x="22" y="262" width="2" height="3"/><rect x="114" y="256" width="2" height="3"/><rect x="180" y="262" width="2" height="3"/>
  </g>`;

  const cardOrn = (r, col) =>
    `<path d="M ${r.x + 5} ${r.y + 10} V ${r.y + 5} H ${r.x + 10}" fill="none" stroke="${col}" stroke-width="1" stroke-linecap="round"/>` +
    `<path d="M ${r.x + r.w - 10} ${r.y + r.h - 5} H ${r.x + r.w - 5} V ${r.y + r.h - 10}" fill="none" stroke="${col}" stroke-width="1" stroke-linecap="round"/>` +
    `<path d="M ${r.x + r.w - 14} ${r.y + 12} l 3 -3 l 3 3 l -3 3 Z" fill="${col}" fill-opacity="0.75"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SCREEN.width}" height="${SCREEN.height}" viewBox="0 0 ${CANVAS.width} ${CANVAS.height}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#070519"/><stop offset="0.42" stop-color="#150D3D"/><stop offset="0.78" stop-color="#2A1760"/><stop offset="1" stop-color="#3A1E72"/>
    </linearGradient>
    <radialGradient id="glowPink" cx="0.27" cy="0.53" r="0.5">
      <stop offset="0" stop-color="#FF6AD5" stop-opacity="0.32"/><stop offset="0.55" stop-color="#B14BFF" stop-opacity="0.12"/><stop offset="1" stop-color="#B14BFF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowCyan" cx="0.06" cy="0.9" r="0.5">
      <stop offset="0" stop-color="#4FE3FF" stop-opacity="0.24"/><stop offset="1" stop-color="#4FE3FF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowGold" cx="0.85" cy="0.1" r="0.45">
      <stop offset="0" stop-color="#FFD98A" stop-opacity="0.14"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="circleGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFB3EC" stop-opacity="0.24"/><stop offset="0.55" stop-color="#9C7DFF" stop-opacity="0.10"/><stop offset="1" stop-color="#9C7DFF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="moonGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFF2D6" stop-opacity="0.34"/><stop offset="1" stop-color="#FFF2D6" stop-opacity="0"/>
    </radialGradient>
    <mask id="moonMask">
      <rect x="0" y="0" width="592" height="288" fill="#fff"/>
      <circle cx="44.5" cy="32" r="12.2" fill="#000"/>
    </mask>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1B1148" stop-opacity="0.82"/><stop offset="1" stop-color="#0E082A" stop-opacity="0.86"/>
    </linearGradient>
    <linearGradient id="shoot" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.75" stop-color="#FFE3F7" stop-opacity="0.85"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="1"/>
    </linearGradient>
  </defs>
  <rect width="592" height="288" fill="url(#sky)"/>
  <rect width="592" height="288" fill="url(#glowPink)"/>
  <rect width="592" height="288" fill="url(#glowCyan)"/>
  <rect width="592" height="288" fill="url(#glowGold)"/>
  ${stars}
  ${sparkles}

  <!-- crescent moon -->
  <circle cx="38" cy="36" r="24" fill="url(#moonGlow)"/>
  <circle cx="38" cy="36" r="14" fill="#FFF3D6" mask="url(#moonMask)"/>
  <circle cx="62" cy="26" r="1" fill="#FFF3D6" fill-opacity="0.8"/>
  <path d="M 52 20 l 1.2 2.8 l 2.8 1.2 l -2.8 1.2 l -1.2 2.8 l -1.2 -2.8 l -2.8 -1.2 l 2.8 -1.2 Z" fill="#FFE3A3" fill-opacity="0.85"/>

  <!-- shooting stars -->
  <line x1="58" y1="82" x2="98" y2="62" stroke="url(#shoot)" stroke-width="1.1" stroke-linecap="round"/>
  <line x1="250" y1="14" x2="206" y2="36" stroke="url(#shoot)" stroke-width="0.9" stroke-linecap="round" stroke-opacity="0.8"/>

  <!-- magic circle -->
  <circle cx="${cx}" cy="${cy}" r="112" fill="url(#circleGlow)"/>
  <circle cx="${cx}" cy="${cy}" r="92" fill="none" stroke="#FFB3EC" stroke-width="1.3" stroke-opacity="0.92"/>
  <circle cx="${cx}" cy="${cy}" r="86" fill="none" stroke="#A98CFF" stroke-width="0.8" stroke-dasharray="1.5 3" stroke-opacity="0.85"/>
  <circle cx="${cx}" cy="${cy}" r="78" fill="none" stroke="#FFE3A3" stroke-width="0.8" stroke-opacity="0.8"/>
  <circle cx="${cx}" cy="${cy}" r="64" fill="none" stroke="#FF9AE4" stroke-width="0.6" stroke-dasharray="0.8 2.6" stroke-opacity="0.75"/>
  <circle cx="${cx}" cy="${cy}" r="48" fill="none" stroke="#A98CFF" stroke-width="0.6" stroke-opacity="0.5"/>
  ${starPoly(8, 76, 35, 0, 'fill="none" stroke="#FFD9F2" stroke-width="0.9" stroke-opacity="0.62"')}
  ${starPoly(6, 52, 26, 0, 'fill="none" stroke="#9CF7FF" stroke-width="0.7" stroke-opacity="0.55"')}
  ${starPoly(4, 40, 14, 45, 'fill="#FFB3EC" fill-opacity="0.10" stroke="#FFE3A3" stroke-width="0.6" stroke-opacity="0.6"')}
  ${tickMarks()}
  ${nodes()}
  <circle cx="${cx}" cy="${cy}" r="26" fill="#1A0F45" fill-opacity="0.42" stroke="#FFB3EC" stroke-width="0.6" stroke-opacity="0.55"/>

  ${castle}

  <!-- cards -->
  <rect x="${STAR_CARDS.cpu.x}" y="${STAR_CARDS.cpu.y}" width="${STAR_CARDS.cpu.w}" height="${STAR_CARDS.cpu.h}" rx="5" fill="url(#card)" stroke="#9CF7FF" stroke-opacity="0.55" stroke-width="0.8"/>
  <rect x="${STAR_CARDS.cpu.x + 12}" y="${STAR_CARDS.cpu.y - 0.8}" width="40" height="1.6" rx="0.8" fill="#9CF7FF"/>
  ${cardOrn(STAR_CARDS.cpu, '#9CF7FF')}
  <rect x="${STAR_CARDS.gpu.x}" y="${STAR_CARDS.gpu.y}" width="${STAR_CARDS.gpu.w}" height="${STAR_CARDS.gpu.h}" rx="5" fill="url(#card)" stroke="#FF9BE0" stroke-opacity="0.55" stroke-width="0.8"/>
  <rect x="${STAR_CARDS.gpu.x + 12}" y="${STAR_CARDS.gpu.y - 0.8}" width="40" height="1.6" rx="0.8" fill="#FF9BE0"/>
  ${cardOrn(STAR_CARDS.gpu, '#FF9BE0')}
  <rect x="${STAR_CARDS.bottom.x}" y="${STAR_CARDS.bottom.y}" width="${STAR_CARDS.bottom.w}" height="${STAR_CARDS.bottom.h}" rx="5" fill="url(#card)" stroke="#FFD97A" stroke-opacity="0.45" stroke-width="0.8"/>
  <rect x="${STAR_CARDS.bottom.x + 12}" y="${STAR_CARDS.bottom.y - 0.8}" width="34" height="1.6" rx="0.8" fill="#FFD97A"/>
  ${cardOrn(STAR_CARDS.bottom, '#FFD97A')}
  <line x1="${STAR_CARDS.bottom.x + 158}" y1="${STAR_CARDS.bottom.y + 12}" x2="${STAR_CARDS.bottom.x + 158}" y2="${STAR_CARDS.bottom.y + 44}" stroke="#FFD97A" stroke-opacity="0.22" stroke-width="0.6"/>
  <circle cx="${STAR_CARDS.bottom.x + 158}" cy="${STAR_CARDS.bottom.y + 8}" r="1.2" fill="#FFE3A3" fill-opacity="0.8"/>

  <!-- floating sparkles around cards -->
  <path d="M 266 20 l 1.5 3.4 l 3.4 1.5 l -3.4 1.5 l -1.5 3.4 l -1.5 -3.4 l -3.4 -1.5 l 3.4 -1.5 Z" fill="#FFE3A3" fill-opacity="0.8"/>
  <path d="M 584 158 l 1.2 2.8 l 2.8 1.2 l -2.8 1.2 l -1.2 2.8 l -1.2 -2.8 l -2.8 -1.2 l 2.8 -1.2 Z" fill="#FF9BE0" fill-opacity="0.8"/>
  <circle cx="270" cy="246" r="1.4" fill="#9CF7FF" fill-opacity="0.8"/>
  <circle cx="584" cy="246" r="1.4" fill="#FFE3A3" fill-opacity="0.8"/>
  <circle cx="324" cy="14" r="1" fill="#FFFFFF" fill-opacity="0.9"/>
  <circle cx="420" cy="168" r="1" fill="#FFE3A3" fill-opacity="0.9"/>
  </svg>`;
}

// ================================================================ D 霓虹夏日
const SUMMER_CARDS = {
  clock: { x: 22, y: 24, w: 216, h: 110 },
  cpu: { x: 22, y: 144, w: 216, h: 92 },
  gpu: { x: 354, y: 24, w: 216, h: 98 },
  sys: { x: 354, y: 132, w: 216, h: 104 },
};
function buildNeonSummer() {
  const widgets = [];
  const text = (c, x, y, s, col, f = F.cn, b = false) => widgets.push(widget('text', labelProps(c, x, y, s, col, f, b)));
  const data = (src, x, y, s, col, f = F.display, b = false) => widgets.push(widget('data', dataProps(src, x, y, s, col, f, b)));
  const bar = (src, x, y, w, h, sc, ec, maxValue = 100) => widgets.push(widget('bar', barProps(src, x, y, w, h, sc, ec, 'rgba(255,255,255,0.16)', maxValue, 3)));

  const CYAN = '#6AF2FF', PINK = '#FF7AD9', GOLD = '#FFE66D', WHITE = '#FFF8EC';
  // clock card
  text('NEON SUMMER // 199X', 34, 32, 8, CYAN, F.sans);
  data('Time2', 30, 42, 54, WHITE, F.display);
  data('Date', 34, 104, 14, '#FFFFFF', F.num);
  data('Week', 128, 105, 13, GOLD, F.cn, true);

  // CPU card
  text('CPU', 34, 152, 14, CYAN, F.sans, true);
  data('CPU Temperature', 34, 168, 28, '#FFFFFF', F.display);
  text('USE', 122, 170, 8, '#9BE9FF', F.sans);
  data('CPU Usage', 122, 180, 16, CYAN, F.num);
  bar('CPU Usage', 34, 200, 192, 6, '#32F0FF', '#FF3BD4');
  text('功耗', 34, 214, 8, '#9BE9FF', F.cn);
  data('CPU Power', 66, 210, 14, GOLD, F.num);

  // GPU card
  text('GPU', 366, 32, 14, PINK, F.sans, true);
  data('GPU Temperature', 366, 48, 28, '#FFFFFF', F.display);
  text('USE', 456, 50, 8, '#FFA6E8', F.sans);
  data('GPU Usage', 456, 60, 16, PINK, F.num);
  bar('GPU Usage', 366, 82, 192, 6, '#FF4FD8', '#FFE66D');
  text('功耗', 366, 96, 8, '#FFA6E8', F.cn);
  data('GPU Power', 398, 92, 14, CYAN, F.num);

  // system card
  text('内存 MEMORY', 366, 142, 8, CYAN, F.cn);
  data('Memory Usage', 478, 138, 15, '#FFFFFF', F.num);
  bar('Memory Usage', 366, 160, 192, 5, '#32F0FF', '#B18CFF');
  text('水泵/风扇', 366, 174, 8, '#FF9AE4', F.cn);
  data('Pump Speed', 462, 170, 15, '#FFFFFF', F.num);
  bar('Pump Speed', 366, 192, 192, 5, '#FF7AD9', '#FFE66D', 3000);
  text('VHS // SYSTEM CHECK', 366, 212, 7, '#8FD8FF', F.sans);

  return {
    id: 1798373390004, slug: 'neon_summer', name: '霓虹夏日',
    bgSvg: neonSummerBgSvg(), widgets,
    backgroundPath: path.join(APPDATA_THEME, '1798373390004_bg.png'),
  };
}

function neonSummerBgSvg() {
  const horizon = 198;
  let seed = 1999;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let stars = '';
  for (let i = 0; i < 55; i++) {
    const x = (rnd() * 592).toFixed(1), y = (rnd() * 96).toFixed(1);
    stars += `<circle cx="${x}" cy="${y}" r="${(0.25 + rnd() * 0.7).toFixed(2)}" fill="#FFF6E0" fill-opacity="${(0.3 + rnd() * 0.6).toFixed(2)}"/>`;
  }
  // clouds: layered clusters, drawn behind cards
  const cloud = (cx, cy, s, body, hi, sh) => {
    const blobs = [
      [-34, 4, 20], [-14, -6, 24], [10, -2, 22], [30, 5, 18], [4, 8, 26], [-24, 10, 22], [22, 10, 22],
    ];
    let a = '', b = '', c = '';
    for (const [dx, dy, r] of blobs) a += `<circle cx="${(cx + dx * s).toFixed(1)}" cy="${(cy + dy * s).toFixed(1)}" r="${(r * s).toFixed(1)}" fill="${body}"/>`;
    for (const [dx, dy, r] of blobs.slice(0, 5)) c += `<circle cx="${(cx + dx * s).toFixed(1)}" cy="${(cy + (dy - 4) * s).toFixed(1)}" r="${(r * s * 0.78).toFixed(1)}" fill="${hi}" fill-opacity="0.65"/>`;
    for (const [dx, dy, r] of blobs.slice(4)) b += `<circle cx="${(cx + dx * s).toFixed(1)}" cy="${(cy + (dy + 5) * s).toFixed(1)}" r="${(r * s * 0.85).toFixed(1)}" fill="${sh}" fill-opacity="0.5"/>`;
    return a + c + b;
  };
  const cloudsFar = cloud(70, 182, 1.15, '#8C63D8', '#C79AEF', '#5B3FA8') + cloud(505, 178, 1.25, '#8C63D8', '#C79AEF', '#5B3FA8') + cloud(292, 196, 0.95, '#9468DD', '#D0A3F2', '#6344AF');
  const cloudsMid = cloud(24, 192, 0.9, '#F08BCB', '#FFD3EC', '#B45AA8') + cloud(566, 190, 0.95, '#F08BCB', '#FFD3EC', '#B45AA8') + cloud(252, 196, 0.6, '#F5A6D8', '#FFE3F3', '#C06DB2') + cloud(336, 198, 0.72, '#F5A6D8', '#FFE3F3', '#C06DB2');
  const cloudsHi = cloud(120, 198, 0.5, '#FFD1E8', '#FFF1F8', '#F08BCB') + cloud(470, 200, 0.55, '#FFD1E8', '#FFF1F8', '#F08BCB');

  // sun stripes mask
  const sunCx = 296, sunCy = 178, sunR = 52;
  const stripeRects = [
    `<rect x="${sunCx - sunR}" y="${sunCy - 16}" width="${sunR * 2}" height="1.2"/>`,
    `<rect x="${sunCx - sunR}" y="${sunCy - 6}" width="${sunR * 2}" height="1.9"/>`,
    `<rect x="${sunCx - sunR}" y="${sunCy + 5}" width="${sunR * 2}" height="2.7"/>`,
    `<rect x="${sunCx - sunR}" y="${sunCy + 16}" width="${sunR * 2}" height="3.6"/>`,
  ].join('');

  // ocean grid
  let grid = '';
  for (const y of [206, 216, 230, 248, 270, 290]) {
    grid += `<line x1="0" y1="${y}" x2="592" y2="${y}" stroke="#7DF9FF" stroke-opacity="${y < 240 ? 0.18 : 0.26}" stroke-width="0.6"/>`;
  }
  for (let i = -8; i <= 18; i++) {
    const xBottom = 296 + (i - 5) * 70;
    grid += `<line x1="296" y1="${horizon}" x2="${xBottom}" y2="288" stroke="#FF7AD9" stroke-opacity="0.18" stroke-width="0.6"/>`;
  }
  // glints
  let glints = '';
  for (let i = 0; i < 16; i++) {
    const y = horizon + 5 + i * 4.6;
    const w = 34 - i * 1.1 + (i % 3) * 5;
    const x = 296 - w / 2 + (i % 2 ? 3 : -3);
    glints += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(1.2 + (i % 3) * 0.4).toFixed(1)}" rx="0.8" fill="${i % 2 ? '#FFE66D' : '#FF9AD5'}" fill-opacity="${(0.58 - i * 0.025).toFixed(2)}"/>`;
  }
  // palm fronds
  const palm = (flip) => `
    <g transform="${flip ? 'translate(592 288) scale(-1 1)' : 'translate(0 288)'}" fill="#140B3C">
      <path d="M 4 0 C 10 -34, 30 -62, 58 -78 C 42 -56, 30 -30, 26 -2 Z"/>
      <path d="M 20 0 C 34 -30, 62 -50, 96 -56 C 72 -40, 54 -20, 44 0 Z" opacity="0.95"/>
      <path d="M 36 0 C 58 -18, 92 -26, 126 -22 C 98 -14, 72 -4, 56 2 Z" opacity="0.9"/>
      <path d="M 0 0 C 26 -8, 58 -10, 86 -2 C 56 2, 28 6, 6 8 Z" opacity="0.85"/>
    </g>`;

  const cardPad = (r, col) =>
    `<path d="M ${r.x + 4} ${r.y + 10} V ${r.y + 4} H ${r.x + 10}" fill="none" stroke="${col}" stroke-width="1.1" stroke-linecap="round"/>` +
    `<path d="M ${r.x + r.w - 10} ${r.y + r.h - 4} H ${r.x + r.w - 4} V ${r.y + r.h - 10}" fill="none" stroke="${col}" stroke-width="1.1" stroke-linecap="round"/>` +
    `<rect x="${r.x + 12}" y="${r.y - 0.9}" width="34" height="1.8" rx="0.9" fill="${col}"/>`;

  const cards = `
  <rect x="${SUMMER_CARDS.clock.x}" y="${SUMMER_CARDS.clock.y}" width="${SUMMER_CARDS.clock.w}" height="${SUMMER_CARDS.clock.h}" rx="4" fill="rgba(10,10,44,0.58)" stroke="#6AF2FF" stroke-opacity="0.55" stroke-width="0.8"/>
  ${cardPad(SUMMER_CARDS.clock, '#6AF2FF')}
  <rect x="${SUMMER_CARDS.cpu.x}" y="${SUMMER_CARDS.cpu.y}" width="${SUMMER_CARDS.cpu.w}" height="${SUMMER_CARDS.cpu.h}" rx="4" fill="rgba(10,10,44,0.58)" stroke="#6AF2FF" stroke-opacity="0.55" stroke-width="0.8"/>
  ${cardPad(SUMMER_CARDS.cpu, '#6AF2FF')}
  <rect x="${SUMMER_CARDS.gpu.x}" y="${SUMMER_CARDS.gpu.y}" width="${SUMMER_CARDS.gpu.w}" height="${SUMMER_CARDS.gpu.h}" rx="4" fill="rgba(10,10,44,0.58)" stroke="#FF7AD9" stroke-opacity="0.55" stroke-width="0.8"/>
  ${cardPad(SUMMER_CARDS.gpu, '#FF7AD9')}
  <rect x="${SUMMER_CARDS.sys.x}" y="${SUMMER_CARDS.sys.y}" width="${SUMMER_CARDS.sys.w}" height="${SUMMER_CARDS.sys.h}" rx="4" fill="rgba(10,10,44,0.58)" stroke="#FF7AD9" stroke-opacity="0.55" stroke-width="0.8"/>
  ${cardPad(SUMMER_CARDS.sys, '#FF7AD9')}
  <line x1="366" y1="${SUMMER_CARDS.sys.y + 74}" x2="558" y2="${SUMMER_CARDS.sys.y + 74}" stroke="#FF7AD9" stroke-opacity="0.2" stroke-width="0.6"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SCREEN.width}" height="${SCREEN.height}" viewBox="0 0 ${CANVAS.width} ${CANVAS.height}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1B0F52"/><stop offset="0.30" stop-color="#4A228F"/><stop offset="0.55" stop-color="#B23F9E"/><stop offset="0.78" stop-color="#FF7A86"/><stop offset="1" stop-color="#FFC66B"/>
    </linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFF6A8"/><stop offset="0.45" stop-color="#FFB45C"/><stop offset="1" stop-color="#FF4F9A"/>
    </linearGradient>
    <radialGradient id="sunGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFD27A" stop-opacity="0.55"/><stop offset="0.55" stop-color="#FF8A7A" stop-opacity="0.2"/><stop offset="1" stop-color="#FF8A7A" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ocean" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3A2A9E"/><stop offset="0.35" stop-color="#2A55C4"/><stop offset="0.75" stop-color="#1F74D8"/><stop offset="1" stop-color="#19408F"/>
    </linearGradient>
    <linearGradient id="horizonGlow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFE39A" stop-opacity="0.85"/><stop offset="1" stop-color="#FFE39A" stop-opacity="0"/>
    </linearGradient>
    <mask id="sunMask">
      <rect x="${sunCx - sunR}" y="${sunCy - sunR}" width="${sunR * 2}" height="${sunR * 2}" fill="#fff"/>
      <g fill="#000">${stripeRects}</g>
    </mask>
  </defs>
  <rect width="592" height="288" fill="url(#sky)"/>
  ${stars}
  <circle cx="${sunCx}" cy="${sunCy}" r="92" fill="url(#sunGlow)"/>
  <circle cx="${sunCx}" cy="${sunCy}" r="${sunR}" fill="url(#sun)" mask="url(#sunMask)"/>
  ${cloudsFar}
  ${cloudsMid}
  ${cloudsHi}
  <rect x="0" y="${horizon}" width="592" height="${288 - horizon}" fill="url(#ocean)"/>
  <rect x="0" y="${horizon}" width="592" height="8" fill="url(#horizonGlow)"/>
  <line x1="0" y1="${horizon}" x2="592" y2="${horizon}" stroke="#FFE39A" stroke-opacity="0.65" stroke-width="0.7"/>
  ${glints}
  <g>${grid}</g>
  <path d="M 0 236 C 40 230, 90 242, 140 236 C 190 230, 240 244, 296 238 C 352 232, 404 244, 456 238 C 500 234, 548 242, 592 236 L 592 240 C 548 246, 500 240, 456 244 C 404 248, 352 238, 296 244 C 240 250, 190 238, 140 244 C 90 248, 40 238, 0 242 Z" fill="#7DF9FF" fill-opacity="0.18"/>
  ${palm(false)}
  ${palm(true)}
  ${cards}
  </svg>`;
}

// ================================================================ main build
async function main() {
  const builders = [buildWisteria, buildMaid, buildStarlight, buildNeonSummer];
  const manifest = [];
  for (const build of builders) {
    const t = build();
    const meta = { id: t.id, name: t.name, slug: t.slug };
    // background
    let bgPath = null;
    let bgPng = null;
    if (t.bgSvg) {
      fs.writeFileSync(path.join(OUT_DIR, `bg_${t.slug}.svg`), t.bgSvg);
      bgPng = await sharp(Buffer.from(t.bgSvg)).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
      fs.writeFileSync(path.join(OUT_DIR, `bg_${t.slug}.png`), bgPng);
      bgPath = t.backgroundPath;
    } else {
      bgPath = t.background.path;
    }
    // OSD preview PNG (592x288 transparent)
    const prevSvg = previewSvg(t.widgets, CANVAS.width, CANVAS.height);
    fs.writeFileSync(path.join(OUT_DIR, `osd_${t.slug}.svg`), prevSvg);
    const osdPng = await sharp(Buffer.from(prevSvg)).png({ compressionLevel: 9 }).toBuffer();
    fs.writeFileSync(path.join(OUT_DIR, `osd_${t.slug}.png`), osdPng);
    // mock full image for QA
    const prevHi = await sharp(Buffer.from(previewSvg(t.widgets, SCREEN.width, SCREEN.height))).png().toBuffer();
    const mockBase = t.mockBg || path.join(OUT_DIR, `bg_${t.slug}.png`);
    let mockLen = 0;
    if (fs.existsSync(mockBase)) {
      const mock = await sharp(mockBase).resize(SCREEN.width, SCREEN.height).composite([{ input: prevHi }]).png({ compressionLevel: 9 }).toBuffer();
      fs.writeFileSync(path.join(OUT_DIR, `mock_${t.slug}.png`), mock);
      mockLen = mock.length;
    } else {
      console.log(`  (跳过 ${t.slug} 的 mock 合成：缺少参考背景 ${mockBase})`);
    }

    const theme = {
      id: t.id,
      osd: { widget: t.widgets, path: '', pathData: `data:image/png;base64,${osdPng.toString('base64')}` },
      background: t.bgSvg ? { type: 'PNG', path: bgPath, pathData: '', cropSetting: { naturalWidth: 0, naturalHeight: 0, cropX: 0, cropY: 0, cropWidth: 0, cropHeight: 0 } } : t.background,
      ratio: SCREEN.ratio,
      name: t.name,
      width: String(SCREEN.width),
      height: String(SCREEN.height),
    };
    fs.writeFileSync(path.join(OUT_DIR, `theme_${t.slug}.json`), JSON.stringify(theme, null, 2));
    manifest.push({ ...meta, background: theme.background.path, backgroundType: theme.background.type, widgets: t.widgets.length, bgOut: t.bgSvg ? path.join(OUT_DIR, `bg_${t.slug}.png`) : null });
    console.log(`${t.name} (#${t.id}): ${t.widgets.length} widgets, bg=${theme.background.type}, osd=${(osdPng.length/1024).toFixed(1)}KB, mock=${(mockLen/1024).toFixed(1)}KB`);
  }
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
