import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join("/tmp/iconrender/package.json"));
const sharp = require("sharp");
const { GIFEncoder, nearestColorIndex } = require("gifenc");

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "assets", "icons");
fs.mkdirSync(out, { recursive: true });

const plate = `
  <defs>
    <linearGradient id="plate" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#32291a"/>
      <stop offset="0.45" stop-color="#1a1611"/>
      <stop offset="1" stop-color="#0d0b09"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6e2a8"/>
      <stop offset="0.45" stop-color="#e0b33a"/>
      <stop offset="1" stop-color="#a97822"/>
    </linearGradient>
    <linearGradient id="blue" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8ec2ff"/>
      <stop offset="0.42" stop-color="#3c7dff"/>
      <stop offset="1" stop-color="#17408f"/>
    </linearGradient>
    <linearGradient id="green" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d7f0c4"/>
      <stop offset="1" stop-color="#6ea35a"/>
    </linearGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.72"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="clip"><rect x="7" y="7" width="114" height="114" rx="34"/></clipPath>
  </defs>
  <rect x="7" y="7" width="114" height="114" rx="34" fill="url(#plate)" stroke="#e0b33a" stroke-width="3"/>
  <rect x="14" y="14" width="100" height="100" rx="28" fill="none" stroke="#f6e2a8" stroke-opacity="0.22" stroke-width="1.5"/>
`;

function svg(body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
${body}
</svg>`;
}

function icon(symbol) {
  return svg(`${plate}${symbol}`);
}

const valorantPlate = `
  <path d="M22 6h100v100L106 122H6V22z" fill="#0F1923"/>
  <path d="M22 6h100v100L106 122H6V22z" fill="none" stroke="#FF4655" stroke-width="4"/>
`;

function valorantIcon(symbol) {
  return svg(`${valorantPlate}${symbol}`);
}

const icons = {
  ticket: icon(`
    <rect x="30" y="46" width="68" height="36" rx="7" fill="url(#gold)"/>
    <circle cx="30" cy="64" r="7" fill="#14110d"/>
    <circle cx="98" cy="64" r="7" fill="#14110d"/>
    <line x1="64" y1="52" x2="64" y2="76" stroke="#14110d" stroke-width="2" stroke-dasharray="3 3"/>
  `),
  rank: icon(`
    <path d="M48 38h32v6c0 12-6 20-16 22-10-2-16-10-16-22z" fill="url(#gold)"/>
    <path d="M48 44h-10c1 12 8 16 14 16" fill="none" stroke="url(#gold)" stroke-width="5" stroke-linecap="round"/>
    <path d="M80 44h10c-1 12-8 16-14 16" fill="none" stroke="url(#gold)" stroke-width="5" stroke-linecap="round"/>
    <rect x="60" y="68" width="8" height="10" rx="2" fill="url(#gold)"/>
    <rect x="48" y="78" width="32" height="7" rx="3" fill="url(#gold)"/>
  `),
  shield: icon(`
    <path d="M64 32l28 10v20c0 16-12 28-28 34-16-6-28-18-28-34V42z" fill="url(#gold)"/>
    <path d="M52 64l8 8 18-20" fill="none" stroke="#14110d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  badge: icon(`
    <path d="M48 70l-10 24 16-8 10 10 10-10 16 8-10-24" fill="url(#gold)"/>
    <circle cx="64" cy="54" r="20" fill="url(#gold)"/>
    <circle cx="64" cy="54" r="11" fill="#14110d"/>
    <path d="M64 46l2.2 4.6 5 .6-3.7 3.4.9 4.9L64 57.2 59.6 59.5l.9-4.9-3.7-3.4 5-.6z" fill="url(#gold)"/>
  `),
  info: icon(`
    <circle cx="64" cy="64" r="26" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <circle cx="64" cy="50" r="4" fill="url(#gold)"/>
    <rect x="60" y="58" width="8" height="24" rx="4" fill="url(#gold)"/>
  `),
  claim: icon(`
    <rect x="40" y="32" width="6" height="64" rx="3" fill="url(#gold)"/>
    <path d="M46 36h42l-10 14 10 14H46z" fill="url(#gold)"/>
  `),
  lock: icon(`
    <path d="M48 58V48a16 16 0 0 1 32 0v10" fill="none" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
    <rect x="42" y="58" width="44" height="34" rx="8" fill="url(#gold)"/>
    <circle cx="64" cy="73" r="4" fill="#14110d"/>
    <rect x="62" y="73" width="4" height="8" rx="2" fill="#14110d"/>
  `),
  add: icon(`
    <circle cx="52" cy="46" r="12" fill="url(#gold)"/>
    <path d="M30 86c2-16 12-24 22-24s20 8 22 24" fill="url(#gold)"/>
    <circle cx="88" cy="80" r="14" fill="#14110d" stroke="#e0b33a" stroke-width="3"/>
    <path d="M88 73v14M81 80h14" stroke="#f6e2a8" stroke-width="3" stroke-linecap="round"/>
  `),
  remove: icon(`
    <circle cx="52" cy="46" r="12" fill="url(#gold)"/>
    <path d="M30 86c2-16 12-24 22-24s20 8 22 24" fill="url(#gold)"/>
    <circle cx="88" cy="80" r="14" fill="#14110d" stroke="#e0b33a" stroke-width="3"/>
    <path d="M81 80h14" stroke="#f6e2a8" stroke-width="3" stroke-linecap="round"/>
  `),
  transcript: icon(`
    <path d="M40 32h34l16 16v44a6 6 0 0 1-6 6H40a6 6 0 0 1-6-6V38a6 6 0 0 1 6-6z" fill="url(#gold)"/>
    <path d="M74 32v16h16" fill="#14110d"/>
    <rect x="44" y="60" width="40" height="4" rx="2" fill="#14110d"/>
    <rect x="44" y="70" width="30" height="4" rx="2" fill="#14110d"/>
    <rect x="44" y="80" width="34" height="4" rx="2" fill="#14110d"/>
  `),
  star: icon(`
    <path d="M64 30l8.2 18.4 20 .2-15.2 12.6 5 19.2L64 70.8 45.9 80.4l5-19.2L35.8 48.6l20-.2z" fill="url(#gold)"/>
  `),
  error: icon(`
    <circle cx="64" cy="64" r="28" fill="#c4473a"/>
    <path d="M52 52l24 24M76 52L52 76" stroke="#fff6ea" stroke-width="6" stroke-linecap="round"/>
  `),
  warn: icon(`
    <path d="M64 30l34 62H30z" fill="url(#gold)"/>
    <rect x="60" y="52" width="8" height="22" rx="3" fill="#14110d"/>
    <circle cx="64" cy="82" r="4" fill="#14110d"/>
  `),
  camera: icon(`
    <rect x="46" y="40" width="22" height="8" rx="3" fill="url(#gold)"/>
    <rect x="26" y="48" width="76" height="44" rx="10" fill="url(#gold)"/>
    <circle cx="64" cy="70" r="14" fill="#14110d"/>
    <circle cx="64" cy="70" r="7" fill="url(#gold)"/>
  `),
  screen: icon(`
    <rect x="28" y="34" width="72" height="48" rx="8" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <rect x="58" y="82" width="12" height="8" fill="url(#gold)"/>
    <rect x="46" y="90" width="36" height="6" rx="3" fill="url(#gold)"/>
  `),
  voice: icon(`
    <rect x="52" y="32" width="24" height="40" rx="12" fill="url(#gold)"/>
    <path d="M40 58a24 24 0 0 0 48 0" fill="none" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
    <path d="M64 82v12" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
    <path d="M50 96h28" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
  `),
  trash: icon(`
    <path d="M46 40h36" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
    <path d="M56 40V34h16v6" fill="none" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
    <path d="M42 48h44l-4 46H46z" fill="url(#gold)"/>
    <path d="M56 58v24M72 58v24" stroke="#14110d" stroke-width="4" stroke-linecap="round"/>
  `),
  x: valorantIcon(`
    <path d="M42 42l44 44M86 42L42 86" stroke="#ECE8E1" stroke-width="10" stroke-linecap="square"/>
  `),
  youtube: valorantIcon(`
    <path d="M34 48h60l8 8v24l-8 8H34l-8-8V56z" fill="#FF4655"/>
    <path d="M56 60l22 10-22 10z" fill="#ECE8E1"/>
  `),
  web: valorantIcon(`
    <circle cx="64" cy="64" r="24" fill="none" stroke="#ECE8E1" stroke-width="5"/>
    <ellipse cx="64" cy="64" rx="10" ry="24" fill="none" stroke="#FF4655" stroke-width="4"/>
    <path d="M40 64h48" stroke="#ECE8E1" stroke-width="4"/>
  `)
};

function verifiedFrame(t) {
  const x = -36 + t * 170;
  const pulse = 0.35 + Math.sin(t * Math.PI * 2) * 0.25;
  return svg(`
    <defs>
      <linearGradient id="blue" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#9fd0ff"/>
        <stop offset="0.4" stop-color="#3d82ff"/>
        <stop offset="1" stop-color="#14398a"/>
      </linearGradient>
      <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
        <stop offset="0.5" stop-color="#ffffff" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="clip"><rect x="7" y="7" width="114" height="114" rx="34"/></clipPath>
    </defs>
    <rect x="4" y="4" width="120" height="120" rx="38" fill="#3d82ff" fill-opacity="${pulse * 0.35}"/>
    <rect x="7" y="7" width="114" height="114" rx="34" fill="url(#blue)" stroke="#f6e2a8" stroke-width="3"/>
    <path d="M40 66l16 16 34-36" fill="none" stroke="#f7fbff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <g clip-path="url(#clip)">
      <g transform="rotate(22 ${x + 16} 64)">
        <rect x="${x}" y="-20" width="26" height="180" fill="url(#shine)"/>
      </g>
    </g>
  `);
}

function successFrame(t) {
  const ring = 18 + t * 36;
  const fade = Math.max(0, 1 - t);
  return svg(`
    ${plate}
    <circle cx="64" cy="64" r="${ring}" fill="none" stroke="#b7e0a4" stroke-width="3" stroke-opacity="${fade}"/>
    <circle cx="64" cy="64" r="24" fill="url(#green)"/>
    <path d="M52 65l8 8 16-18" fill="none" stroke="#14210f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  `);
}

function loadingFrame(turn) {
  return svg(`
    ${plate}
    <g transform="rotate(${turn} 64 64)">
      <circle cx="64" cy="64" r="26" fill="none" stroke="#5a4a28" stroke-width="7"/>
      <path d="M64 38a26 26 0 0 1 22 12" fill="none" stroke="url(#gold)" stroke-width="7" stroke-linecap="round"/>
    </g>
    <circle cx="64" cy="64" r="4" fill="url(#gold)"/>
  `);
}

async function pngFromSvg(name, markup) {
  const svgPath = path.join(out, `${name}.svg`);
  const pngPath = path.join(out, `${name}.png`);
  fs.writeFileSync(svgPath, markup);
  await sharp(Buffer.from(markup)).png().toFile(pngPath);
  return pngPath;
}

async function rgba(markup) {
  return sharp(Buffer.from(markup)).ensureAlpha().raw().toBuffer();
}

function encodeGif(frames, delay) {
  const gif = GIFEncoder();
  for (const rgbaBuf of frames) {
    const rgb = new Uint8Array((rgbaBuf.length / 4) * 3);
    const index = new Uint8Array(rgbaBuf.length / 4);
    const palette = [
      [0, 0, 0],
      [224, 179, 58],
      [246, 226, 168],
      [20, 17, 13],
      [61, 130, 255],
      [20, 57, 138],
      [247, 251, 255],
      [110, 163, 90],
      [196, 71, 58],
      [255, 246, 234],
      [50, 41, 26],
      [169, 120, 34],
      [143, 194, 255],
      [26, 22, 17]
    ];
    for (let p = 0, i = 0; p < rgbaBuf.length; p += 4, i++) {
      const a = rgbaBuf[p + 3];
      if (a < 24) {
        index[i] = 0;
        continue;
      }
      const color = [rgbaBuf[p], rgbaBuf[p + 1], rgbaBuf[p + 2]];
      rgb[i * 3] = color[0];
      rgb[i * 3 + 1] = color[1];
      rgb[i * 3 + 2] = color[2];
      let best = 1;
      let bestD = Infinity;
      for (let c = 1; c < palette.length; c++) {
        const d =
          (palette[c][0] - color[0]) ** 2 +
          (palette[c][1] - color[1]) ** 2 +
          (palette[c][2] - color[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (bestD > 900) {
        if (palette.length < 64) {
          palette.push(color);
          best = palette.length - 1;
        } else {
          best = nearestColorIndex(color, palette);
          if (best === 0) best = 1;
        }
      }
      index[i] = best;
    }
    gif.writeFrame(index, 128, 128, {
      palette,
      delay,
      transparent: true,
      transparentIndex: 0,
      dispose: 2
    });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

async function gifFromFrames(name, markups, delay) {
  const frames = [];
  for (const markup of markups) frames.push(await rgba(markup));
  const buf = encodeGif(frames, delay);
  const file = path.join(out, `${name}.gif`);
  fs.writeFileSync(file, buf);
  return { file, bytes: buf.length };
}

const verifiedFrames = Array.from({ length: 16 }, (_, i) => verifiedFrame(i / 16));
const successFrames = Array.from({ length: 12 }, (_, i) => successFrame(i / 12));
const loadingFrames = Array.from({ length: 12 }, (_, i) => loadingFrame(i * 30));

for (const [name, markup] of Object.entries(icons)) {
  await pngFromSvg(name, markup);
}
await pngFromSvg("verified", verifiedFrames[4]);
await pngFromSvg("success", successFrames[0]);
await pngFromSvg("loading", loadingFrames[0]);

const made = [];
for (const [name, frames, delay] of [
  ["verified", verifiedFrames, 80],
  ["success", successFrames, 70],
  ["loading", loadingFrames, 70]
]) {
  const result = await gifFromFrames(name, frames, delay);
  made.push(`${name}.gif ${result.bytes}`);
  if (result.bytes > 256 * 1024) throw new Error(`${name} gif too large`);
}
console.log(made.join("\n"));
console.log("icons", fs.readdirSync(out).length);
