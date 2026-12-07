import { buildPdfFromJpeg, pdfPageSize } from './pdf.js';

export const FORMATS = Object.freeze({
  png: { mime: 'image/png', ext: 'png', label: 'PNG' },
  jpg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG' },
  pdf: { mime: 'application/pdf', ext: 'pdf', label: 'PDF' },
});

const JPEG_QUALITY = 0.92;

export function canvasToBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas.toBlob returned null'))), type, quality);
  });
}

export async function exportImage(source, { format, scale = 1, cssScale = 1 }) {
  if (format === 'png' && scale === 1) return canvasToBlob(source, 'image/png');

  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (format !== 'png') {
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);

  if (format === 'png') return canvas.convertToBlob({ type: 'image/png' });
  const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
  if (format === 'jpg') return jpeg;

  const page = pdfPageSize(source.width / cssScale, source.height / cssScale);
  const pdf = buildPdfFromJpeg(new Uint8Array(await jpeg.arrayBuffer()), {
    pixelWidth: width,
    pixelHeight: height,
    pageWidth: page.width,
    pageHeight: page.height,
  });
  return new Blob([pdf], { type: FORMATS.pdf.mime });
}

export async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = '';
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunkSize));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}
