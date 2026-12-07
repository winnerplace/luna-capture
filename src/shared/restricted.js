const RESTRICTED_PATTERNS = [
  /^chrome:/i,
  /^chrome-extension:/i,
  /^chrome-search:/i,
  /^chrome-untrusted:/i,
  /^devtools:/i,
  /^edge:/i,
  /^about:/i,
  /^view-source:/i,
  /^https:\/\/chromewebstore\.google\.com\//i,
  /^https:\/\/chrome\.google\.com\/webstore/i,
];

export function isRestrictedUrl(url) {
  if (!url) return false;
  return RESTRICTED_PATTERNS.some((pattern) => pattern.test(url));
}

export const RESTRICTED_MESSAGE = '이 페이지는 크롬 정책상 캡처할 수 없습니다';
