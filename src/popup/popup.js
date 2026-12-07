import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../shared/settings.js';
import { RESTRICTED_MESSAGE, isRestrictedUrl } from '../shared/restricted.js';

const SETTINGS_CACHE_KEY = 'luna-capture:settings';

const $ = (id) => document.getElementById(id);
const actionButtons = [$('capture-full'), $('capture-element')];

const settings = { ...DEFAULT_SETTINGS, ...readCachedSettings() };
const tabReady = chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => tab);

renderSettings();
bindEvents();

tabReady.then(renderPage);
loadSettings().then((stored) => {
  Object.assign(settings, stored);
  writeCachedSettings();
  renderSettings();
});
renderShortcuts();

function readCachedSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function writeCachedSettings() {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {}
}

function bindEvents() {
  $('capture-full').addEventListener('click', () => startCapture('full'));
  $('capture-element').addEventListener('click', () => startCapture('element'));

  for (const group of document.querySelectorAll('.segmented[data-setting]')) {
    group.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-value]');
      if (button) updateSetting(group.dataset.setting, button.dataset.value);
    });
  }

  $('hide-sticky').addEventListener('click', () => updateSetting('hideSticky', !settings.hideSticky));
  $('auto-redact').addEventListener('click', () => updateSetting('autoRedact', !settings.autoRedact));

  $('open-options').addEventListener('click', async () => {
    await chrome.runtime.openOptionsPage();
    window.close();
  });

  $('open-recent').addEventListener('click', async () => {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/result/result.html') });
    window.close();
  });

  $('open-shortcuts').addEventListener('click', async () => {
    await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    window.close();
  });
}

function displayUrl(url) {
  try {
    const { protocol, host, pathname } = new URL(url);
    if (protocol === 'file:') return `file://${pathname}`;
    const path = pathname === '/' ? '' : pathname.replace(/\/$/, '');
    return `${host}${path}` || url;
  } catch {
    return url;
  }
}

function renderPage(tab) {
  const url = tab?.url;
  $('page-url').textContent = url ? displayUrl(url) : '현재 탭';
  if (!tab?.id) showNotice('캡처할 탭을 찾지 못했습니다', true);
  else if (isRestrictedUrl(url)) showNotice(RESTRICTED_MESSAGE, true);
}

function showNotice(message, disable = false) {
  const notice = $('notice');
  notice.textContent = message;
  notice.hidden = false;
  if (disable) actionButtons.forEach((button) => (button.disabled = true));
}

function renderSettings() {
  for (const group of document.querySelectorAll('.segmented[data-setting]')) {
    const value = settings[group.dataset.setting];
    for (const button of group.querySelectorAll('button[data-value]')) {
      button.setAttribute('aria-pressed', String(button.dataset.value === value));
    }
  }
  $('hide-sticky').setAttribute('aria-checked', String(settings.hideSticky));
  $('auto-redact').setAttribute('aria-checked', String(settings.autoRedact));
}

async function updateSetting(key, value) {
  settings[key] = value;
  writeCachedSettings();
  renderSettings();
  await saveSettings({ [key]: value });
}

async function renderShortcuts() {
  const commands = await chrome.commands.getAll();
  const targets = { 'capture-full': $('kbd-full'), 'capture-element': $('kbd-element') };
  for (const { name, shortcut } of commands) {
    const kbd = targets[name];
    if (!kbd || !shortcut) continue;
    kbd.textContent = shortcut;
    kbd.hidden = false;
  }
}

async function startCapture(mode) {
  actionButtons.forEach((button) => (button.disabled = true));
  const tab = await tabReady;
  const response = await chrome.runtime.sendMessage({ type: 'start', mode, tabId: tab?.id });
  if (response?.ok) {
    window.close();
    return;
  }
  actionButtons.forEach((button) => (button.disabled = false));
  showNotice(response?.error ?? '캡처를 시작하지 못했습니다');
}
