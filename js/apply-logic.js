// Lógica pura (sin DOM ni pdf-lib) de Dividir, PDF a imágenes, Marca de agua, Superposición y Firma visual.
import { formatPageRange, parsePageRange } from './pdf-operations.js';
import { APPLY_LIMITS } from './apply-config.js';

const radians = degrees => degrees * Math.PI / 180;

// ---------- Dividir ----------
export function splitGroups(mode, value, count) {
  if (mode === 'each') return Array.from({ length: count }, (_, index) => [index]);
  if (mode === 'every') {
    const size = Number(value);
    if (!/^\d+$/.test(String(value).trim()) || !Number.isSafeInteger(size) || size < 1) {
      throw new Error('Escribe cuántas páginas tendrá cada archivo, por ejemplo 5.');
    }
    const groups = [];
    for (let first = 0; first < count; first += size) {
      groups.push(Array.from({ length: Math.min(size, count - first) }, (_, offset) => first + offset));
    }
    return groups;
  }
  if (mode !== 'ranges') throw new Error('Elige cómo dividir el PDF.');
  return splitRanges(value, count);
}

function parseGroup(part, count) {
  const group = parsePageRange(part, count);
  if (!group.length) throw new Error('Hay un tramo vacío. Escribe rangos como 1–3, 4–7, 8.');
  return group;
}

// Cada coma es un archivo: «1–3, 4–7, 8» produce tres PDF.
export function splitRanges(value, count) {
  const parts = String(value).split(',');
  if (!String(value).trim()) throw new Error('Escribe al menos un rango, por ejemplo 1–3, 4–7, 8.');
  return parts.map(part => parseGroup(part, count));
}

export function partName(base, group, index, total) {
  const width = String(total).length;
  const pages = formatPageRange(group).replace(/–/g, '-').replace(/, /g, '_');
  return `${base}-${String(index + 1).padStart(Math.max(2, width), '0')}-pag-${pages}.pdf`;
}

export function describeParts(groups) {
  return groups.map((group, index) => `Archivo ${index + 1}: páginas ${formatPageRange(group)}`);
}

// ---------- PDF a imágenes ----------
export function imagePlan(sizes, dpi, limits = APPLY_LIMITS) {
  if (!limits.dpi.includes(dpi)) throw new Error('Elige una resolución disponible.');
  const scale = dpi / 72;
  let total = 0;
  const plan = sizes.map(({ width, height }, index) => {
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (w > limits.imageSide || h > limits.imageSide || w * h > limits.imagePixels) {
      throw new Error(`La página ${index + 1} sería demasiado grande a ${dpi} ppp (${w} × ${h} px). Elige una resolución menor.`);
    }
    total += w * h;
    return { width: w, height: h, scale };
  });
  if (total > limits.totalPixels) {
    throw new Error('Las páginas elegidas suman demasiados píxeles. Elige menos páginas o una resolución menor.');
  }
  return plan;
}

export function imageName(base, index, total, extension) {
  return `${base}-pagina-${String(index + 1).padStart(Math.max(3, String(total).length), '0')}.${extension}`;
}

// ---------- Marca de agua ----------
// page: tamaño visible {width, height}; ratio = ancho/alto de la marca; size = fracción del ancho de página.
// Devuelve la esquina inferior izquierda de la marca sin girar y su ángulo, en coordenadas de la página visible.
export function placeStamp(page, ratio, { size, angle, position }) {
  const margin = .05;
  let width = Math.max(1, size * page.width), height = width / ratio;
  const cos = Math.abs(Math.cos(radians(angle))), sin = Math.abs(Math.sin(radians(angle)));
  let boxWidth = width * cos + height * sin, boxHeight = width * sin + height * cos;
  const room = { width: page.width * (position === 'center' ? 1 : 1 - margin), height: page.height * (position === 'center' ? 1 : 1 - margin) };
  const fit = Math.min(1, room.width / boxWidth, room.height / boxHeight);
  if (fit < 1) { width *= fit; height *= fit; boxWidth *= fit; boxHeight *= fit; }
  const gapX = page.width * margin, gapY = page.height * margin;
  const centerX = position === 'center' ? page.width / 2 : position[1] === 'l' ? gapX + boxWidth / 2 : page.width - gapX - boxWidth / 2;
  const centerY = position === 'center' ? page.height / 2 : position[0] === 't' ? page.height - gapY - boxHeight / 2 : gapY + boxHeight / 2;
  const c = Math.cos(radians(angle)), s = Math.sin(radians(angle));
  return {
    x: centerX - (width / 2 * c - height / 2 * s),
    y: centerY - (width / 2 * s + height / 2 * c),
    width, height, angle, centerX, centerY, boxWidth, boxHeight
  };
}

export function readStampOptions(raw) {
  const opacity = Number(raw.opacity), angle = Number(raw.angle), size = Number(raw.size);
  if (!(opacity >= 5 && opacity <= 100)) throw new Error('La opacidad va del 5 % al 100 %.');
  if (!(angle >= -90 && angle <= 90)) throw new Error('El ángulo va de −90° a 90°.');
  if (!(size >= 10 && size <= 100)) throw new Error('El tamaño va del 10 % al 100 % del ancho de la página.');
  if (!['center', 'tl', 'tr', 'bl', 'br'].includes(raw.position)) throw new Error('Elige una posición.');
  if (!['gray', 'red', 'blue', 'black'].includes(raw.color)) throw new Error('Elige un color.');
  if (raw.kind === 'text') {
    const text = String(raw.text ?? '').trim();
    if (!text) throw new Error('Escribe el texto de la marca de agua.');
    if (text.length > APPLY_LIMITS.stampText) throw new Error(`El texto admite hasta ${APPLY_LIMITS.stampText} caracteres.`);
    if (!WIN_ANSI_TEXT.test(text)) {
      throw new Error('El texto solo admite letras latinas, números y signos habituales. Quita emojis, saltos de línea o caracteres de otros alfabetos.');
    }
    return { ...raw, text, opacity: opacity / 100, angle, size: size / 100 };
  }
  if (raw.kind !== 'image' || !raw.image) throw new Error('Elige una imagen PNG o JPG para la marca.');
  return { ...raw, opacity: opacity / 100, angle, size: size / 100 };
}

// Helvetica estándar admite WinAnsi: latín básico y Latin-1 más € y las comillas y rayas tipográficas.
export const WIN_ANSI_TEXT = /^[\u0020-\u007E\u00A0-\u00FF\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]+$/;

export const STAMP_COLORS = { gray: [.5, .5, .5], red: [.8, .1, .1], blue: [.1, .25, .75], black: [0, 0, 0] };

// ---------- Superposición ----------
// positions: páginas del documento base (0-based). repeat: usar siempre la primera página del segundo PDF.
export function overlayPairs(positions, sourceCount, repeat) {
  const pairs = [];
  for (const page of positions) {
    const source = repeat ? 0 : page;
    if (source < sourceCount) pairs.push({ page, source });
  }
  return pairs;
}

// base y overlay: tamaño visible {width, height} (ya girado). Devuelve el origen, la escala y el ángulo
// del objeto incrustado en coordenadas visibles de la página base.
export function overlayLayout(base, baseRotation, overlay, overlayRotation) {
  const scale = Math.min(base.width / overlay.width, base.height / overlay.height);
  const x = (base.width - overlay.width * scale) / 2, y = (base.height - overlay.height * scale) / 2;
  const w = overlay.width * scale, h = overlay.height * scale;
  const origin = { 0: [x, y], 90: [x, y + h], 180: [x + w, y + h], 270: [x + w, y] }[overlayRotation];
  if (!origin) throw new Error('El giro de la página superpuesta no es válido.');
  return { x: origin[0], y: origin[1], scale, angle: ((baseRotation - overlayRotation) % 360 + 360) % 360 };
}

// ---------- Firma visual ----------
// Devuelve el rectángulo con píxeles visibles (alfa > 8) o null si el lienzo está vacío.
export function trimBounds(data, width, height) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

// placement: fracciones de la página visible. x, y = esquina superior izquierda; width = fracción del ancho.
export function clampPlacement(placement, ratio, page) {
  const width = Math.min(Math.max(placement.width, .05), .8);
  const height = width * page.width / ratio / page.height;
  const fit = height > 1 ? 1 / height : 1;
  const w = width * fit, h = height * fit;
  return { width: w, x: Math.min(Math.max(placement.x, 0), 1 - w), y: Math.min(Math.max(placement.y, 0), 1 - h) };
}

// Rectángulo en puntos de la página visible, con el origen abajo a la izquierda.
export function signatureRect(placement, ratio, page) {
  const width = placement.width * page.width, height = width / ratio;
  return { x: placement.x * page.width, y: page.height - placement.y * page.height - height, width, height };
}
