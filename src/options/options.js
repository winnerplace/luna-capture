import { loadSettings, saveSettings } from '../shared/settings.js';

const $ = (id) => document.getElementById(id);
const settings = await loadSettings();

$('keywords').value = settings.redactKeywords.join('\n');
renderSwitch();

$('auto-redact').addEventListener('click', async () => {
  settings.autoRedact = !settings.autoRedact;
  renderSwitch();
  await saveSettings({ autoRedact: settings.autoRedact });
});

$('save').addEventListener('click', async () => {
  const keywords = [...new Set($('keywords').value.split('\n').map((line) => line.trim()).filter((line) => line.length >= 2))];
  await saveSettings({ redactKeywords: keywords });
  $('keywords').value = keywords.join('\n');
  $('status').textContent = keywords.length ? `단어 ${keywords.length}개를 저장했습니다` : '추가로 가릴 단어를 비웠습니다';
});

function renderSwitch() {
  $('auto-redact').setAttribute('aria-checked', String(settings.autoRedact));
}
