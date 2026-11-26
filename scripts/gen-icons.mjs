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
 *
 * Traço grosso e poucos elementos: a 48 px um desenho fino vira borrão.
 */
function buildScene({ scale = 1, shiftX = 0, shiftY = 0, squareBg = false }) {
  const layers = [];

  // fundo: o maskable é recortado pelo sistema, então vai quadrado e sangrado
  layers.push({
    color: BG,
    inside: squareBg ? () => true : (x, y) => sdRoundRect(x, y, 0, 0, 512, 512, 112) <= 0,
  });

  const S = scale;
  const tx = (x) => shiftX + x * S;
  const ty = (y) => shiftY + y * S;

  const ring = (cx, cy, r, stroke) => (x, y) =>
    Math.abs(Math.sqrt(dist2(x, y, cx, cy)) - r) <= stroke / 2;

  const strokes = (segments, width) => (x, y) =>
    segments.some(([a, b]) => distToSegment(x, y, a[0], a[1], b[0], b[1]) <= width / 2);

  /** Copo de chope: corpo âmbar, colarinho e alça. */
  const glass = ({ cx, top, bottom, halfTop, halfBottom, foam, handleR, handleW }) => {
    layers.push({
      color: AMBER,
      inside: (x, y) => sdGlass(x, y, top, bottom, halfTop, halfBottom, cx) <= 0,
    });
    layers.push({
      color: FOAM,
      inside: (x, y) => sdGlass(x, y, top, foam, halfTop, halfTop * 0.96, cx) <= 0,
    });
    const hy = top + (bottom - top) * 0.42;
    layers.push({
      color: AMBER,
      inside: (x, y) => {
        const d = Math.abs(Math.sqrt(dist2(x, y, cx + halfTop + handleR * 0.1, hy)) - handleR);
        return d <= handleW / 2 && x > cx + halfTop * 0.9;
      },
    });
  };

  // --------------------------------------------- mountain bike, pneu cravado
  const rearHub = [tx(146), ty(352)];
  const frontHub = [tx(366), ty(352)];
  const bb = [tx(250), ty(352)];
  const seatTop = [tx(220), ty(214)];
  const head = [tx(324), ty(222)];
  const frame = 22 * S;

  const tireR = 86 * S;
  const tireStroke = 20 * S;
  const knobH = 10 * S;
  const KNOBS = 16;
  const rimR = 54 * S;

  /**
   * Pneu de MTB: anel grosso com a borda externa serrilhada. A onda
   * quadrada em volta do ângulo é o que dá a leitura de "cravado" —
   * e a 48 px ela vira uma borda encorpada, não um borrão.
   */
  const tire = (cx, cy) => (x, y) => {
    const r = Math.sqrt(dist2(x, y, cx, cy));
    if (r < tireR - tireStroke / 2) return false;
    const knob = Math.sin(Math.atan2(y - cy, x - cx) * KNOBS) > 0 ? knobH : 0;
    return r <= tireR + tireStroke / 2 + knob;
  };

  for (const [cx, cy] of [rearHub, frontHub]) {
    layers.push({ color: WHITE, inside: tire(cx, cy) });
    // vão escuro entre pneu e aro
    layers.push({ color: BG, inside: ring(cx, cy, (rimR + tireR - tireStroke / 2) / 2, 30 * S) });
    layers.push({ color: WHITE, inside: ring(cx, cy, rimR, 13 * S) });
    // cubo: círculo com miolo escuro, como no desenho de linha
    layers.push({ color: WHITE, inside: (x, y) => dist2(x, y, cx, cy) <= (26 * S) ** 2 });
    layers.push({ color: BG, inside: (x, y) => dist2(x, y, cx, cy) <= (11 * S) ** 2 });
  }

  layers.push({
    color: WHITE,
    inside: strokes(
      [
        [rearHub, seatTop], // bainha
        [seatTop, bb], // tubo do selim
        [bb, rearHub], // base
        [seatTop, head], // tubo superior
        [head, frontHub], // garfo
        [bb, head], // tubo inferior
        // guidão e selim, curtos e grossos para não sumirem
        [
          [tx(300), ty(202)],
          [tx(344), ty(196)],
        ],
        [
          [tx(324), ty(222)],
          [tx(332), ty(200)],
        ],
        [
          [tx(192), ty(206)],
          [tx(242), ty(202)],
        ],
      ],
      frame,
    ),
  });

  // coroa
  layers.push({ color: WHITE, inside: ring(bb[0], bb[1], 30 * S, 12 * S) });
  layers.push({ color: WHITE, inside: (x, y) => dist2(x, y, bb[0], bb[1]) <= (13 * S) ** 2 });

  // copo no alto, acima das rodas — sem encostar em nada
  glass({
    cx: tx(406),
    top: ty(36),
    bottom: ty(180),
    halfTop: 52 * S,
    halfBottom: 38 * S,
    foam: ty(66),
    handleR: 32 * S,
    handleW: 16 * S,
  });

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

const normal = buildScene({});
// maskable: o sistema recorta até 20% de cada borda, então a arte fica no centro
const maskable = buildScene({
  scale: 0.7,
  shiftX: 77,
  shiftY: 77,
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
