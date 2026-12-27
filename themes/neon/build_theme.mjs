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
const THEME_ID = 1798344381872; // 赛博霓虹主题 id（与 themes/neon/theme.json 一致）
const THEME_NAME = '赛博霓虹';
const NOW = Date.now();
const CANVAS = { width: 592, height: 288 };
const SCREEN = { width: 1480, height: 720, ratio: '37:18' };

const C = {
  cyan: '#00E5FF',
  cyanSoft: '#5AD7FF',
  cyanLight: '#E9FCFF',
  blue: '#B8C7FF',
  magenta: '#FF4FD8',
  pink: '#FF6AD5',
  pinkSoft: '#FF9AE4',
  violet: '#B14BFF',
  mint: '#7CFFD4',
  amber: '#FFC24D',
  yellow: '#FFE66D',
  muted: '#5B7BA8',
  label: '#6E8FBF',
  dim: '#8A6AA8',
  barBg: '#15264A',
  barBgGpu: '#2A1840',
};

const F = {
  display: 'Bahnschrift SemiBold Condensed',
  num: 'Bahnschrift SemiBold',
  sans: 'Bahnschrift',
  cn: 'Microsoft YaHei UI',
};

// ---------------------------------------------------------------- theme model
function extent() {
  return { max: { x: CANVAS.width, y: CANVAS.height }, min: { x: 0, y: 0 } };
}
function baseProps() {
  return {
    coordBoundary: extent(),
    screenStatus: 'butt',
    canvasProperties: { ...CANVAS },
    enableMove: false,
    createTime: NOW,
  };
}
function widget(type, property) {
  return {
    id: crypto.randomUUID(),
    type,
    layerIndex: 0,
    widgetContent: '',
    property: [{ ...baseProps(), ...property }],
  };
}
function labelProps(content, x, y, fontSize, color, fontFamily = F.sans, bold = false) {
  return {
    controlName: '',
    content,
    x, y,
    fontFamily,
    fontSize,
    textColor: color,
    italic: false,
    writeMode: 'horizontal-tb',
    bold,
    underline: false,
    rotate: 0,
    type: 0,
  };
}
function dataProps(source, x, y, fontSize, color, fontFamily = F.sans, bold = false) {
  return {
    controlName: '',
    source,
    x, y,
    fontFamily,
    opacity: 1,
    fontSize,
    textColor: color,
    writeMode: 'horizontal-tb',
    italic: false,
    bold,
    underline: false,
    rotate: 0,
    type: 1,
    valueChangeType: 'none',
    time: NOW,
  };
}
function arcProps(source, x, y, opt) {
  return {
    controlName: '',
    source,
    x, y,
    sizeWidth: 2 * (opt.radius + opt.width),
    sizeHeight: 2 * (opt.radius + opt.width),
    radius: opt.radius,
    width: opt.width,
    angleStart: 0,
    angleEnd: 360,
    minValue: 0,
    maxValue: opt.maxValue ?? 100,
    startColor: opt.startColor,
    endColor: opt.endColor,
    bgColor: opt.bgColor,
    type: 2,
    cornerRadius: false,
    valueChangeType: 'none',
    time: NOW,
  };
}
function barProps(source, x, y, width, height, startColor, endColor, bgColor, maxValue = 100, cornerRadius = 3) {
  return {
    controlName: '',
    source,
    x, y,
    cornerRadius,
    width, height,
    startColor, endColor, bgColor,
    rotate: 0,
    minValue: 0,
    maxValue,
    type: 3,
    italicAngle: 0,
    valueChangeType: 'none',
    time: NOW,
  };
}
function chartProps(source, x, y, width, height, lineColor, maxValue = 100) {
  return {
    controlName: '',
    source,
    x, y,
    width, height,
    lineColor,
    rotate: 0,
    chartType: 'line',
    maxTickCount: 20,
    lineWidth: 1,
    maxValue,
    showGrid: true,
    type: 4,
    valueChangeType: 'none',
    time: NOW,
  };
}

// ------------------------------------------------------------ widget definitions
const widgets = [];
const addText = (content, x, y, size, color, font = F.sans, bold = false) =>
  widgets.push(widget('text', labelProps(content, x, y, size, color, font, bold)));
const addData = (source, x, y, size, color, font = F.sans, bold = false) =>
  widgets.push(widget('data', dataProps(source, x, y, size, color, font, bold)));
const addArc = (source, x, y, opt) => widgets.push(widget('arc', arcProps(source, x, y, opt)));
const addBar = (source, x, y, w, h, sc, ec, bg) => widgets.push(widget('bar', barProps(source, x, y, w, h, sc, ec, bg)));
const addChart = (source, x, y, w, h, color) => widgets.push(widget('chart', chartProps(source, x, y, w, h, color)));

// top strip
addText('AIGO // NEON DECK', 12, 8, 8, C.label, F.sans);
addText('TELEMETRY ONLINE', 500, 8, 8, C.mint, F.sans);

// left panel: clock + system
addText('LOCAL TIME', 22, 36, 8, C.cyanSoft, F.sans);
addData('Time2', 20, 48, 50, C.cyanLight, F.display);
addData('Date', 22, 108, 16, '#FFFFFF', F.num);
addData('Week', 130, 110, 14, C.pink, F.cn, true);

addText('内存 MEMORY', 22, 146, 8, C.cyanSoft, F.cn);
addData('Memory Usage', 140, 142, 14, C.mint, F.num);
addBar('Memory Usage', 22, 160, 118, 5, C.cyan, C.mint, C.barBg);

addText('存储 STORAGE', 22, 178, 8, C.cyanSoft, F.cn);
addData('Main HardDisk Usage', 132, 174, 14, C.pinkSoft, F.num);
addBar('Main HardDisk Usage', 22, 192, 118, 5, C.violet, C.magenta, C.barBg);

addText('下载 DOWN', 22, 216, 8, C.cyanSoft, F.cn);
addData('Download Speed', 22, 228, 15, C.cyanLight, F.sans);
addText('上传 UP', 104, 216, 8, C.cyanSoft, F.cn);
addData('Upload Speed', 104, 228, 15, C.cyanLight, F.sans);

addText('音量 VOL', 22, 248, 8, C.cyanSoft, F.cn);
addData('Volume', 22, 257, 15, C.yellow, F.num);
addText('硬盘温度 DISK', 100, 248, 8, C.cyanSoft, F.cn);
addData('Disk Temperature', 100, 257, 15, C.amber, F.num);

// CPU panel
addText('CPU', 210, 34, 16, C.cyan, F.sans, true);
addText('PROCESSOR', 326, 39, 8, C.muted, F.sans);
addArc('CPU Temperature', 210, 58, { radius: 30, width: 5, startColor: C.cyan, endColor: C.violet, bgColor: C.barBg });
addData('CPU Temperature', 221, 82, 21, C.cyanLight, F.num);

addText('USAGE', 292, 60, 8, C.cyanSoft, F.sans);
addData('CPU Usage', 292, 70, 26, C.cyan, F.display);
addBar('CPU Usage', 292, 102, 88, 6, C.cyan, C.magenta, C.barBg);
addText('FREQ', 292, 116, 8, C.cyanSoft, F.sans);
addData('CPU Frequency', 292, 126, 15, C.blue, F.sans);

addText('功耗 POWER', 210, 160, 8, C.cyanSoft, F.cn);
addData('CPU Power', 210, 170, 22, C.pink, F.display);
addText('水泵/风扇 PUMP', 300, 160, 8, C.cyanSoft, F.cn);
addData('Pump Speed', 300, 170, 16, C.blue, F.sans);

addText('历史负载 LOAD', 210, 195, 8, C.muted, F.cn);
addChart('CPU Usage', 210, 208, 172, 54, 'rgba(0,229,255,0.95)');

// GPU panel
addText('GPU', 412, 34, 16, C.magenta, F.sans, true);
addText('GRAPHICS', 524, 39, 8, C.dim, F.sans);
addArc('GPU Temperature', 410, 58, { radius: 30, width: 5, startColor: C.magenta, endColor: C.amber, bgColor: C.barBgGpu });
addData('GPU Temperature', 421, 82, 21, C.cyanLight, F.num);

addText('USAGE', 490, 60, 8, C.pink, F.sans);
addData('GPU Usage', 490, 70, 26, C.magenta, F.display);
addBar('GPU Usage', 490, 102, 78, 6, C.magenta, C.amber, C.barBgGpu);
addText('FREQ', 490, 116, 8, C.pink, F.sans);
addData('GPU Frequency', 490, 126, 15, C.blue, F.sans);

addText('功耗 POWER', 410, 160, 8, C.pink, F.cn);
addData('GPU Power', 410, 170, 22, C.mint, F.display);
addText('风扇 FAN', 498, 160, 8, C.pink, F.cn);
addData('GPU Fan Speed', 498, 170, 16, C.blue, F.sans);

addText('历史负载 LOAD', 410, 195, 8, C.dim, F.cn);
addChart('GPU Usage', 410, 208, 160, 54, 'rgba(255,79,216,0.95)');

// --------------------------------------------------------------- background SVG
function ticks(cx, cy, r1, r2, color, opacity, n = 48) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const long = i % 4 === 0;
    const inner = long ? r1 - 3 : r1;
    out += `<line x1="${(cx + Math.cos(a) * inner).toFixed(2)}" y1="${(cy + Math.sin(a) * inner).toFixed(2)}" x2="${(cx + Math.cos(a) * r2).toFixed(2)}" y2="${(cy + Math.sin(a) * r2).toFixed(2)}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${long ? 1 : 0.6}" stroke-linecap="round"/>`;
  }
  return out;
}
function bracket(x, y, dx, dy, color, len = 10) {
  return `<path d="M ${x + dx * len} ${y} H ${x} V ${y + dy * len}" fill="none" stroke="${color}" stroke-width="1.2" stroke-linecap="round"/>`;
}

function backgroundSvg() {
  const panels = [
    { x: 10, y: 26, w: 180, h: 248, accent: C.cyan, accent2: C.magenta },
    { x: 198, y: 26, w: 194, h: 248, accent: C.cyan, accent2: C.violet },
    { x: 400, y: 26, w: 182, h: 248, accent: C.magenta, accent2: C.amber },
  ];
  let p = '';
  for (const q of panels) {
    p += `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" rx="5" fill="url(#panel)" stroke="#1E4A7A" stroke-opacity="0.75" stroke-width="0.7"/>`;
    // top accent segment
    p += `<rect x="${q.x + 12}" y="${q.y - 0.7}" width="46" height="1.6" rx="0.8" fill="${q.accent}"/>`;
    p += `<rect x="${q.x + 60}" y="${q.y - 0.5}" width="14" height="1.2" rx="0.6" fill="${q.accent}" opacity="0.35"/>`;
    // corner brackets
    p += bracket(q.x + 5, q.y + 5, 1, 1, q.accent, 11);
    p += `<path d="M ${q.x + q.w - 16} ${q.y + q.h - 5} H ${q.x + q.w - 5} V ${q.y + q.h - 16}" fill="none" stroke="${q.accent2}" stroke-width="1.2" stroke-linecap="round"/>`;
  }
  // dividers
  const div = (x1, x2, y, color) =>
    `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-opacity="0.22" stroke-width="0.6"/>` +
    `<line x1="${x1}" y1="${y}" x2="${x1 + 18}" y2="${y}" stroke="${color}" stroke-opacity="0.9" stroke-width="1.2" stroke-linecap="round"/>` +
    `<circle cx="${x2}" cy="${y}" r="1.2" fill="${color}" fill-opacity="0.7"/>`;
  p += div(22, 180, 136, C.cyanSoft);
  p += div(22, 180, 208, C.cyanSoft);
  p += div(210, 382, 152, C.cyanSoft);
  p += div(412, 572, 152, C.pink);

  // chart frames
  p += `<rect x="207" y="205" width="176" height="61" rx="3" fill="rgba(2,6,18,0.55)" stroke="${C.cyan}" stroke-opacity="0.18" stroke-width="0.6"/>`;
  p += `<rect x="407" y="205" width="166" height="61" rx="3" fill="rgba(2,6,18,0.55)" stroke="${C.magenta}" stroke-opacity="0.18" stroke-width="0.6"/>`;
  // chart corner ticks
  p += `<path d="M 209 211 V 207 H 213" fill="none" stroke="${C.cyan}" stroke-opacity="0.6" stroke-width="0.8"/>`;
  p += `<path d="M 381 260 V 264 H 377" fill="none" stroke="${C.cyan}" stroke-opacity="0.6" stroke-width="0.8"/>`;
  p += `<path d="M 409 211 V 207 H 413" fill="none" stroke="${C.magenta}" stroke-opacity="0.6" stroke-width="0.8"/>`;
  p += `<path d="M 571 260 V 264 H 567" fill="none" stroke="${C.magenta}" stroke-opacity="0.6" stroke-width="0.8"/>`;

  // arc decorative rings / ticks (centers match arc widgets 210+35,58+35 and 410+35,58+35)
  p += `<circle cx="245" cy="93" r="36.5" fill="none" stroke="${C.cyan}" stroke-opacity="0.16" stroke-width="0.6"/>`;
  p += ticks(245, 93, 38, 42, C.cyan, 0.45, 48);
  p += `<circle cx="245" cy="93" r="16" fill="none" stroke="${C.cyan}" stroke-opacity="0.10" stroke-width="0.6"/>`;
  p += `<circle cx="445" cy="93" r="36.5" fill="none" stroke="${C.magenta}" stroke-opacity="0.16" stroke-width="0.6"/>`;
  p += ticks(445, 93, 38, 42, C.magenta, 0.45, 48);
  p += `<circle cx="445" cy="93" r="16" fill="none" stroke="${C.magenta}" stroke-opacity="0.10" stroke-width="0.6"/>`;

  // left panel decorations: faint concentric arcs behind clock, diagonal accent
  p += `<circle cx="162" cy="64" r="30" fill="none" stroke="${C.cyan}" stroke-opacity="0.10" stroke-width="0.8"/>`;
  p += `<circle cx="162" cy="64" r="22" fill="none" stroke="${C.cyan}" stroke-opacity="0.08" stroke-width="0.6"/>`;
  p += `<circle cx="162" cy="64" r="2" fill="${C.cyan}" fill-opacity="0.5"/>`;
  p += `<path d="M 170 262 L 180 252 L 180 262 Z" fill="${C.magenta}" fill-opacity="0.5"/>`;
  p += `<path d="M 160 262 L 180 242 L 180 246 L 164 262 Z" fill="${C.cyan}" fill-opacity="0.35"/>`;

  // header mini icons
  p += `<g stroke="${C.cyan}" stroke-opacity="0.75" stroke-width="0.9" fill="none"><rect x="371" y="34" width="5" height="5" rx="0.8"/><path d="M 373.5 32 V 34 M 373.5 39 V 41 M 369 36.5 H 371 M 376 36.5 H 378"/><rect x="377" y="41" width="3" height="3" rx="0.5"/></g>`;
  p += `<g stroke="${C.magenta}" stroke-opacity="0.75" stroke-width="0.9" fill="none"><path d="M 566 42 L 570 34 L 574 42 Z"/><circle cx="570" cy="39.5" r="1.1" fill="${C.magenta}" stroke="none"/></g>`;

  // top / bottom decorative lines
  p += `<line x1="10" y1="22" x2="582" y2="22" stroke="url(#topline)" stroke-width="0.7"/>`;
  p += `<rect x="10" y="21" width="3" height="2" fill="${C.cyan}"/><rect x="579" y="21" width="3" height="2" fill="${C.magenta}"/>`;
  p += `<line x1="10" y1="281" x2="582" y2="281" stroke="${C.cyan}" stroke-opacity="0.16" stroke-width="0.6"/>`;
  p += `<rect x="10" y="280.2" width="24" height="1.6" fill="${C.cyan}" fill-opacity="0.7"/>`;
  p += `<rect x="558" y="280.2" width="24" height="1.6" fill="${C.magenta}" fill-opacity="0.7"/>`;
  p += `<rect x="290" y="279" width="12" height="4" fill="${C.violet}" fill-opacity="0.55"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SCREEN.width}" height="${SCREEN.height}" viewBox="0 0 ${CANVAS.width} ${CANVAS.height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#050816"/>
      <stop offset="0.48" stop-color="#081024"/>
      <stop offset="1" stop-color="#0C0820"/>
    </linearGradient>
    <radialGradient id="glowC" cx="0.14" cy="0.2" r="0.55">
      <stop offset="0" stop-color="#00D9FF" stop-opacity="0.26"/>
      <stop offset="0.55" stop-color="#0066FF" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#0066FF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowM" cx="0.86" cy="0.72" r="0.55">
      <stop offset="0" stop-color="#FF2BD6" stop-opacity="0.26"/>
      <stop offset="0.55" stop-color="#8B2BFF" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#8B2BFF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowV" cx="0.5" cy="1.08" r="0.55">
      <stop offset="0" stop-color="#6A3BFF" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#6A3BFF" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="panel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0B1734" stop-opacity="0.86"/>
      <stop offset="0.5" stop-color="#081226" stop-opacity="0.82"/>
      <stop offset="1" stop-color="#060B1C" stop-opacity="0.88"/>
    </linearGradient>
    <linearGradient id="topline" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#00E5FF" stop-opacity="0.75"/>
      <stop offset="0.5" stop-color="#8B5CFF" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#FF3BD4" stop-opacity="0.75"/>
    </linearGradient>
    <pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse">
      <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#5AA0FF" stroke-opacity="0.06" stroke-width="0.4"/>
    </pattern>
    <linearGradient id="scan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.035"/>
      <stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0.03"/>
    </linearGradient>
  </defs>
  <rect width="${CANVAS.width}" height="${CANVAS.height}" fill="url(#bg)"/>
  <rect width="${CANVAS.width}" height="${CANVAS.height}" fill="url(#grid)"/>
  <rect width="${CANVAS.width}" height="${CANVAS.height}" fill="url(#glowC)"/>
  <rect width="${CANVAS.width}" height="${CANVAS.height}" fill="url(#glowM)"/>
  <rect width="${CANVAS.width}" height="${CANVAS.height}" fill="url(#glowV)"/>
  <rect width="${CANVAS.width}" height="120" y="0" fill="url(#scan)"/>
  <g>${p}</g>
  </svg>`;
}

// ------------------------------------------------------------- OSD preview SVG
const SAMPLE = {
  'Time2': '14:28',
  'Date': '2026-12-27',
  'Week': '星期日',
  'Memory Usage': '63%',
  'Main HardDisk Usage': '42%',
  'Download Speed': '1.6MB/s',
  'Upload Speed': '128KB/s',
  'Volume': '100%',
  'Disk Temperature': '38℃',
  'CPU Temperature': '45℃',
  'CPU Usage': '12%',
  'CPU Frequency': '3990MHz',
  'CPU Power': '56W',
  'Pump Speed': '780RPM',
  'GPU Temperature': '52℃',
  'GPU Usage': '34%',
  'GPU Frequency': '2400MHz',
  'GPU Power': '118W',
  'GPU Fan Speed': '0RPM',
};
const SAMPLE_NUM = {
  'Memory Usage': 63,
  'Main HardDisk Usage': 42,
  'CPU Temperature': 45,
  'CPU Usage': 12,
  'GPU Temperature': 52,
  'GPU Usage': 34,
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function previewInner() {
  let out = '';
  const defs = [];
  let defId = 0;
  for (const w of widgets) {
    const p = w.property[0];
    if (w.type === 'text' || w.type === 'data') {
      const content = w.type === 'text' ? p.content : (SAMPLE[p.source] ?? '—');
      const weight = p.bold ? '800' : '500';
      const italic = p.italic ? 'italic' : 'normal';
      const baseline = p.y + p.fontSize * 0.84;
      out += `<text x="${p.x}" y="${baseline.toFixed(2)}" font-family="${esc(p.fontFamily)}" font-size="${p.fontSize}" font-weight="${weight}" font-style="${italic}" fill="${p.textColor}" xml:space="preserve">${esc(content)}</text>`;
    } else if (w.type === 'bar') {
      const id = `bg${defId++}`;
      defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.startColor}"/><stop offset="1" stop-color="${p.endColor}"/></linearGradient>`);
      const pct = Math.max(0, Math.min(1, (SAMPLE_NUM[p.source] ?? 50) / p.maxValue));
      out += `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="${p.cornerRadius}" fill="${p.bgColor}"/>`;
      out += `<rect x="${p.x}" y="${p.y}" width="${(p.width * pct).toFixed(2)}" height="${p.height}" rx="${p.cornerRadius}" fill="url(#${id})"/>`;
    } else if (w.type === 'arc') {
      const id = `ag${defId++}`;
      const cx = p.x + p.radius + p.width;
      const cy = p.y + p.radius + p.width;
      const r = p.radius;
      const pct = Math.max(0, Math.min(1, (SAMPLE_NUM[p.source] ?? 50) / p.maxValue));
      defs.push(`<linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${p.startColor}"/><stop offset="1" stop-color="${p.endColor}"/></linearGradient>`);
      out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.bgColor}" stroke-width="${p.width}"/>`;
      // value arc starts at bottom (6 o'clock), clockwise
      const a0 = Math.PI / 2;
      const a1 = a0 + Math.PI * 2 * pct;
      if (pct > 0) {
        const x0 = cx + Math.cos(a0) * r;
        const y0 = cy + Math.sin(a0) * r;
        const x1 = cx + Math.cos(a1) * r;
        const y1 = cy + Math.sin(a1) * r;
        const large = pct > 0.5 ? 1 : 0;
        out += `<path d="M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}" fill="none" stroke="url(#${id})" stroke-width="${p.width}" stroke-linecap="butt"/>`;
      }
    } else if (w.type === 'chart') {
      // faint grid already in background; draw mock sparkline
      const pts = [];
      const n = 20;
      let seed = p.source === 'CPU Usage' ? 12 : 34;
      for (let i = 0; i <= n; i++) {
        seed = 50 + 18 * Math.sin(i * 0.9 + (p.source === 'CPU Usage' ? 0 : 2.1)) + 10 * Math.sin(i * 2.3);
        const v = Math.max(2, Math.min(98, seed));
        const x = p.x + (p.width * i) / n;
        const y = p.y + p.height - (p.height * v) / p.maxValue;
        pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
      }
      // grid lines
      for (let g = 1; g < 4; g++) {
        const y = p.y + (p.height * g) / 4;
        out += `<line x1="${p.x}" y1="${y.toFixed(2)}" x2="${p.x + p.width}" y2="${y.toFixed(2)}" stroke="rgba(255,255,255,0.10)" stroke-width="0.5"/>`;
      }
      out += `<polyline points="${pts.join(' ')}" fill="none" stroke="${p.lineColor}" stroke-width="${p.lineWidth + 0.4}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
  }
  return { defs: defs.join(''), body: out };
}

function previewSvg(width, height) {
  const { defs, body } = previewInner();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${CANVAS.width} ${CANVAS.height}">
  <defs>${defs}</defs>
  ${body}
  </svg>`;
}

// ------------------------------------------------------------------ generation
async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const bgSvg = backgroundSvg();
  fs.writeFileSync(path.join(OUT_DIR, 'bg.svg'), bgSvg);
  const prevSvg592 = previewSvg(CANVAS.width, CANVAS.height);
  fs.writeFileSync(path.join(OUT_DIR, 'osd_preview.svg'), prevSvg592);

  const bgPng = await sharp(Buffer.from(bgSvg)).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
  fs.writeFileSync(path.join(OUT_DIR, 'bg_neon.png'), bgPng);

  const osdPng = await sharp(Buffer.from(prevSvg592)).png({ compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(path.join(OUT_DIR, 'osd_neon.png'), osdPng);

  const prevHi = await sharp(Buffer.from(previewSvg(SCREEN.width, SCREEN.height))).png().toBuffer();
  const mock = await sharp(bgPng).composite([{ input: prevHi }]).png({ compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(path.join(OUT_DIR, 'mock_full.png'), mock);

  // theme config file to hand to themeConfigAdd
  const theme = {
    id: THEME_ID,
    osd: {
      widget: widgets,
      path: '',
      pathData: `data:image/png;base64,${osdPng.toString('base64')}`,
    },
    background: {
      type: 'PNG',
      path: path.join(process.env.APPDATA, 'aigo', 'media', 'theme', `${THEME_ID}_bg.png`),
      pathData: '',
      cropSetting: { naturalWidth: 0, naturalHeight: 0, cropX: 0, cropY: 0, cropWidth: 0, cropHeight: 0 },
    },
    ratio: SCREEN.ratio,
    name: THEME_NAME,
    width: String(SCREEN.width),
    height: String(SCREEN.height),
  };
  fs.writeFileSync(path.join(OUT_DIR, 'theme.json'), JSON.stringify(theme, null, 2));
  console.log('widgets:', widgets.length, '| bg:', (bgPng.length / 1024).toFixed(1) + 'KB', '| osd:', (osdPng.length / 1024).toFixed(1) + 'KB', '| mock:', (mock.length / 1024).toFixed(1) + 'KB');
  const counts = {};
  for (const w of widgets) counts[w.type] = (counts[w.type] || 0) + 1;
  console.log('widget types:', counts);
  console.log('bg path:', theme.background.path);
}
main().catch((e) => { console.error(e); process.exit(1); });
