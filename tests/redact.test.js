import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipRect, projectMatches } from '../src/shared/redact.js';
import { createRandom, pixelate, secureMosaic } from '../src/shared/mosaic.js';

const frame = { left: 0, width: 1280, srcY: 0, destY: 0, height: 800, scale: 2, padding: 0 };

test('projectMatches: 뷰포트 좌표를 배율을 곱한 캔버스 좌표로 바꾼다', () => {
  const [item] = projectMatches([{ kind: 'email', hint: 'a***b', rects: [{ x: 10, y: 20, width: 100, height: 16 }] }], frame);
  assert.deepEqual(item, { kind: 'email', hint: 'a***b', rects: [{ x: 20, y: 40, width: 200, height: 32 }] });
});

test('projectMatches: 이번 구간에서 그린 범위 밖의 부분은 잘라낸다', () => {
  const options = { ...frame, srcY: 700, destY: 1500, height: 100 };
  const [item] = projectMatches([{ kind: 'phone', hint: '', rects: [{ x: 0, y: 680, width: 50, height: 40 }] }], options);
  assert.deepEqual(item.rects, [{ x: 0, y: 3000, width: 100, height: 40 }]);
});

test('projectMatches: 범위와 겹치지 않는 경우 항목을 만들지 않는다', () => {
  assert.deepEqual(projectMatches([{ kind: 'card', hint: '', rects: [{ x: 0, y: 900, width: 10, height: 10 }] }], frame), []);
});

test('projectMatches: 캡처 영역 왼쪽 밖의 부분은 잘라내고 영역 기준으로 옮긴다', () => {
  const [item] = projectMatches([{ kind: 'rrn', hint: '', rects: [{ x: 90, y: 0, width: 30, height: 10 }] }], { ...frame, left: 100, width: 200, scale: 1 });
  assert.deepEqual(item.rects, [{ x: 0, y: 0, width: 20, height: 10 }]);
});

test('clipRect: 자르기 오프셋을 빼고 캔버스 밖은 잘라낸다', () => {
  assert.deepEqual(clipRect({ x: 50, y: 50, width: 100, height: 100 }, 120, 120, { x: 40, y: 40 }), { x: 10, y: 10, width: 100, height: 100 });
  assert.deepEqual(clipRect({ x: 50, y: 50, width: 100, height: 100 }, 80, 80, { x: 0, y: 0 }), { x: 50, y: 50, width: 30, height: 30 });
  assert.equal(clipRect({ x: 0, y: 0, width: 10, height: 10 }, 100, 100, { x: 20, y: 20 }), null);
});

function striped(width, height, phase) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const on = (i + phase) % 2 === 0;
    data.set(on ? [0, 0, 0, 255] : [200, 200, 200, 255], i * 4);
  }
  return data;
}

test('secureMosaic: 평균이 같은 경우 원래 무늬와 상관없이 같은 결과를 만든다', () => {
  const a = secureMosaic(striped(8, 8, 0), 8, 8, 4, createRandom(7));
  const b = secureMosaic(striped(8, 8, 1), 8, 8, 4, createRandom(7));
  assert.deepEqual(Array.from(a), Array.from(b));
});

test('secureMosaic: 블록 안은 한 가지 색으로 채운다', () => {
  const data = secureMosaic(striped(4, 4, 0), 4, 4, 4, createRandom(3));
  const first = Array.from(data.subarray(0, 4));
  for (let i = 0; i < 16; i += 1) assert.deepEqual(Array.from(data.subarray(i * 4, i * 4 + 4)), first);
});

test('createRandom: 같은 시드인 경우 같은 수열을 만든다', () => {
  const a = createRandom(42);
  const b = createRandom(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('pixelate: noise를 주는 경우 블록 안은 여전히 한 가지 색이다', () => {
  const data = striped(4, 4, 0);
  pixelate(data, 4, 4, 4, { noise: 24, random: createRandom(5) });
  const first = Array.from(data.subarray(0, 4));
  for (let i = 0; i < 16; i += 1) assert.deepEqual(Array.from(data.subarray(i * 4, i * 4 + 4)), first);
});
