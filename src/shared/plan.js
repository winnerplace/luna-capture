export const MAX_CANVAS_SIDE = 32767;
export const MAX_CANVAS_AREA = 268435456;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function planScrollStops({ top, height, viewportHeight, maxScrollY }) {
  if (!(viewportHeight > 0)) throw new RangeError('viewportHeight must be positive');
  const bottom = top + height;
  const limit = Math.max(0, maxScrollY);
  const stops = [];
  let y = clamp(top, 0, limit);
  for (;;) {
    stops.push(y);
    if (y + viewportHeight >= bottom || y >= limit) return stops;
    y = Math.min(y + viewportHeight, limit);
  }
}

export function visibleSlice({ scrollY, viewportHeight, top, height }) {
  const start = Math.max(scrollY, top);
  const end = Math.min(scrollY + viewportHeight, top + height);
  if (end <= start) return null;
  return { srcY: start - scrollY, destY: start - top, height: end - start };
}

export function fitRegion({ width, height }, scale) {
  const maxSide = Math.floor(MAX_CANVAS_SIDE / scale);
  const fittedWidth = Math.min(width, maxSide);
  const maxHeightByArea = Math.floor(MAX_CANVAS_AREA / (fittedWidth * scale * scale));
  const fittedHeight = Math.min(height, maxSide, maxHeightByArea);
  return {
    width: fittedWidth,
    height: fittedHeight,
    truncated: fittedHeight < height || fittedWidth < width,
  };
}

export function regionFor(kind, rect, metrics) {
  if (kind === 'full') {
    return {
      left: metrics.scrollX,
      top: 0,
      width: metrics.viewportWidth,
      height: metrics.documentHeight,
      scrollX: metrics.scrollX,
    };
  }
  const fitsNow = rect.left >= metrics.scrollX && rect.left + rect.width <= metrics.scrollX + metrics.viewportWidth;
  const scrollX = fitsNow ? metrics.scrollX : clamp(Math.floor(rect.left), 0, Math.max(0, metrics.maxScrollX));
  const left = Math.max(rect.left, scrollX);
  const right = Math.min(rect.left + rect.width, scrollX + metrics.viewportWidth);
  const top = Math.max(0, rect.top);
  const bottom = Math.min(rect.top + rect.height, metrics.documentHeight);
  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    scrollX,
  };
}
