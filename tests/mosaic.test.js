import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pixelate } from '../src/shared/mosaic.js';

function image(width, height, pixel) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(pixel(x, y), (y * width + x) * 4);
  }
  return data;
}

const at = (data, width, x, y) => Array.from(data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4));

test('pixelate: 블록 안의 픽셀을 블록 평균색 하나로 채운다', () => {
  const data = image(2, 2, (x, y) => ((x + y) % 2 === 0 ? [0, 0, 0, 255] : [200, 100, 50, 255]));
  pixelate(data, 2, 2, 2);
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.deepEqual(at(data, 2, x, y), [100, 50, 25, 255]);
});

test('pixelate: 블록끼리는 서로의 색을 섞지 않는다', () => {
  const data = image(4, 2, (x) => (x < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
  pixelate(data, 4, 2, 2);
  assert.deepEqual(at(data, 4, 1, 1), [255, 0, 0, 255]);
  assert.deepEqual(at(data, 4, 2, 0), [0, 0, 255, 255]);
});

test('pixelate: 크기가 블록으로 나누어떨어지지 않는 경우 가장자리 블록은 남은 픽셀만 평균낸다', () => {
  const data = image(3, 1, (x) => [x === 2 ? 90 : 30, 0, 0, 255]);
  pixelate(data, 3, 1, 2);
  assert.deepEqual(at(data, 3, 0, 0), [30, 0, 0, 255]);
  assert.deepEqual(at(data, 3, 2, 0), [90, 0, 0, 255]);
});

test('pixelate: 블록 크기가 1 미만인 경우 1로 보고 이미지를 그대로 둔다', () => {
  const data = image(2, 1, (x) => [x * 100, 0, 0, 255]);
  pixelate(data, 2, 1, 0);
  assert.deepEqual(at(data, 2, 1, 0), [100, 0, 0, 255]);
});
