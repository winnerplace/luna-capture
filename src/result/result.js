import { getCapture, listCaptures } from '../shared/db.js';
import { FORMATS, exportImage } from '../shared/export.js';
import { buildFilename, sanitizeFilename } from '../shared/filename.js';
import { pixelate } from '../shared/mosaic.js';
import { applyRedactions, clipRect, obscureRect, rectSeed, redactionBlock } from '../shared/redact.js';
import '../content/pii.js';

const FRESH_WINDOW_MS = 60_000;
const HISTORY_LIMIT = 10;
const PEN_COLOR = '#FF3B30';
const MASK_COLOR = '#15171A';
const MOSAIC_BLOCK_CSS_PX = 12;
const MASK_STYLE_KEY = 'luna-capture:mask-style';
const MOSAIC_NOISE = 24;
const KIND_LABELS = globalThis.LunaPii.KIND_LABELS;

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const context = canvas.getContext('2d', { willReadFrequently: true });
const wrap = $('canvas-wrap');
const marquee = $('marquee');
const params = new URLSearchParams(location.search);

const state = {
  record: null,
  format: 'png',
  scale: 'native',
  tool: null,
  maskStyle: readMaskStyle(),
  original: null,
  offset: { x: 0, y: 0 },
  redactionEnabled: [],
  history: [],
  drag: null,
  objectUrls: [],
};

init().catch((error) => {
  console.error('[luna-capture]', error);
  setStatus('캡처를 불러오지 못했습니다', 'error');
});

async function init() {
  const id = params.get('id');
  const record = id ? await getCapture(id) : (await listCaptures(1))[0];
  await renderRecent(record?.id);
  if (!record) {
    $('empty').hidden = false;
    return;
  }
  state.record = record;
  state.format = FORMATS[record.format] ? record.format : 'png';

  state.original = await createImageBitmap(record.blob);
  canvas.width = state.original.width;
  canvas.height = state.original.height;
  context.drawImage(state.original, 0, 0);
  const redactions = record.redactions ?? [];
  const applied = record.redactionApplied ?? true;
  state.redactionEnabled = redactions.map(() => applied);
  if (applied && redactions.length) {
    applyRedactions(context, redactions, { scale: record.scale, seed: record.redactionSeed, offset: state.offset });
  }
  renderRedactions();

  renderHeader();
  renderDetails();
  wrap.hidden = false;
  $('details').hidden = false;
  fitCanvas();
  bindEvents();

  if (params.get('copy') === '1') await copyToClipboard();
}

function renderHeader() {
  const { record } = state;
  $('kind-label').textContent = record.kind === 'element' ? '요소 캡처' : '전체 페이지 캡처';
  if (record.selector) {
    $('selector').textContent = record.selector;
    $('selector').hidden = false;
  }
  const fresh = Date.now() - record.createdAt < FRESH_WINDOW_MS && params.has('id');
  $('done').hidden = !fresh;
  $('again').textContent = record.kind === 'element' ? '다른 요소 다시 고르기' : '페이지 다시 캡처';
  if (record.truncated) {
    setStatus(`페이지가 너무 길어 위에서부터 ${Math.round(record.height / record.scale)}px까지만 담았습니다`, 'info');
  }
  document.title = `${record.title || '캡처 결과'} · 루나 캡쳐`;
}

function renderDetails() {
  const { record } = state;
  $('filename').value = buildFilename({ url: record.url, date: new Date(record.createdAt), ext: FORMATS[state.format].ext });
  $('info-source').textContent = record.url ? displayUrl(record.url) : '알 수 없음';
  if (record.url) $('info-source').href = record.url;
  $('info-time').textContent = new Date(record.createdAt).toLocaleString('ko-KR');
  if (record.scale > 1) {
    $('scale-field').hidden = false;
    $('scale-native').textContent = `${formatScale(record.scale)}x 원본`;
  }
  renderSize();
  renderSegments();
}

function renderSize() {
  const factor = exportScale();
  const width = Math.round(canvas.width * factor);
  const height = Math.round(canvas.height * factor);
  $('info-size').textContent = `${width} × ${height} px`;
}

function renderSegments() {
  for (const group of document.querySelectorAll('.segmented[data-group]')) {
    const value = state[group.dataset.group];
    for (const button of group.querySelectorAll('button[data-value]')) {
      button.setAttribute('aria-pressed', String(button.dataset.value === value));
    }
  }
}

function formatScale(scale) {
  return Number.isInteger(scale) ? String(scale) : scale.toFixed(1);
}

function displayUrl(url) {
  try {
    const { host, pathname } = new URL(url);
    return `${host}${pathname === '/' ? '' : pathname}`;
  } catch {
    return url;
  }
}

function exportScale() {
  return state.scale === '1' ? 1 / state.record.scale : 1;
}

function fitCanvas() {
  if (!state.record) return;
  const stage = $('stage');
  const style = getComputedStyle(stage);
  const available = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const natural = canvas.width / state.record.scale;
  const width = Math.max(1, Math.min(natural, available));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${(width / canvas.width) * canvas.height}px`;
  $('zoom').textContent = `${Math.round((width / natural) * 100)}%`;
}

function bindEvents() {
  window.addEventListener('resize', fitCanvas);

  for (const tool of document.querySelectorAll('.tool[data-tool]')) {
    tool.addEventListener('click', () => setTool(state.tool === tool.dataset.tool ? null : tool.dataset.tool));
  }
  $('undo').addEventListener('click', undo);
  $('redactions-switch').addEventListener('click', toggleAllRedactions);
  $('mask-options').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-mask-style]');
    if (button) setMaskStyle(button.dataset.maskStyle, { announce: true });
  });
  setMaskStyle(state.maskStyle);

  for (const group of document.querySelectorAll('.segmented[data-group]')) {
    group.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-value]');
      if (!button) return;
      state[group.dataset.group] = button.dataset.value;
      if (group.dataset.group === 'format') {
        $('filename').value = sanitizeFilename($('filename').value, FORMATS[state.format].ext);
      }
      renderSegments();
      renderSize();
    });
  }

  $('download').addEventListener('click', download);
  $('copy').addEventListener('click', copyToClipboard);
  $('again').addEventListener('click', captureAgain);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', cancelDrag);

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && document.activeElement?.tagName !== 'INPUT') {
      event.preventDefault();
      undo();
    } else if (event.key === 'Escape') {
      cancelDrag();
      setTool(null);
    }
  });
}

function setTool(tool) {
  state.tool = tool;
  wrap.dataset.tool = tool ?? '';
  for (const button of document.querySelectorAll('.tool[data-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
  }
  $('mask-options').hidden = tool !== 'mask';
}

function readMaskStyle() {
  try {
    return localStorage.getItem(MASK_STYLE_KEY) === 'mosaic' ? 'mosaic' : 'fill';
  } catch {
    return 'fill';
  }
}

function setMaskStyle(style, { announce = false } = {}) {
  state.maskStyle = style === 'mosaic' ? 'mosaic' : 'fill';
  if (announce && state.maskStyle === 'mosaic') {
    setStatus('모자이크는 원래 글자를 일부 추정할 수 있습니다. 비밀번호나 개인정보는 채우기로 가리십시오', 'info');
  }
  for (const button of document.querySelectorAll('[data-mask-style]')) {
    button.setAttribute('aria-pressed', String(button.dataset.maskStyle === state.maskStyle));
  }
  try {
    localStorage.setItem(MASK_STYLE_KEY, state.maskStyle);
  } catch {}
}

function applyMask(rect) {
  if (state.maskStyle === 'fill') {
    context.fillStyle = MASK_COLOR;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
    return;
  }
  const block = Math.max(4, Math.round(MOSAIC_BLOCK_CSS_PX * state.record.scale));
  const pixels = context.getImageData(rect.x, rect.y, rect.width, rect.height);
  pixelate(pixels.data, rect.width, rect.height, block, { noise: MOSAIC_NOISE });
  context.putImageData(pixels, rect.x, rect.y);
}

function toCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  return {
    x: Math.min(Math.max(x, 0), canvas.width),
    y: Math.min(Math.max(y, 0), canvas.height),
  };
}

function snapshot() {
  const copy = new OffscreenCanvas(canvas.width, canvas.height);
  copy.getContext('2d').drawImage(canvas, 0, 0);
  return copy;
}

function pushHistory() {
  state.history.push({ image: snapshot(), offset: { ...state.offset }, enabled: [...state.redactionEnabled] });
  if (state.history.length > HISTORY_LIMIT) state.history.shift();
  $('undo').disabled = false;
}

function undo() {
  const previous = state.history.pop();
  if (!previous) return;
  canvas.width = previous.image.width;
  canvas.height = previous.image.height;
  context.drawImage(previous.image, 0, 0);
  state.offset = previous.offset;
  state.redactionEnabled = previous.enabled;
  renderRedactions();
  $('undo').disabled = state.history.length === 0;
  fitCanvas();
  renderSize();
}

function penWidth() {
  const rect = canvas.getBoundingClientRect();
  return Math.max(2, (3 * canvas.width) / rect.width);
}

function onPointerDown(event) {
  if (!state.tool || event.button !== 0) return;
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  const point = toCanvasPoint(event);
  state.drag = { start: point, last: point, clientStart: { x: event.clientX, y: event.clientY } };
  if (state.tool === 'pen') {
    pushHistory();
    context.strokeStyle = PEN_COLOR;
    context.lineWidth = penWidth();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + 0.01, point.y);
    context.stroke();
  }
}

function onPointerMove(event) {
  if (!state.drag) return;
  const point = toCanvasPoint(event);
  if (state.tool === 'pen') {
    context.beginPath();
    context.moveTo(state.drag.last.x, state.drag.last.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    state.drag.last = point;
    return;
  }
  state.drag.last = point;
  showMarquee(state.drag.start, point);
}

function onPointerUp(event) {
  if (!state.drag) return;
  const { start } = state.drag;
  const end = toCanvasPoint(event);
  const rect = {
    x: Math.round(Math.min(start.x, end.x)),
    y: Math.round(Math.min(start.y, end.y)),
    width: Math.round(Math.abs(end.x - start.x)),
    height: Math.round(Math.abs(end.y - start.y)),
  };
  const tool = state.tool;
  cancelDrag();
  if (tool === 'pen' || rect.width < 4 || rect.height < 4) return;
  pushHistory();
  if (tool === 'mask') {
    applyMask(rect);
    return;
  }
  const source = snapshot();
  canvas.width = rect.width;
  canvas.height = rect.height;
  context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
  state.offset = { x: state.offset.x + rect.x, y: state.offset.y + rect.y };
  setTool(null);
  fitCanvas();
  renderSize();
}

function cancelDrag() {
  state.drag = null;
  marquee.hidden = true;
}

function showMarquee(start, end) {
  const scale = canvas.getBoundingClientRect().width / canvas.width;
  Object.assign(marquee.style, {
    left: `${Math.min(start.x, end.x) * scale}px`,
    top: `${Math.min(start.y, end.y) * scale}px`,
    width: `${Math.abs(end.x - start.x) * scale}px`,
    height: `${Math.abs(end.y - start.y) * scale}px`,
  });
  marquee.dataset.tool = state.tool;
  marquee.dataset.maskStyle = state.maskStyle;
  marquee.hidden = false;
}

async function withBusy(button, work) {
  button.disabled = true;
  try {
    await work();
  } finally {
    button.disabled = false;
  }
}

function download() {
  return withBusy($('download'), async () => {
    const ext = FORMATS[state.format].ext;
    const filename = sanitizeFilename($('filename').value, ext);
    $('filename').value = filename;
    try {
      const blob = await exportImage(canvas, { format: state.format, scale: exportScale(), cssScale: state.record.scale });
      const url = URL.createObjectURL(blob);
      state.objectUrls.push(url);
      await chrome.downloads.download({ url, filename });
      setStatus('다운로드 폴더에 저장했습니다');
    } catch (error) {
      console.error('[luna-capture]', error);
      setStatus('저장하지 못했습니다', 'error');
    }
  });
}

function copyToClipboard() {
  return withBusy($('copy'), async () => {
    try {
      const blob = await exportImage(canvas, { format: 'png', scale: exportScale() });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setStatus('클립보드에 복사했습니다');
    } catch (error) {
      console.error('[luna-capture]', error);
      setStatus('복사하지 못했습니다. 클립보드에 복사 버튼을 다시 누르십시오', 'error');
    }
  });
}

function captureAgain() {
  return withBusy($('again'), async () => {
    const { record } = state;
    const response = await chrome.runtime.sendMessage({
      type: 'start',
      mode: record.kind === 'element' ? 'element' : 'full',
      tabId: record.tabId,
    });
    if (!response?.ok) setStatus(response?.error ?? '원래 탭을 찾을 수 없습니다', 'error');
  });
}

function setStatus(message, tone = 'done') {
  $('status').textContent = message;
  $('status').dataset.tone = tone;
}

async function renderRecent(currentId) {
  const list = $('recent-list');
  const records = await listCaptures(6);
  list.replaceChildren();
  if (records.length === 0) {
    list.append(Object.assign(document.createElement('li'), { className: 'recent-empty', textContent: '저장된 캡처가 없습니다' }));
    return;
  }
  for (const record of records) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `?id=${encodeURIComponent(record.id)}`;
    if (record.id === currentId) link.setAttribute('aria-current', 'page');

    const image = document.createElement('img');
    image.alt = '';
    if (record.thumb) {
      const url = URL.createObjectURL(record.thumb);
      state.objectUrls.push(url);
      image.src = url;
    }

    const text = document.createElement('span');
    text.className = 'recent-text';
    const name = document.createElement('span');
    name.className = 'recent-name';
    name.textContent = record.url ? displayUrl(record.url) : record.title || '캡처';
    const meta = document.createElement('span');
    meta.className = 'recent-meta';
    meta.textContent = `${record.kind === 'element' ? '요소' : '전체 페이지'} · ${new Date(record.createdAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`;
    text.append(name, meta);

    link.append(image, text);
    item.append(link);
    list.append(item);
  }
}

window.addEventListener('pagehide', () => state.objectUrls.forEach((url) => URL.revokeObjectURL(url)));

function renderRedactions() {
  const items = state.record?.redactions;
  $('redactions').hidden = !items;
  if (!items) return;
  const active = state.redactionEnabled.filter(Boolean).length;
  const empty = items.length === 0;
  $('redactions-empty').hidden = !empty;
  $('redactions-switch').hidden = empty;
  $('redactions-switch').setAttribute('aria-checked', String(!empty && active === items.length));
  $('redactions-count').textContent = empty ? '' : `${active} / ${items.length}곳 가림`;
  const list = $('redaction-list');
  list.replaceChildren();
  items.forEach((item, index) => {
    const enabled = state.redactionEnabled[index];
    const row = document.createElement('li');
    row.dataset.enabled = String(enabled);
    const kind = document.createElement('span');
    kind.className = 'redaction-kind';
    kind.textContent = KIND_LABELS[item.kind] ?? item.kind;
    const hint = document.createElement('span');
    hint.className = 'redaction-hint mono';
    hint.textContent = item.hint;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'redaction-toggle';
    toggle.textContent = enabled ? '해제' : '다시 가리기';
    toggle.setAttribute('aria-label', `${kind.textContent} ${item.hint} ${toggle.textContent}`);
    toggle.addEventListener('click', () => toggleRedaction(index));
    row.append(kind, hint, toggle);
    list.append(row);
  });
}

function toggleRedaction(index) {
  pushHistory();
  const enable = !state.redactionEnabled[index];
  setRedaction(index, enable);
  renderRedactions();
  setStatus(enable ? '다시 가렸습니다' : '가림을 해제했습니다. 저장하기 전에 공유해도 되는 정보인지 확인하십시오', enable ? 'done' : 'info');
}

function toggleAllRedactions() {
  const items = state.record.redactions;
  const enable = state.redactionEnabled.filter(Boolean).length < items.length;
  pushHistory();
  items.forEach((_, index) => {
    if (state.redactionEnabled[index] !== enable) setRedaction(index, enable);
  });
  renderRedactions();
  setStatus(
    enable ? `개인정보 ${items.length}곳을 가렸습니다` : '이 캡처의 개인정보 가리기를 껐습니다. 저장하기 전에 공유해도 되는 정보인지 확인하십시오',
    enable ? 'done' : 'info',
  );
}

function setRedaction(index, enable) {
  const { record } = state;
  const item = record.redactions[index];
  state.redactionEnabled[index] = enable;
  const block = redactionBlock(record.scale);
  item.rects.forEach((rect, rectIndex) => {
    const clipped = clipRect(rect, canvas.width, canvas.height, state.offset);
    if (!clipped) return;
    if (enable) {
      obscureRect(context, clipped, { block, seed: rectSeed(record.redactionSeed, index, rectIndex) });
    } else {
      const { x, y, width, height } = clipped;
      context.drawImage(state.original, x + state.offset.x, y + state.offset.y, width, height, x, y, width, height);
    }
  });
}
