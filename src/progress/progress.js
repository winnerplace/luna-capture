const MAX_SEGMENTS = 40;

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const tabId = Number(params.get('tabId'));
const initialTotal = Number(params.get('total')) || 1;

$('title').textContent = params.get('kind') === 'element' ? '요소 캡처 중' : '전체 페이지 캡처 중';
$('size').textContent = `${params.get('width')} × ${params.get('height')} px`;

const segments = Array.from({ length: Math.min(initialTotal, MAX_SEGMENTS) }, () => {
  const segment = document.createElement('span');
  segment.className = 'segment';
  return segment;
});
$('segments').append(...segments);

function render(done, total) {
  const ratio = total ? done / total : 0;
  const percent = Math.round(ratio * 100);
  $('percent').textContent = `${percent}%`;
  $('fill').style.width = `${percent}%`;
  $('bar').setAttribute('aria-valuenow', String(percent));
  $('step').textContent = `${Math.min(done + 1, total)} / ${total}`;
  const filled = Math.floor(ratio * segments.length);
  segments.forEach((segment, index) => {
    segment.className = index < filled ? 'segment done' : index === filled ? 'segment current' : 'segment';
  });
}

render(0, initialTotal);

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'capture-progress' && message.tabId === tabId) render(message.done, message.total);
});

$('cancel').addEventListener('click', () => {
  $('cancel').disabled = true;
  $('cancel').textContent = '취소하는 중';
  chrome.runtime.sendMessage({ type: 'cancel-capture', tabId });
});

const { id: windowId } = await chrome.windows.getCurrent();
const frameHeight = window.outerHeight - window.innerHeight;
await chrome.windows.update(windowId, { height: Math.ceil(document.body.getBoundingClientRect().height + frameHeight) });
