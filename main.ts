// The Cat Clearly Did Not Knock Over That Mug
// Zero-dependency square illustration, hand-rasterized and PNG-encoded.
// Rendered at 2x supersampling, box-downsampled to 1024x1024 for clean edges.
import { deflateSync } from "node:zlib";
import { mkdirSync, readdirSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(process.cwd(), "output");
const W = 1024, H = 1024, S = 2, IW = W * S, IH = H * S;
const buf = new Uint8Array(IW * IH * 3);

type Col = [number, number, number];
const C = (hex: string): Col => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
];
function blendPx(ix: number, iy: number, col: Col, a: number) {
  if (ix < 0 || iy < 0 || ix >= IW || iy >= IH || a <= 0) return;
  const o = (iy * IW + ix) * 3, ia = 1 - a;
  buf[o] = buf[o] * ia + col[0] * a;
  buf[o + 1] = buf[o + 1] * ia + col[1] * a;
  buf[o + 2] = buf[o + 2] * ia + col[2] * a;
}
// Generic shape filler: test(x,y) in 1024-space returns coverage 0..1 (or boolean).
function shape(x0: number, y0: number, x1: number, y1: number,
               test: (x: number, y: number) => number, col: Col, alpha = 1) {
  const ix0 = Math.max(0, Math.floor(x0 * S)), ix1 = Math.min(IW - 1, Math.ceil(x1 * S));
  const iy0 = Math.max(0, Math.floor(y0 * S)), iy1 = Math.min(IH - 1, Math.ceil(y1 * S));
  for (let iy = iy0; iy <= iy1; iy++) {
    const y = (iy + 0.5) / S;
    for (let ix = ix0; ix <= ix1; ix++) {
      const cov = test((ix + 0.5) / S, y);
      if (cov > 0) blendPx(ix, iy, col, alpha * Math.min(1, cov));
    }
  }
}
const ell = (cx: number, cy: number, rx: number, ry: number, col: Col, a = 1, rot = 0) => {
  const cr = Math.cos(rot), sr = Math.sin(rot), R = Math.max(rx, ry) + 2;
  shape(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cr + dy * sr) / rx, v = (-dx * sr + dy * cr) / ry;
    return u * u + v * v <= 1 ? 1 : 0;
  }, col, a);
};
const circ = (cx: number, cy: number, r: number, col: Col, a = 1) => ell(cx, cy, r, r, col, a);
function poly(pts: [number, number][], col: Col, a = 1) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  shape(Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2, (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside ? 1 : 0;
  }, col, a);
}
function capsule(x1: number, y1: number, x2: number, y2: number, r: number, col: Col, a = 1) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
  shape(Math.min(x1, x2) - r - 2, Math.min(y1, y2) - r - 2,
        Math.max(x1, x2) + r + 2, Math.max(y1, y2) + r + 2, (x, y) => {
    let t = ((x - x1) * dx + (y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx - x, py = y1 + t * dy - y;
    return px * px + py * py <= r * r ? 1 : 0;
  }, col, a);
}
// Thick stroked arc of an ellipse, angles in radians.
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number,
             r: number, col: Col, alpha = 1) {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * Math.max(rx, ry) / 6));
  let px = cx + rx * Math.cos(a0), py = cy + ry * Math.sin(a0);
  for (let i = 1; i <= steps; i++) {
    const t = a0 + (a1 - a0) * i / steps;
    const nx = cx + rx * Math.cos(t), ny = cy + ry * Math.sin(t);
    capsule(px, py, nx, ny, r, col, alpha);
    px = nx; py = ny;
  }
}
// Rotated rounded rectangle centred at (cx,cy).
function rrect(cx: number, cy: number, w: number, h: number, rad: number, rot: number, col: Col, a = 1) {
  const cr = Math.cos(rot), sr = Math.sin(rot), R = Math.hypot(w, h) / 2 + 2;
  shape(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = Math.abs(dx * cr + dy * sr) - (w / 2 - rad);
    const v = Math.abs(-dx * sr + dy * cr) - (h / 2 - rad);
    const ax = Math.max(u, 0), ay = Math.max(v, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(u, v), 0) <= rad ? 1 : 0;
  }, col, a);
}
const lerpCol = (a: Col, b: Col, t: number): Col => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
];

/* ---------------- Step: warm kitchen backdrop ---------------- */
function backdrop() {
  const wallTop = C("#f9e3ba"), wallBot = C("#f0bd84");
  const tabTop = C("#a9743f"), tabBot = C("#7c4f27");
  for (let iy = 0; iy < IH; iy++) {
    const y = (iy + 0.5) / S;
    let col: Col;
    if (y < 690) col = lerpCol(wallTop, wallBot, y / 690);
    else col = lerpCol(tabTop, tabBot, (y - 690) / 334);
    for (let ix = 0; ix < IW; ix++) {
      const o = (iy * IW + ix) * 3;
      buf[o] = col[0]; buf[o + 1] = col[1]; buf[o + 2] = col[2];
    }
  }
  // Faint kitchen tiles on the wall.
  const tile = C("#e8a96b");
  for (let x = 0; x <= 1024; x += 128) capsule(x, 0, x, 690, 2, tile, 0.35);
  for (let y = 64; y < 690; y += 128) capsule(0, y, 1024, y, 2, tile, 0.35);
  // Window with morning light, upper right.
  rrect(828, 196, 300, 330, 26, 0, C("#fff6df"), 1);
  rrect(828, 196, 268, 298, 18, 0, C("#bfe3ef"), 1);
  circ(896, 118, 44, C("#ffd94d"), 0.95);
  ell(764, 150, 62, 26, C("#ffffff"), 0.9);
  ell(812, 132, 48, 22, C("#ffffff"), 0.9);
  capsule(828, 47, 828, 345, 7, C("#fff6df"));
  capsule(694, 196, 962, 196, 7, C("#fff6df"));
  rrect(828, 196, 300, 330, 26, 0, C("#d98e4a"), 0); // no-op keep order clear
  // Light spill across the table.
  poly([[700, 360], [970, 360], [1024, 1024], [560, 1024]], C("#ffe9b8"), 0.16);
  // Framed fish picture, upper left — the cat's alibi decor.
  rrect(150, 168, 216, 176, 14, 0, C("#8a5a33"));
  rrect(150, 168, 188, 148, 10, 0, C("#fdf3da"));
  ell(140, 168, 58, 30, C("#5aa7b8"));
  poly([[192, 168], [228, 138], [228, 198]], C("#5aa7b8"));
  circ(112, 158, 7, C("#22303a"));
  arc(96, 176, 16, 12, 0.4, 2.2, 3, C("#3d7f8f"));
  // Table edge + plank seams.
  capsule(0, 690, 1024, 690, 5, C("#5f3c1e"), 0.55);
  for (const y of [786, 884, 972]) capsule(0, y, 1024, y, 3, C("#5f3c1e"), 0.35);
  for (const x of [180, 520, 860]) capsule(x, 700, x - 60, 1024, 3, C("#5f3c1e"), 0.25);
}

/* ---------------- Step: the coffee crime scene ---------------- */
function spill() {
  // Soft shadows first.
  ell(405, 928, 285, 52, C("#3a2410"), 0.35);
  ell(800, 888, 215, 40, C("#3a2410"), 0.35);
  // Main puddle flowing from the mug mouth toward the cat.
  const coffee = C("#4a2a14"), coffeeHi = C("#6f4520");
  ell(655, 862, 255, 56, coffee, 0.96);
  ell(520, 892, 150, 40, coffee, 0.96);
  ell(760, 830, 140, 38, coffee, 0.96);
  ell(430, 858, 72, 24, coffee, 0.95);
  ell(620, 848, 170, 30, coffeeHi, 0.55);
  ell(520, 880, 90, 18, coffeeHi, 0.5);
  // Glossy highlights.
  ell(585, 842, 82, 11, C("#c98d54"), 0.75, -0.06);
  ell(742, 820, 52, 8, C("#c98d54"), 0.7, -0.05);
  ell(470, 884, 40, 7, C("#c98d54"), 0.65);
  // Splash droplets.
  const drops: [number, number, number][] = [
    [372, 828, 13], [398, 892, 10], [452, 916, 12], [566, 928, 9], [700, 922, 11],
    [836, 896, 10], [902, 852, 12], [336, 868, 8], [640, 790, 8], [770, 778, 7],
  ];
  for (const [x, y, r] of drops) { ell(x, y, r, r * 0.62, coffee, 0.95); circ(x - r * 0.3, y - r * 0.25, r * 0.28, C("#c98d54"), 0.8); }
  // One guilty paw print in the coffee, pointing away.
  ell(478, 838, 20, 15, C("#2e1a0b"), 0.85, -0.4);
  for (const [x, y] of [[452, 818], [474, 810], [497, 814], [514, 826]] as [number, number][])
    ell(x, y, 8, 11, C("#2e1a0b"), 0.85, -0.4);
}

function mug() {
  // Toppled mug lying on its side, mouth facing left toward the spill.
  const teal = C("#1f8a99"), tealDark = C("#14636f"), tealHi = C("#4fc3d4");
  // Handle arcing up on the right end.
  arc(906, 736, 66, 82, -1.9, 1.15, 18, tealDark);
  arc(906, 736, 66, 82, -1.9, 1.15, 12, teal);
  // Body: slightly tapered cylinder lying sideways.
  poly([[700, 678], [908, 694], [908, 858], [700, 876]], teal);
  ell(908, 776, 30, 82, tealDark);
  ell(908, 776, 22, 71, teal);
  // Shading + glossy stripe along the body.
  poly([[700, 806], [908, 794], [908, 858], [700, 876]], tealDark, 0.55);
  capsule(730, 714, 890, 726, 14, tealHi, 0.75);
  capsule(730, 744, 890, 754, 6, tealHi, 0.45);
  // A cheerful stripe band near the base.
  poly([[850, 698], [880, 700], [880, 854], [850, 856]], C("#ffd94d"), 0.95);
  // Mouth: rim ellipse with dark coffee still inside.
  ell(700, 777, 46, 99, C("#eaf7f5"));
  ell(700, 777, 37, 88, tealDark);
  ell(696, 792, 30, 72, C("#3a2110"));
  ell(689, 750, 13, 30, C("#6f4520"), 0.8);
  // Coffee still pouring from the lip into the puddle.
  poly([[672, 836], [700, 852], [716, 892], [648, 894]], C("#4a2a14"), 0.95);
  capsule(668, 850, 660, 880, 6, C("#6f4520"), 0.8);
}

/* ---------------- Step: the totally innocent cat ---------------- */
function cat() {
  const fur = C("#f2a03d"), furDark = C("#d97f22"), furDeep = C("#b96314");
  const cream = C("#fff1dc"), pink = C("#f49bb4");
  // Tail wrapped neatly around the front-left — nowhere near the mug, officer.
  arc(330, 862, 215, 96, Math.PI * 0.55, Math.PI * 1.28, 32, furDark);
  arc(330, 862, 215, 96, Math.PI * 0.55, Math.PI * 1.28, 24, fur);
  for (const t of [1.95, 2.45, 2.95, 3.45]) {
    const x = 330 + 215 * Math.cos(t), y = 862 + 96 * Math.sin(t);
    capsule(x, y - 22, x, y + 22, 9, furDeep, 0.8);
  }
  ell(512, 946, 42, 24, cream, 1, -0.25); // tail tip resting by the paws
  // Sitting body: a plump pear.
  ell(400, 742, 228, 208, fur);
  ell(400, 660, 178, 150, fur);
  ell(400, 790, 128, 138, cream); // chest/belly
  // Body side shading.
  arc(400, 742, 222, 202, 0.25, 1.25, 20, furDark, 0.5);
  arc(400, 742, 222, 202, 1.9, 2.9, 20, furDark, 0.5);
  // Front legs straight down, paws together — posture of a saint.
  capsule(348, 800, 344, 918, 34, fur);
  capsule(452, 800, 456, 918, 34, fur);
  ell(342, 928, 52, 26, cream);
  ell(458, 928, 52, 26, cream);
  for (const x of [324, 342, 360, 440, 458, 476]) capsule(x, 916, x, 936, 3, C("#d9b98f"));
  // Haunches.
  ell(216, 856, 84, 96, fur, 1, 0.35);
  ell(584, 856, 84, 96, fur, 1, -0.35);
  ell(196, 936, 66, 28, cream);
  ell(604, 936, 66, 28, cream);
  // Raised right paw: "who, me?" — held up in denial.
  capsule(548, 700, 640, 596, 36, fur);
  capsule(548, 700, 640, 596, 36, furDark, 0.25);
  ell(652, 578, 46, 52, cream, 1, 0.5);
  ell(640, 592, 18, 15, pink); // main pad
  for (const [x, y] of [[618, 556], [640, 544], [664, 548], [682, 564]] as [number, number][])
    ell(x, y, 10, 13, pink, 1, 0.4);
  // Ears.
  poly([[238, 330], [262, 150], [392, 244]], fur);
  poly([[562, 330], [538, 150], [408, 244]], fur);
  poly([[268, 306], [282, 196], [356, 252]], pink);
  poly([[532, 306], [518, 196], [444, 252]], pink);
  // Big round head.
  ell(400, 402, 216, 192, fur);
  ell(400, 470, 150, 116, cream, 0.55); // muzzle glow
  // Forehead tabby stripes.
  for (const [x, len] of [[330, 52], [400, 64], [470, 52]] as [number, number][])
    capsule(x, 226, x, 226 + len, 11, furDeep, 0.85);
  capsule(248, 356, 292, 368, 9, furDeep, 0.55);
  capsule(552, 356, 508, 368, 9, furDeep, 0.55);
  // Cheek fluff.
  poly([[196, 440], [150, 486], [212, 500]], fur);
  poly([[604, 440], [650, 486], [588, 500]], fur);
  // Enormous innocent eyes, pupils huge, gaze straight at the viewer.
  for (const cx of [318, 482]) {
    ell(cx, 408, 56, 64, C("#ffffff"));
    circ(cx, 414, 40, C("#3d9e63"));
    circ(cx, 414, 40, C("#2c7a4a"), 0.35);
    ell(cx, 414, 27, 34, C("#1c2620")); // dilated pupil
    circ(cx - 13, 392, 13, C("#ffffff"));
    circ(cx + 14, 432, 7, C("#ffffff"), 0.9);
    arc(cx, 408, 56, 64, Math.PI * 1.08, Math.PI * 1.92, 6, furDeep, 0.9); // upper lid line
  }
  // Raised brows: peak innocence (high, soft, worried-not-angry).
  arc(318, 348, 46, 26, Math.PI * 1.18, Math.PI * 1.82, 6, furDeep, 0.85);
  arc(482, 348, 46, 26, Math.PI * 1.18, Math.PI * 1.82, 6, furDeep, 0.85);
  // Blush.
  ell(258, 486, 36, 20, pink, 0.55, -0.2);
  ell(542, 486, 36, 20, pink, 0.55, 0.2);
  // Nose + tiny "o" mouth of surprise.
  poly([[378, 478], [422, 478], [400, 502]], C("#e86a8a"));
  capsule(400, 502, 400, 516, 4, C("#a34a2e"));
  ell(400, 536, 17, 21, C("#7c3a26"));
  ell(400, 546, 11, 9, pink);
  // Whiskers.
  const whisk = C("#8a5a33");
  for (const s of [-1, 1]) {
    capsule(400 + s * 66, 492, 400 + s * 196, 468, 3.5, whisk, 0.75);
    capsule(400 + s * 70, 508, 400 + s * 202, 508, 3.5, whisk, 0.75);
    capsule(400 + s * 66, 524, 400 + s * 190, 550, 3.5, whisk, 0.75);
  }
}

/* Foreground spill, drawn over the table edge so the crime reads instantly:
   a big glossy puddle spreading toward the viewer, splashes, and one
   incriminating paw print walking away from the scene. */
function foregroundSpill() {
  const coffee = C("#4a2a14"), coffeeHi = C("#6f4520"), gloss = C("#d9a05f");
  ell(760, 916, 252, 62, coffee, 0.97);
  ell(612, 940, 150, 44, coffee, 0.97);
  ell(884, 884, 130, 40, coffee, 0.97);
  ell(720, 902, 180, 34, coffeeHi, 0.55);
  ell(700, 894, 104, 9, gloss, 0.55, -0.05);
  ell(856, 874, 62, 7, gloss, 0.5, -0.04);
  ell(600, 928, 56, 7, gloss, 0.5);
  const drops: [number, number, number][] = [
    [520, 902, 12], [556, 962, 10], [668, 982, 11], [812, 978, 9],
    [946, 936, 12], [972, 880, 9], [500, 946, 8], [930, 990, 8],
  ];
  for (const [x, y, r] of drops) {
    ell(x, y, r, r * 0.62, coffee, 0.95);
    circ(x - r * 0.3, y - r * 0.25, r * 0.28, gloss, 0.85);
  }
  // Paw print in the puddle, toes pointing away from the mug.
  ell(648, 918, 21, 16, C("#2e1a0b"), 0.9, 0.5);
  for (const [x, y] of [[620, 896], [644, 888], [668, 892], [686, 904]] as [number, number][])
    ell(x, y, 8, 12, C("#2e1a0b"), 0.9, 0.5);
}

/* ---------------- Step: steam curls + sparkle of innocence ---------------- */
function steam() {
  const w = C("#ffffff");
  for (const [x0, y0, ph] of [[700, 800, 0], [790, 790, 2.1], [610, 820, 4.0]] as [number, number, number][]) {
    let px = x0, py = y0;
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      const nx = x0 + Math.sin(ph + t * 5.2) * 20 * t, ny = y0 - t * 150;
      capsule(px, py, nx, ny, 5 - t * 2, w, 0.26 * (1 - t * 0.6));
      px = nx; py = ny;
    }
  }
  // Little halo sparkles around the cat's head — surely an angel.
  const gold = C("#ffd94d");
  for (const [x, y, r] of [[150, 330, 16], [642, 300, 14], [600, 172, 11], [322, 108, 12]] as [number, number, number][]) {
    poly([[x, y - r], [x + r * 0.28, y - r * 0.28], [x + r, y], [x + r * 0.28, y + r * 0.28],
          [x, y + r], [x - r * 0.28, y + r * 0.28], [x - r, y], [x - r * 0.28, y - r * 0.28]], gold, 0.95);
  }
  // Soft vignette.
  shape(0, 0, 1024, 1024, (x, y) => {
    const d = Math.hypot(x - 512, y - 512) / 724;
    return d > 0.72 ? Math.min(1, (d - 0.72) / 0.28) : 0;
  }, C("#5a3418"), 0.22);
}

/* ---------------- Step: PNG encoding (hand-rolled) ---------------- */
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function encodePng(): Uint8Array {
  // Box downsample 2x.
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dy = 0; dy < S; dy++)
          for (let dx = 0; dx < S; dx++)
            sum += buf[((y * S + dy) * IW + x * S + dx) * 3 + ch];
        raw[row + 1 + x * 3 + ch] = Math.round(sum / (S * S));
      }
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { png.set(p, off); off += p.length; }
  return png;
}

/* ---------------- Compose + write output ---------------- */
backdrop();
spill();
mug();
cat();
foregroundSpill();
steam();

mkdirSync(OUT_DIR, { recursive: true });
for (const name of readdirSync(OUT_DIR)) rmSync(join(OUT_DIR, name), { recursive: true, force: true });
const outPath = join(OUT_DIR, "entry.png");
writeFileSync(outPath, encodePng());
chmodSync(outPath, 0o644);
console.log("wrote", outPath);
