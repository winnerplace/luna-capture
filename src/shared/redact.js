import { createRandom, secureMosaic } from './mosaic.js';

const PADDING_CSS_PX = 2;
const BLOCK_CSS_PX = 10;

export function projectMatches(matches, { left, width, srcY, destY, height, scale, padding = PADDING_CSS_PX }) {
  const items = [];
  for (const match of matches) {
    const rects = [];
    for (const rect of match.rects) {
      const x1 = Math.max(rect.x - padding, left);
      const x2 = Math.min(rect.x + rect.width + padding, left + width);
      const y1 = Math.max(rect.y - padding, srcY);
      const y2 = Math.min(rect.y + rect.height + padding, srcY + height);
      if (x2 <= x1 || y2 <= y1) continue;
      rects.push({
        x: Math.floor((x1 - left) * scale),
        y: Math.floor((y1 - srcY + destY) * scale),
        width: Math.ceil((x2 - x1) * scale),
        height: Math.ceil((y2 - y1) * scale),
      });
    }
    if (rects.length) items.push({ kind: match.kind, hint: match.hint, rects });
  }
  return items;
}

export function clipRect(rect, canvasWidth, canvasHeight, offset = { x: 0, y: 0 }) {
  const x = Math.max(0, rect.x - offset.x);
  const y = Math.max(0, rect.y - offset.y);
  const right = Math.min(canvasWidth, rect.x - offset.x + rect.width);
  const bottom = Math.min(canvasHeight, rect.y - offset.y + rect.height);
  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}

export function redactionBlock(scale) {
  return Math.max(6, Math.round(BLOCK_CSS_PX * scale));
}

export function obscureRect(context, rect, { block, seed }) {
  const pixels = context.getImageData(rect.x, rect.y, rect.width, rect.height);
  secureMosaic(pixels.data, rect.width, rect.height, block, createRandom(seed));
  context.putImageData(pixels, rect.x, rect.y);
}

export function rectSeed(seed, itemIndex, rectIndex) {
  return (seed + itemIndex * 7919 + rectIndex * 104729) >>> 0;
}

export function applyRedactions(context, items, { scale, seed, offset, enabled } = {}) {
  const block = redactionBlock(scale ?? 1);
  const { width, height } = context.canvas;
  items.forEach((item, itemIndex) => {
    if (enabled && !enabled[itemIndex]) return;
    item.rects.forEach((rect, rectIndex) => {
      const clipped = clipRect(rect, width, height, offset);
      if (clipped) obscureRect(context, clipped, { block, seed: rectSeed(seed ?? 1, itemIndex, rectIndex) });
    });
  });
}
