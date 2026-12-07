export function pixelate(data, width, height, block) {
  const size = Math.max(1, Math.floor(block));
  for (let top = 0; top < height; top += size) {
    const rows = Math.min(size, height - top);
    for (let left = 0; left < width; left += size) {
      const cols = Math.min(size, width - left);
      const sums = [0, 0, 0, 0];
      for (let y = top; y < top + rows; y += 1) {
        for (let index = (y * width + left) * 4, end = index + cols * 4; index < end; index += 4) {
          sums[0] += data[index];
          sums[1] += data[index + 1];
          sums[2] += data[index + 2];
          sums[3] += data[index + 3];
        }
      }
      const count = rows * cols;
      const average = sums.map((sum) => Math.round(sum / count));
      for (let y = top; y < top + rows; y += 1) {
        for (let index = (y * width + left) * 4, end = index + cols * 4; index < end; index += 4) {
          data[index] = average[0];
          data[index + 1] = average[1];
          data[index + 2] = average[2];
          data[index + 3] = average[3];
        }
      }
    }
  }
  return data;
}
