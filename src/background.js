import { loadSettings } from './shared/settings.js';
import { fitRegion, planScrollStops, regionFor, visibleSlice } from './shared/plan.js';
import { newCaptureId, saveCapture } from './shared/db.js';
import { buildFilename } from './shared/filename.js';
import { FORMATS, blobToDataUrl, canvasToBlob, exportImage } from './shared/export.js';
import { RESTRICTED_MESSAGE, isRestrictedUrl } from './shared/restricted.js';
import { applyRedactions, projectMatches } from './shared/redact.js';

const SHOT_INTERVAL_MS = 550;
const THUMB_WIDTH = 160;
const PAGE_SCRIPTS = ['src/content/pii.js', 'src/content/overlay.js'];
const PROGRESS_WINDOW_WIDTH = 360;
const PROGRESS_WINDOW_HEIGHT = 380;

const jobs = new Map();
let lastShotAt = 0;

class CaptureError extends Error {}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function friendlyMessage(error) {
  if (error instanceof CaptureError) return error.message;
  console.error('[luna-capture]', error);
  return '캡처하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도하십시오';
}

async function focusTab(tabId) {
  let tab;
  try {
    tab = await chrome.tabs.update(tabId, { active: true });
  } catch {
    throw new CaptureError('원래 탭을 찾을 수 없습니다');
  }
  await chrome.windows.update(tab.windowId, { focused: true });
  if (isRestrictedUrl(tab.url)) throw new CaptureError(RESTRICTED_MESSAGE);
  return tab;
}

async function injectOverlay(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_SCRIPTS });
  } catch {
    throw new CaptureError(RESTRICTED_MESSAGE);
  }
}

async function callPage(tabId, method, ...args) {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (name, params) => window.__lunaCapture[name](...params),
    args: [method, args],
  });
  return injection?.result;
}

async function shoot(windowId) {
  const wait = lastShotAt + SHOT_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastShotAt = Date.now();
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  const blob = await (await fetch(dataUrl)).blob();
  return createImageBitmap(blob);
}

async function startPicker(tabId) {
  await focusTab(tabId);
  await injectOverlay(tabId);
  await callPage(tabId, 'startPicker');
}

async function startFullPage(tabId) {
  await focusTab(tabId);
  await injectOverlay(tabId);
  capture(tabId, { kind: 'full' });
}

async function capture(tabId, { kind, rect = null, selector = null }) {
  if (jobs.has(tabId)) return;
  const job = { cancelled: false };
  jobs.set(tabId, job);
  let prepared = false;
  try {
    const tab = await focusTab(tabId);
    await injectOverlay(tabId);
    const settings = await loadSettings();
    const metrics = await callPage(tabId, 'prepare');
    prepared = true;

    const target = kind === 'element' ? ((await callPage(tabId, 'pickedRect')) ?? rect) : rect;
    const region = regionFor(kind, target, metrics);
    const fitted = fitRegion(region, metrics.devicePixelRatio);
    const stops = planScrollStops({
      top: region.top,
      height: fitted.height,
      viewportHeight: metrics.viewportHeight,
      maxScrollY: metrics.maxScrollY,
    });
    if (stops.length > 1) {
      job.progressWindowId = await openProgressWindow(tab, {
        kind,
        total: stops.length,
        width: Math.round(fitted.width),
        height: Math.round(fitted.height),
      });
    }

    let canvas = null;
    let context = null;
    let scale = metrics.devicePixelRatio;
    let fixedHidden = false;
    const redactions = [];

    for (let index = 0; index < stops.length && !job.cancelled; index += 1) {
      const hideNow = kind === 'element' || (index > 0 && settings.hideSticky);
      if (hideNow && !fixedHidden) {
        await callPage(tabId, 'hideFixed');
        fixedHidden = true;
      }
      const position = await callPage(tabId, 'scrollTo', region.scrollX, stops[index]);
      const found = await callPage(tabId, 'detectPii', settings.redactKeywords ?? []);
      await callPage(tabId, 'beforeShot');
      const bitmap = await shoot(tab.windowId);
      await callPage(tabId, 'afterShot');
      notifyProgress(tabId, index + 1, stops.length);

      if (!canvas) {
        scale = bitmap.width / metrics.innerWidth;
        canvas = new OffscreenCanvas(Math.round(fitted.width * scale), Math.round(fitted.height * scale));
        context = canvas.getContext('2d', { willReadFrequently: true });
      }
      const slice = visibleSlice({
        scrollY: position.scrollY,
        viewportHeight: metrics.viewportHeight,
        top: region.top,
        height: fitted.height,
      });
      if (slice) {
        const sourceX = (region.left - position.scrollX) * scale;
        context.drawImage(
          bitmap,
          sourceX,
          slice.srcY * scale,
          fitted.width * scale,
          slice.height * scale,
          0,
          slice.destY * scale,
          fitted.width * scale,
          slice.height * scale,
        );
        if (found.length) {
          redactions.push(
            ...projectMatches(found, {
              left: region.left - position.scrollX,
              width: fitted.width,
              srcY: slice.srcY,
              destY: slice.destY,
              height: slice.height,
              scale,
            }),
          );
        }
      }
      bitmap.close();
    }

    await callPage(tabId, 'restore');
    prepared = false;
    await closeProgressWindow(job, tab.windowId);

    if (job.cancelled || !canvas) {
      await callPage(tabId, 'finish', '캡처를 취소했습니다', 'info');
      return;
    }

    const original = await canvasToBlob(canvas, 'image/png');
    const redactionSeed = Math.floor(Math.random() * 2 ** 31);
    const redactionApplied = settings.autoRedact;
    if (redactionApplied && redactions.length) applyRedactions(context, redactions, { scale, seed: redactionSeed });

    const record = {
      id: newCaptureId(),
      createdAt: Date.now(),
      kind,
      url: tab.url ?? '',
      title: tab.title ?? '',
      selector,
      width: canvas.width,
      height: canvas.height,
      scale,
      format: settings.format,
      truncated: fitted.truncated,
      tabId,
      blob: original,
      redactions,
      redactionSeed,
      redactionApplied,
      thumb: await exportImage(canvas, { format: 'png', scale: Math.min(1, THUMB_WIDTH / canvas.width) }),
    };
    await saveCapture(record);
    await deliver(record, settings, canvas, tab);
  } catch (error) {
    if (prepared) await callPage(tabId, 'restore').catch(() => {});
    await closeProgressWindow(job);
    await report(tabId, error);
  } finally {
    jobs.delete(tabId);
  }
}

async function openProgressWindow(tab, { kind, total, width, height }) {
  const query = new URLSearchParams({ tabId: String(tab.id), kind, total: String(total), width: String(width), height: String(height) });
  const parent = await chrome.windows.get(tab.windowId);
  const placement =
    parent.left == null || parent.width == null
      ? {}
      : { left: Math.max(0, parent.left + parent.width - PROGRESS_WINDOW_WIDTH - 24), top: Math.max(0, (parent.top ?? 0) + 96) };
  const options = {
    url: chrome.runtime.getURL(`src/progress/progress.html?${query}`),
    type: 'popup',
    width: PROGRESS_WINDOW_WIDTH,
    height: PROGRESS_WINDOW_HEIGHT,
  };
  let lastError = null;
  for (const attempt of [{ ...options, ...placement }, options]) {
    try {
      const created = await chrome.windows.create(attempt);
      return created.id;
    } catch (error) {
      lastError = error;
    }
  }
  console.warn('[luna-capture] progress window', lastError);
  return null;
}

function notifyProgress(tabId, done, total) {
  chrome.runtime.sendMessage({ type: 'capture-progress', tabId, done, total }).catch(() => {});
}

async function closeProgressWindow(job, refocusWindowId) {
  if (job.progressWindowId == null) return;
  await chrome.windows.remove(job.progressWindowId).catch(() => {});
  job.progressWindowId = null;
  if (refocusWindowId != null) await chrome.windows.update(refocusWindowId, { focused: true }).catch(() => {});
}

async function deliver(record, settings, canvas, tab) {
  if (settings.after === 'copy') {
    const output = await canvasToBlob(canvas, 'image/png');
    const copied = await callPage(tab.id, 'copyImage', await blobToDataUrl(output)).catch(() => false);
    if (copied) {
      await callPage(tab.id, 'finish', withRedactionNote('클립보드에 복사했습니다', record), 'done');
      return;
    }
  }
  if (settings.after === 'download') {
    const blob = await exportImage(canvas, { format: settings.format, cssScale: record.scale });
    await chrome.downloads.download({
      url: await blobToDataUrl(blob),
      filename: buildFilename({ url: record.url, date: new Date(record.createdAt), ext: FORMATS[settings.format].ext }),
    });
    await callPage(tab.id, 'finish', withRedactionNote('다운로드 폴더에 저장했습니다', record), 'done');
    return;
  }
  await callPage(tab.id, 'finish', null);
  const query = new URLSearchParams({ id: record.id });
  if (settings.after === 'copy') query.set('copy', '1');
  await chrome.tabs.create({
    url: chrome.runtime.getURL(`src/result/result.html?${query}`),
    index: tab.index + 1,
    openerTabId: tab.id,
  });
}

function withRedactionNote(message, record) {
  return record.redactionApplied && record.redactions.length ? `${message}. 개인정보 ${record.redactions.length}곳을 가렸습니다` : message;
}

async function report(tabId, error) {
  const message = friendlyMessage(error);
  try {
    await callPage(tabId, 'finish', message, 'error');
  } catch {
    await Promise.allSettled([
      chrome.action.setBadgeBackgroundColor({ tabId, color: '#D93025' }),
      chrome.action.setBadgeText({ tabId, text: '!' }),
      chrome.action.setTitle({ tabId, title: `루나 캡쳐: ${message}` }),
    ]);
  }
}

async function start(mode, tabId) {
  if (mode === 'element') await startPicker(tabId);
  else await startFullPage(tabId);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const respond = (work) => {
    work.then(
      () => sendResponse({ ok: true }),
      (error) => sendResponse({ ok: false, error: friendlyMessage(error) }),
    );
    return true;
  };

  switch (message?.type) {
    case 'start':
      return respond(start(message.mode, message.tabId));
    case 'element-picked':
      capture(sender.tab.id, { kind: 'element', rect: message.rect, selector: message.selector });
      return false;
    case 'cancel-capture': {
      const job = jobs.get(message.tabId ?? sender.tab?.id);
      if (job) job.cancelled = true;
      return false;
    }
    default:
      return false;
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (!tab?.id) return;
  const mode = { 'capture-full': 'full', 'capture-element': 'element' }[command];
  if (!mode) return;
  start(mode, tab.id).catch((error) => report(tab.id, error));
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading') chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
});
