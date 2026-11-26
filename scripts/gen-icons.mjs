/**
 * Desenha os ícones do PWA (bicicleta + copo) e grava PNG.
 * Sem dependências: rasterizador próprio com supersampling 3x e
 * codificador PNG em cima do zlib do Node.
 *
 *   node scripts/gen-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const BG = [0x12, 0x3f, 0x2b];
const WHITE = [0xff, 0xff, 0xff];
const AMBER = [0xf2, 0xb2, 0x2e];
const FOAM = [0xfb, 0xf7, 0xe8];

const SS = 3; // supersampling

// ------------------------------------------------------------------ geometria

const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.sqrt(dist2(px, py, x1 + t * dx, y1 + t * dy));
}

/** Retângulo com cantos arredondados: distância assinada (negativa = dentro). */
function sdRoundRect(px, py, x1, y1, x2, y2, r) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const hx = (x2 - x1) / 2 - r;
  const hy = (y2 - y1) / 2 - r;
  const qx = Math.abs(px - cx) - hx;
  const qy = Math.abs(py - cy) - hy;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Trapézio vertical (copo): largura de cima a baixo interpolada. */
function sdGlass(px, py, top, bottom, halfTop, halfBottom, cx) {
  if (py < top || py > bottom) {
    return Math.min(Math.abs(py - top), Math.abs(py - bottom)) + 1;
  }
  const t = (py - top) / (bottom - top);
  const half = halfTop + (halfBottom - halfTop) * t;
  return Math.abs(px - cx) - half;
}

// --------------------------------------------------------------------- cena

/**
 * Lista de primitivas desenhadas em ordem. Coordenadas num quadrado 512x512.
 * `inside(x, y)` devolve true quando o ponto pertence à forma.
 */
function buildScene({ withGlass, bikeScale, bikeShiftX, bikeShiftY, squareBg = false }) {
  const layers = [];

  // fundo: o maskable é recortado pelo sistema, então vai quadrado e sangrado
  layers.push({
    color: BG,
    inside: squareBg ? () => true : (x, y) => sdRoundRect(x, y, 0, 0, 512, 512, 112) <= 0,
  });

  // --- bicicleta, em coordenadas próprias depois escaladas
  const S = bikeScale;
  const OX = bikeShiftX;
  const OY = bikeShiftY;
  const tx = (x) => OX + x * S;
  const ty = (y) => OY + y * S;

  const rearHub = [tx(150), ty(340)];
  const frontHub = [tx(362), ty(340)];
  const saddle = [tx(236), ty(196)];
  const bb = [tx(252), ty(340)];
  const head = [tx(330), ty(206)];
  const wheelR = 84 * S;
  const wheelStroke = 22 * S;
  const frame = 19 * S;

  const ring = (cx, cy) => (x, y) =>
    Math.abs(Math.sqrt(dist2(x, y, cx, cy)) - wheelR) <= wheelStroke / 2;

  layers.push({ color: WHITE, inside: ring(rearHub[0], rearHub[1]) });
  layers.push({ color: WHITE, inside: ring(frontHub[0], frontHub[1]) });

  const segments = [
    [rearHub, saddle],
    [saddle, bb],
    [bb, rearHub],
    [saddle, head],
    [head, frontHub],
    [bb, head],
    // guidão e selim
    [
      [tx(330), ty(206)],
      [tx(372), ty(182)],
    ],
    [
      [tx(208), ty(186)],
      [tx(262), ty(186)],
    ],
  ];

  layers.push({
    color: WHITE,
    inside: (x, y) =>
      segments.some(([a, b]) => distToSegment(x, y, a[0], a[1], b[0], b[1]) <= frame / 2),
  });

  // cubos
  layers.push({
    color: WHITE,
    inside: (x, y) =>
      dist2(x, y, rearHub[0], rearHub[1]) <= (18 * S) ** 2 ||
      dist2(x, y, frontHub[0], frontHub[1]) <= (18 * S) ** 2,
  });

  // --- copo no canto superior direito (mesma transformação da bicicleta)
  if (withGlass) {
    const cx = tx(398);
    const top = ty(96);
    const bottom = ty(258);
    const foamBottom = ty(130);
    layers.push({
      color: AMBER,
      inside: (x, y) => sdGlass(x, y, top, bottom, 54 * S, 38 * S, cx) <= 0,
    });
    layers.push({
      color: FOAM,
      inside: (x, y) => sdGlass(x, y, top, foamBottom, 54 * S, 51 * S, cx) <= 0,
    });
    // alça
    layers.push({
      color: AMBER,
      inside: (x, y) => {
        const d = Math.abs(Math.sqrt(dist2(x, y, cx + 56 * S, ty(172))) - 34 * S);
        return d <= 11 * S && x > cx + 48 * S;
      },
    });
  }

  return layers;
}

// ---------------------------------------------------------------- rasterizar

function render(size, scene) {
  const px = Buffer.alloc(size * size * 4, 0);
  const unit = 512 / size;
  const step = unit / SS;
  const samples = SS * SS;

  for (let yi = 0; yi < size; yi += 1) {
    for (let xi = 0; xi < size; xi += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const x = (xi + 0) * unit + (sx + 0.5) * step;
          const y = (yi + 0) * unit + (sy + 0.5) * step;
          let color = null;
          for (const layer of scene) {
            if (layer.inside(x, y)) color = layer.color;
          }
          if (color) {
            r += color[0];
            g += color[1];
            b += color[2];
            a += 255;
          }
        }
      }
      const i = (yi * size + xi) * 4;
      if (a > 0) {
        // média sobre as amostras cobertas, alfa pela cobertura
        const covered = a / 255;
        px[i] = Math.round(r / covered);
        px[i + 1] = Math.round(g / covered);
        px[i + 2] = Math.round(b / covered);
        px[i + 3] = Math.round(a / samples);
      }
    }
  }
  return px;
}

// ------------------------------------------------------------------ PNG

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0; // filtro "none"
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// -------------------------------------------------------------------- saída

const normal = buildScene({ withGlass: true, bikeScale: 1, bikeShiftX: 0, bikeShiftY: 24 });
// maskable: o sistema recorta até 20% de cada borda, então a arte fica no centro
const maskable = buildScene({
  withGlass: true,
  bikeScale: 0.7,
  bikeShiftX: 65,
  bikeShiftY: 70,
  squareBg: true,
});

mkdirSync(OUT_DIR, { recursive: true });

const files = [
  ['icon-192.png', 192, normal],
  ['icon-512.png', 512, normal],
  ['icon-maskable-512.png', 512, maskable],
  ['apple-touch-icon.png', 180, normal],
];

for (const [name, size, scene] of files) {
  const png = encodePng(size, render(size, scene));
  writeFileSync(join(OUT_DIR, name), png);
  console.log(`${name.padEnd(26)} ${size}x${size}  ${(png.length / 1024).toFixed(1)} kB`);
}
