import { describe, expect, it } from 'vitest';
import { summarize, TrialGenerator, type Answered, type Mode } from './engine';
import { messages } from './i18n';

describe.each<Mode>(['stroop', 'flip'])('%s trials', (mode) => {
  const gen = new TrialGenerator(mode);
  const trials = Array.from({ length: 1000 }, () => gen.next());

  it('labels switches, congruency and answers correctly', () => {
    trials.forEach((t, i) => {
      expect(t.switched).toBe(i ? t.rule !== trials[i - 1].rule : null);
      expect(t.congruent).toBe(t.a === t.b);
      expect(t.answer).toBe(t.rule === 0 ? t.a : t.b);
      if (mode === 'flip') expect(t.digit % 2).toBe(t.b === 0 ? 1 : 0);
    });
  });

  it('keeps every block of ten balanced', () => {
    expect(trials.filter((t) => t.congruent)).toHaveLength(400);
  });

  it('starts a fresh sequence after a pause', () => {
    gen.breakSequence();
    expect(gen.next().switched).toBeNull();
  });
});

describe('summarize', () => {
  const t = (congruent: boolean, switched: boolean | null, correct: boolean, rt: number): Answered =>
    ({ congruent, switched, correct, rt });

  it('computes accuracy, switch cost and streak from correct trials', () => {
    const s = summarize([
      t(true, null, true, 2000),
      t(true, false, true, 500),
      t(false, true, true, 700),
      t(false, true, false, 100),
      t(true, false, true, 600),
    ]);
    expect(s.congruentAccuracy).toBe(1);
    expect(s.incongruentAccuracy).toBe(0.5);
    expect(s.switchCost).toBe(150);
    expect(s.medianRt).toBe(650);
    expect(s.bestStreak).toBe(3);
  });

  it('reports missing data as null', () => {
    expect(summarize([])).toMatchObject({ trials: 0, switchCost: null, medianRt: null, congruentAccuracy: null });
  });
});

it('has no empty translations', () => {
  for (const dict of Object.values(messages))
    for (const value of Object.values(dict).flat()) expect(value).not.toBe('');
});
