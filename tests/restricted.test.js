import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRestrictedUrl } from '../src/shared/restricted.js';

test('isRestrictedUrl: 크롬 내부 페이지와 웹 스토어인 경우 true를 돌려준다', () => {
  for (const url of ['chrome://extensions/', 'chrome-extension://abc/page.html', 'https://chromewebstore.google.com/detail/x', 'about:blank']) {
    assert.equal(isRestrictedUrl(url), true, url);
  }
});

test('isRestrictedUrl: 일반 웹 페이지와 로컬 파일인 경우 false를 돌려준다', () => {
  for (const url of ['https://example.com/', 'http://localhost:3000/', 'file:///Users/me/a.html', undefined]) {
    assert.equal(isRestrictedUrl(url), false, String(url));
  }
});
