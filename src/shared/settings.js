export const DEFAULT_SETTINGS = Object.freeze({
  format: 'png',
  after: 'edit',
  hideSticky: true,
  autoRedact: true,
  redactKeywords: [],
});

export async function loadSettings() {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(patch) {
  return chrome.storage.sync.set(patch);
}
