import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPdfFromJpeg, pdfPageSize } from '../src/shared/pdf.js';

const latin1 = (bytes) => Buffer.from(bytes).toString('latin1');

test('pdfPageSize: CSS 픽셀을 0.75pt로 바꾼다', () => {
  assert.deepEqual(pdfPageSize(1280, 800), { width: 960, height: 600 });
});

test('pdfPageSize: 14400pt를 넘는 경우 비율을 지킨 채 줄인다', () => {
  const size = pdfPageSize(1280, 40000);
  assert.equal(size.height, 14400);
  assert.ok(Math.abs(size.width / size.height - 1280 / 40000) < 1e-9);
});

test('buildPdfFromJpeg: xref의 각 오프셋이 해당 객체 시작 위치를 가리킨다', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const text = latin1(buildPdfFromJpeg(jpeg, { pixelWidth: 2, pixelHeight: 3, pageWidth: 1.5, pageHeight: 2.25 }));

  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF\n'));

  const startxref = Number(text.match(/startxref\n(\d+)\n/)[1]);
  assert.equal(text.slice(startxref, startxref + 4), 'xref');

  const offsets = [...text.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
  assert.equal(offsets.length, 5);
  offsets.forEach((offset, index) => assert.equal(text.slice(offset, offset + `${index + 1} 0 obj`.length), `${index + 1} 0 obj`));
});

test('buildPdfFromJpeg: 이미지 객체에 JPEG 길이와 픽셀 크기를 기록한다', () => {
  const jpeg = new Uint8Array(10).fill(7);
  const text = latin1(buildPdfFromJpeg(jpeg, { pixelWidth: 640, pixelHeight: 480, pageWidth: 480, pageHeight: 360 }));
  assert.match(text, /\/Width 640 \/Height 480 .*\/Filter \/DCTDecode \/Length 10 >>/);
  assert.match(text, /\/MediaBox \[0 0 480 360\]/);
});
