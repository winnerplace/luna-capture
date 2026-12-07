import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/content/pii.js';

const { findPii, maskHint, luhn } = globalThis.LunaPii;

const kinds = (text, keywords) => findPii(text, keywords).map(({ kind, start, end }) => [kind, text.slice(start, end)]);

test('findPii: 이메일을 찾는다', () => {
  assert.deepEqual(kinds('문의는 jaden.oh+test@example.co.kr 로 보내주세요'), [['email', 'jaden.oh+test@example.co.kr']]);
});

test('findPii: 휴대폰과 지역번호 형식의 전화번호를 찾는다', () => {
  assert.deepEqual(kinds('연락처 010-1234-5678, 01098765432, 02-123-4567, 031.123.4567, +82 10-1234-5678'), [
    ['phone', '010-1234-5678'],
    ['phone', '01098765432'],
    ['phone', '02-123-4567'],
    ['phone', '031.123.4567'],
    ['phone', '+82 10-1234-5678'],
  ]);
});

test('findPii: 날짜와 버전 번호는 전화번호로 보지 않는다', () => {
  assert.deepEqual(kinds('2026-12-07 배포, v1.2.3, 주문번호 20261207'), []);
});

test('findPii: 주민등록번호 형식을 찾고 카드번호로 중복 판정하지 않는다', () => {
  assert.deepEqual(kinds('주민번호 900101-1234567 입니다'), [['rrn', '900101-1234567']]);
});

test('findPii: 월이나 뒷자리 첫 숫자가 맞지 않는 경우 주민등록번호로 보지 않는다', () => {
  assert.deepEqual(kinds('901301-1234567 900101-9234567').filter(([kind]) => kind === 'rrn'), []);
});

test('findPii: Luhn 검사를 통과한 숫자열만 카드번호로 본다', () => {
  assert.deepEqual(kinds('결제 카드 4111 1111 1111 1111'), [['card', '4111 1111 1111 1111']]);
  assert.deepEqual(kinds('결제 카드 4111 1111 1111 1112'), []);
});

test('findPii: 지정한 단어를 대소문자 구분 없이 찾는다', () => {
  assert.deepEqual(kinds('담당자 오일승, Project Luna', ['오일승', 'luna', ' ']), [
    ['keyword', '오일승'],
    ['keyword', 'Luna'],
  ]);
});

test('findPii: 지정한 단어의 정규식 특수문자는 글자 그대로 찾는다', () => {
  assert.deepEqual(kinds('a.b와 axb', ['a.b']), [['keyword', 'a.b']]);
});

test('maskHint: 앞뒤 일부만 남기고 가운데를 별표로 바꾼다', () => {
  assert.equal(maskHint('010-1234-5678'), '01********78');
  assert.equal(maskHint('abcdef'), 'a****f');
  assert.equal(maskHint('abc'), '***');
});

test('luhn: 검증 숫자가 맞는 경우 true를 돌려준다', () => {
  assert.equal(luhn('4111111111111111'), true);
  assert.equal(luhn('4111111111111112'), false);
});
