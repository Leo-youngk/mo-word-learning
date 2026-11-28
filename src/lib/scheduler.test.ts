import { describe, expect, it } from 'vitest';
import { applyVerdict, getNextReviewDate, getNextStage } from './scheduler';
import type { WordEntry } from '../types';

const word: WordEntry = {
  id: 'cet6-abuse',
  word: 'abuse',
  normalizedWord: 'abuse',
  phoneticUs: "ə'bjus",
  phoneticUk: "ə'bjuːs",
  translations: [{ type: 'n', text: '虐待' }],
  example: { en: 'child abuse', zh: '虐待儿童' },
  phrases: [],
};

const today = '2026-11-28';
const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (n: number) => {
  const d = new Date(`${today}T00:00:00`);
  d.setDate(d.getDate() + n);
  return fmt(d);
};

describe('间隔重复', () => {
  it('阶段 1..5 依次是 1/2/4/7/15 天', () => {
    expect([1, 2, 3, 4, 5].map(s => getNextReviewDate(s, today)))
      .toEqual([day(1), day(2), day(4), day(7), day(15)]);
  });

  it('答对推进一档，答错退回一档', () => {
    expect(getNextStage(3, true)).toBe(4);
    expect(getNextStage(3, false)).toBe(2);
    expect(getNextStage(5, true)).toBe(5);
    expect(getNextStage(0, false)).toBe(0);
  });
});

describe('applyVerdict', () => {
  it('新词「下一个」→ 明天复习', () => {
    const record = applyVerdict(word, 'cet6', today, null, 'next');
    expect(record.status).toBe('fuzzy');
    expect(record.stage).toBe(1);
    expect(record.nextReviewDate).toBe(day(1));
    expect(record.isStubborn).toBe(false);
  });

  it('新词「明天再考」→ 明天复习且标顽固', () => {
    const record = applyVerdict(word, 'cet6', today, null, 'stubborn');
    expect(record.nextReviewDate).toBe(day(1));
    expect(record.isStubborn).toBe(true);
  });

  it('复习「会了」拉长间隔：stage1 → 2 → 3', () => {
    const first = applyVerdict(word, 'cet6', today, null, 'easy');
    expect(first.stage).toBe(2);
    expect(first.nextReviewDate).toBe(day(2));
    const second = applyVerdict(word, 'cet6', today, first, 'easy');
    expect(second.stage).toBe(3);
    expect(second.nextReviewDate).toBe(day(4));
  });

  it('复习「模糊」保持阶段、按当前间隔排期', () => {
    const base = applyVerdict(word, 'cet6', today, null, 'easy'); // stage 2
    const record = applyVerdict(word, 'cet6', today, base, 'fuzzy');
    expect(record.stage).toBe(2);
    expect(record.nextReviewDate).toBe(day(2));
  });

  it('复习「忘了」退回阶段 1，连续两次标顽固', () => {
    const base = applyVerdict(word, 'cet6', today, null, 'easy');
    const once = applyVerdict(word, 'cet6', today, base, 'again');
    expect(once.stage).toBe(1);
    expect(once.isStubborn).toBe(false);
    const twice = applyVerdict(word, 'cet6', today, once, 'again');
    expect(twice.isStubborn).toBe(true);
  });

  it('毕业不再永久消失：stage 5 仍保留 30 天抽查', () => {
    let record = applyVerdict(word, 'cet6', today, null, 'easy');
    for (let i = 0; i < 4; i += 1) {
      record = applyVerdict(word, 'cet6', today, record, 'easy');
    }
    expect(record.stage).toBe(5);
    expect(record.status).toBe('mastered');
    expect(record.nextReviewDate).toBe(day(30));
  });
});
