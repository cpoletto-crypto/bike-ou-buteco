/**
 * Desenha os ícones do PWA (bicicleta + copo) e grava PNG.
 * Sem dependências: rasterizador próprio com supersampling 3x,
 * leitor e gravador de PNG em cima do zlib do Node.
 *
 * A bicicleta vem do desenho em `art/bike.png`: o script lê o arquivo,
 * recorta a arte pelo que não é fundo, pinta de branco e encaixa no
 * ícone. Trocar o desenho é trocar esse arquivo e rodar de novo.
 *
 *   node scripts/gen-icons.mjs
 */
import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'icons');
const MASK_DIR = join(ROOT, 'src', 'assets');
const ART = join(ROOT, 'art', 'bike.png');

const BG = [0x12, 0x3f, 0x2b];
const WHITE = [0xff, 0xff, 0xff];
const AMBER = [0xf2, 0xb2, 0x2e];
const FOAM = [0xfb, 0xf7, 0xe8];

const SS = 3; // supersampling

// ------------------------------------------------------------ ler o desenho

/** Decodifica um PNG RGBA de 8 bits, sem entrelaçamento. */
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('não é PNG');
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const depth = buf[24];
  const colorType = buf[25];
  if (depth !== 8 || colorType !== 6 || buf[28] !== 0) {
    throw new Error(`só sei ler PNG RGBA de 8 bits sem entrelaçamento (achei ${depth}/${colorType})`);
  }

  const idat = [];
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }

  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);

  for (let y = 0; y < h; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? out[y * stride + i - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= bpp && y > 0 ? out[(y - 1) * stride + i - bpp] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + i] = v & 0xff;
    }
  }
  return { w, h, data: out };
}

/**
 * Transforma o desenho num teste `inside(x, y)` em coordenadas do ícone.
 * "Tinta" é todo pixel opaco e escuro; o resto é fundo. A arte é recortada
 * pela caixa da tinta e encaixada no retângulo pedido, mantendo proporção.
 */
function artStamp(path, box, wantAspect = false) {
  const { w, h, data } = decodePng(readFileSync(path));
  const ink = new Uint8Array(w * h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const lum = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      if (data[i + 3] > 100 && lum < 150) {
        ink[y * w + x] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error(`${path}: não achei desenho nenhum`);

  const artW = maxX - minX + 1;
  const artH = maxY - minY + 1;
  if (wantAspect) return { aspect: artW / artH };
  const scale = Math.min(box.w / artW, box.h / artH);
  const drawW = artW * scale;
  const drawH = artH * scale;
  const left = box.x + (box.w - drawW) / 2;
  const top = box.y + (box.h - drawH) / 2;

  return (x, y) => {
    const u = Math.floor(minX + ((x - left) / scale));
    const v = Math.floor(minY + ((y - top) / scale));
    if (u < minX || u > maxX || v < minY || v > maxY) return false;
    return ink[v * w + u] === 1;
  };
}

// ------------------------------------------------------------------ geometria

const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;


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

  // ------------------------------------------- bicicleta, vinda de art/bike.png
  layers.push({
    color: WHITE,
    inside: artStamp(ART, { x: tx(40), y: ty(196), w: 432 * S, h: 256 * S }),
  });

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

function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 6; // RGBA
  const stride = w * 4;
  const raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y += 1) {
    raw[y * (stride + 1)] = 0; // filtro "none"
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Máscara da bicicleta para o app usar nos vereditos: só a arte, recortada
 * rente, branca sobre transparente. O CSS pinta com `currentColor`, então o
 * mesmo arquivo serve ao verde do "Bike!" e ao âmbar do "na coragem".
 */
function renderMask(width) {
  const stamp = artStamp(ART, { x: 0, y: 0, w: 1, h: 1 }, true);
  const height = Math.round(width / stamp.aspect);
  const px = Buffer.alloc(width * height * 4, 0);
  const inside = artStamp(ART, { x: 0, y: 0, w: width, h: height });
  const step = 1 / SS;
  const samples = SS * SS;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          if (inside(x + (sx + 0.5) * step, y + (sy + 0.5) * step)) hits += 1;
        }
      }
      if (hits > 0) {
        const i = (y * width + x) * 4;
        px[i] = 255;
        px[i + 1] = 255;
        px[i + 2] = 255;
        px[i + 3] = Math.round((hits / samples) * 255);
      }
    }
  }
  return { png: encodePng(width, height, px), width, height };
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
  const png = encodePng(size, size, render(size, scene));
  writeFileSync(join(OUT_DIR, name), png);
  console.log(`${name.padEnd(26)} ${size}x${size}  ${(png.length / 1024).toFixed(1)} kB`);
}

// máscara que o app usa nos vereditos (vai pelo bundle, não pelo public/)
const mask = renderMask(256);
mkdirSync(MASK_DIR, { recursive: true });
writeFileSync(join(MASK_DIR, 'bike-mark.png'), mask.png);
console.log(
  `bike-mark.png${' '.repeat(13)} ${mask.width}x${mask.height}  ${(
    mask.png.length / 1024
  ).toFixed(1)} kB`,
);
