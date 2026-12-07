(() => {
  if (globalThis.LunaPii) return;

  const KIND_LABELS = Object.freeze({
    email: '이메일',
    phone: '전화번호',
    rrn: '주민등록번호',
    card: '카드번호',
    keyword: '지정한 단어',
    input: '입력란',
  });

  function luhn(digits) {
    let sum = 0;
    for (let index = 0; index < digits.length; index += 1) {
      let digit = Number(digits[digits.length - 1 - index]);
      if (index % 2 === 1) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    return sum % 10 === 0;
  }

  const BASE_RULES = [
    {
      kind: 'rrn',
      pattern: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?-\s?[1-8]\d{6}(?!\d)/g,
    },
    {
      kind: 'email',
      pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
    },
    {
      kind: 'phone',
      pattern: /(?<![\d+])(?:\+82[-. ]?|0)(?:1[016789][-. ]?\d{3,4}[-. ]?\d{4}|(?:2|[3-6][1-5]|70)[-. )]\d{3,4}[-. ]\d{4})(?!\d)/g,
    },
    {
      kind: 'card',
      pattern: /(?<!\d)[2-6](?:[ -]?\d){12,18}(?!\d)/g,
      accept: (value) => luhn(value.replace(/\D/g, '')),
    },
  ];

  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function keywordRule(keywords) {
    const words = [...new Set(keywords.map((word) => word.trim()).filter((word) => word.length >= 2))];
    if (words.length === 0) return null;
    words.sort((a, b) => b.length - a.length);
    return { kind: 'keyword', pattern: new RegExp(words.map(escapeRegExp).join('|'), 'giu') };
  }

  function findPii(text, keywords = []) {
    const found = [];
    const overlaps = (start, end) => found.some((match) => start < match.end && end > match.start);
    const rules = [...BASE_RULES, keywordRule(keywords)].filter(Boolean);
    for (const rule of rules) {
      for (const match of text.matchAll(rule.pattern)) {
        const start = match.index;
        const end = start + match[0].length;
        if (rule.accept && !rule.accept(match[0])) continue;
        if (overlaps(start, end)) continue;
        found.push({ kind: rule.kind, start, end });
      }
    }
    return found.sort((a, b) => a.start - b.start);
  }

  function maskHint(value) {
    const text = value.trim();
    if (text.length <= 4) return '*'.repeat(text.length);
    const keep = text.length > 8 ? 2 : 1;
    const hidden = Math.min(text.length - keep * 2, 8);
    return `${text.slice(0, keep)}${'*'.repeat(hidden)}${text.slice(-keep)}`;
  }

  globalThis.LunaPii = Object.freeze({ KIND_LABELS, findPii, maskHint, luhn });
})();
