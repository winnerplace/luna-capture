import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFilename, sanitizeFilename } from '../src/shared/filename.js';

const date = new Date(2026, 11, 7, 14, 3, 9);

test('buildFilename: 호스트, 경로, 시각을 밑줄로 잇는다', () => {
  assert.equal(buildFilename({ url: 'https://www.example.com/docs/getting-started', date, ext: 'png' }), 'example.com_docs-getting-started_2026-12-07_140309.png');
});

test('buildFilename: 경로가 루트인 경우 경로 조각을 뺀다', () => {
  assert.equal(buildFilename({ url: 'https://example.com/', date, ext: 'jpg' }), 'example.com_2026-12-07_140309.jpg');
});

test('buildFilename: 한글 경로는 디코딩해서 남긴다', () => {
  assert.equal(buildFilename({ url: 'https://example.com/%EC%9A%94%EA%B8%88%EC%A0%9C', date, ext: 'png' }), 'example.com_요금제_2026-12-07_140309.png');
});

test('buildFilename: URL을 해석하지 못하는 경우 capture를 이름으로 쓴다', () => {
  assert.equal(buildFilename({ url: '', date, ext: 'pdf' }), 'capture_2026-12-07_140309.pdf');
});

test('sanitizeFilename: 경로 구분자와 금지 문자를 하이픈으로 바꾸고 확장자를 형식에 맞춘다', () => {
  assert.equal(sanitizeFilename('../a/b:c.png', 'jpg'), 'a-b-c.jpg');
});

test('sanitizeFilename: 이름이 비어 있는 경우 luna-capture를 쓴다', () => {
  assert.equal(sanitizeFilename('  ', 'png'), 'luna-capture.png');
});
