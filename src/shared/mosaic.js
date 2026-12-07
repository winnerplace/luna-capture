export function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function forEachBlock(width, height, block, visit) {
  const size = Math.max(1, Math.floor(block));
  for (let top = 0; top < height; top += size) {
    const rows = Math.min(size, height - top);
    for (let left = 0; left < width; left += size) {
      visit(top, left, rows, Math.min(size, width - left));
    }
  }
}

function paintBlock(data, width, top, left, rows, cols, color) {
  for (let y = top; y < top + rows; y += 1) {
    for (let index = (y * width + left) * 4, end = index + cols * 4; index < end; index += 4) {
      data[index] = color[0];
      data[index + 1] = color[1];
      data[index + 2] = color[2];
      data[index + 3] = color[3];
    }
  }
}

function averageOf(data, width, top, left, rows, cols) {
  const sums = [0, 0, 0, 0];
  for (let y = top; y < top + rows; y += 1) {
    for (let index = (y * width + left) * 4, end = index + cols * 4; index < end; index += 4) {
      sums[0] += data[index];
      sums[1] += data[index + 1];
      sums[2] += data[index + 2];
      sums[3] += data[index + 3];
    }
  }
  return sums.map((sum) => Math.round(sum / (rows * cols)));
}

const clampByte = (value) => Math.min(255, Math.max(0, Math.round(value)));
const jitter = (random, amount) => (random() * 2 - 1) * amount;

export function pixelate(data, width, height, block, { noise = 0, random = Math.random } = {}) {
  forEachBlock(width, height, block, (top, left, rows, cols) => {
    const average = averageOf(data, width, top, left, rows, cols);
    const shift = noise ? jitter(random, noise) : 0;
    const color = [clampByte(average[0] + shift), clampByte(average[1] + shift), clampByte(average[2] + shift), average[3]];
    paintBlock(data, width, top, left, rows, cols, color);
  });
  return data;
}

export function secureMosaic(data, width, height, block, random) {
  const mean = averageOf(data, width, 0, 0, height, width);
  forEachBlock(width, height, block, (top, left, rows, cols) => {
    const shade = jitter(random, 28);
    const color = [
      clampByte(mean[0] + shade + jitter(random, 8)),
      clampByte(mean[1] + shade + jitter(random, 8)),
      clampByte(mean[2] + shade + jitter(random, 8)),
      255,
    ];
    paintBlock(data, width, top, left, rows, cols, color);
  });
  return data;
}
