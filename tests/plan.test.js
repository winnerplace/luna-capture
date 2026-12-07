import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CANVAS_SIDE, fitRegion, planScrollStops, regionFor, visibleSlice } from '../src/shared/plan.js';

test('planScrollStops: 문서가 뷰포트보다 짧은 경우 0 한 곳에서만 찍는다', () => {
  assert.deepEqual(planScrollStops({ top: 0, height: 500, viewportHeight: 800, maxScrollY: 0 }), [0]);
});

test('planScrollStops: 마지막 구간은 maxScrollY로 맞춘다', () => {
  assert.deepEqual(planScrollStops({ top: 0, height: 2000, viewportHeight: 800, maxScrollY: 1200 }), [0, 800, 1200]);
});

test('planScrollStops: 문서 아래쪽 요소는 maxScrollY 한 곳에서 찍는다', () => {
  assert.deepEqual(planScrollStops({ top: 1900, height: 80, viewportHeight: 800, maxScrollY: 1200 }), [1200]);
});

test('planScrollStops: 뷰포트보다 긴 요소는 요소 상단부터 이어 찍는다', () => {
  assert.deepEqual(planScrollStops({ top: 300, height: 1500, viewportHeight: 800, maxScrollY: 5000 }), [300, 1100]);
});

test('planScrollStops: viewportHeight가 0인 경우 RangeError를 던진다', () => {
  assert.throws(() => planScrollStops({ top: 0, height: 100, viewportHeight: 0, maxScrollY: 0 }), RangeError);
});

test('visibleSlice: 스크롤 위치와 영역이 겹치는 부분의 원본 y와 대상 y를 돌려준다', () => {
  assert.deepEqual(visibleSlice({ scrollY: 1200, viewportHeight: 800, top: 0, height: 2000 }), { srcY: 0, destY: 1200, height: 800 });
  assert.deepEqual(visibleSlice({ scrollY: 1200, viewportHeight: 800, top: 1900, height: 80 }), { srcY: 700, destY: 0, height: 80 });
});

test('visibleSlice: 겹치는 부분이 없는 경우 null을 돌려준다', () => {
  assert.equal(visibleSlice({ scrollY: 0, viewportHeight: 800, top: 900, height: 100 }), null);
});

test('fitRegion: 캔버스 한 변 한도를 넘는 경우 높이를 자르고 truncated를 표시한다', () => {
  const result = fitRegion({ width: 1280, height: 40000 }, 2);
  assert.equal(result.height, Math.floor(MAX_CANVAS_SIDE / 2));
  assert.equal(result.truncated, true);
});

test('fitRegion: 한도 안쪽인 경우 크기를 그대로 둔다', () => {
  assert.deepEqual(fitRegion({ width: 1280, height: 5000 }, 2), { width: 1280, height: 5000, truncated: false });
});

const metrics = { scrollX: 0, viewportWidth: 1280, documentHeight: 6000, maxScrollX: 0 };

test('regionFor: 전체 페이지는 뷰포트 너비와 문서 전체 높이를 쓴다', () => {
  assert.deepEqual(regionFor('full', null, metrics), { left: 0, top: 0, width: 1280, height: 6000, scrollX: 0 });
});

test('regionFor: 요소가 뷰포트 오른쪽을 넘는 경우 너비를 뷰포트 안으로 자른다', () => {
  const region = regionFor('element', { left: 1000, top: 100, width: 600, height: 200 }, metrics);
  assert.equal(region.width, 280);
  assert.equal(region.height, 200);
});
