import { describe, it, expect } from 'vitest';
import { classifyMessages } from '../lib/pull-evidence.mjs';

describe('classifyMessages', () => {
  it('from-hub 트레일러를 본문 어느 줄에서든 분류한다', () => {
    const c = classifyMessages([
      'feat: x\n\nfrom-hub: wiki/some-entry',
      'fix: y\n\nfrom-hub: issue #12',
      'chore: z\n\nfrom-hub: memory/feedback_x',
      'docs: w\n\nfrom-hub: cross-update-shadow',
      'feat: v\n\nfrom-hub: abc1234',
      'feat: no trailer',
      'feat: mention in text from-hub: wiki/x (줄 처음 아님)',
    ]);
    expect(c).toEqual({ total: 7, fromHub: 5, wiki: 1, issue: 1, memory: 1, cross: 1, other: 1 });
  });

  it('빈 목록은 0', () => {
    expect(classifyMessages([])).toEqual({ total: 0, fromHub: 0, wiki: 0, issue: 0, memory: 0, cross: 0, other: 0 });
  });
});
