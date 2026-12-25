export type Mode = 'stroop' | 'flip';
export type Length = '30s' | '60s' | '30t';

/**
 * Both modes share one structure: a stimulus with two dimensions, `a` and `b`,
 * and a rule saying which one to answer.
 *   stroop: a = ink colour, b = word meaning (4 options)
 *   flip:   a = shape,      b = parity       (2 options, sharing the same keys)
 */
export interface Trial {
  rule: 0 | 1;
  a: number;
  b: number;
  digit: number;
  answer: number;
  congruent: boolean;
  /** null when there is no preceding trial to compare against. */
  switched: boolean | null;
}

export interface Answered {
  congruent: boolean;
  switched: boolean | null;
  correct: boolean;
  rt: number;
}

export interface Summary {
  trials: number;
  accuracy: number;
  congruentAccuracy: number | null;
  incongruentAccuracy: number | null;
  medianRt: number | null;
  repeatRt: number | null;
  switchRt: number | null;
  switchCost: number | null;
  bestStreak: number;
}

export const optionCount = (mode: Mode) => (mode === 'stroop' ? 4 : 2);
export const trialLimit = (length: Length) => (length === '30t' ? 30 : null);
export const timeLimit = (length: Length) =>
  length === '30s' ? 30_000 : length === '60s' ? 60_000 : null;

const pick = (n: number) => Math.floor(Math.random() * n);

/** Draws from shuffled bags so even a short run has 50% switches and 60% conflict. */
export class TrialGenerator {
  private bag: { switched: boolean; congruent: boolean }[] = [];
  private previous: Trial | null = null;
  private readonly mode: Mode;

  constructor(mode: Mode) {
    this.mode = mode;
  }

  /** After a pause the next trial has no meaningful predecessor. */
  breakSequence() {
    this.previous = null;
  }

  next(): Trial {
    if (!this.bag.length) this.refill();
    const plan = this.bag.pop()!;
    const prev = this.previous;
    const rule = (prev ? (plan.switched ? 1 - prev.rule : prev.rule) : pick(2)) as 0 | 1;

    let trial: Trial;
    do {
      const n = optionCount(this.mode);
      const a = pick(n);
      const b = plan.congruent ? a : (a + 1 + pick(n - 1)) % n;
      trial = {
        rule,
        a,
        b,
        digit: this.mode === 'flip' ? (b === 0 ? 1 + 2 * pick(5) : 2 + 2 * pick(4)) : 0,
        answer: rule === 0 ? a : b,
        congruent: plan.congruent,
        switched: prev ? plan.switched : null,
      };
      // An identical stimulus twice in a row would look like nothing happened.
    } while (prev && trial.a === prev.a && trial.b === prev.b && trial.digit === prev.digit);

    this.previous = trial;
    return trial;
  }

  private refill() {
    for (const switched of [true, false])
      for (const congruent of [true, true, false, false, false])
        this.bag.push({ switched, congruent });
    for (let i = this.bag.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
    }
  }
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const accuracy = (list: Answered[]) =>
  list.length ? list.filter((t) => t.correct).length / list.length : null;

export function summarize(trials: Answered[]): Summary {
  // Reaction times come from correct answers only; errors are often rushed.
  const correct = trials.filter((t) => t.correct);
  const rt = (list: Answered[]) => median(list.map((t) => t.rt));
  const switchRt = rt(correct.filter((t) => t.switched === true));
  const repeatRt = rt(correct.filter((t) => t.switched === false));

  let streak = 0;
  let bestStreak = 0;
  for (const t of trials) {
    streak = t.correct ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }

  return {
    trials: trials.length,
    accuracy: accuracy(trials) ?? 0,
    congruentAccuracy: accuracy(trials.filter((t) => t.congruent)),
    incongruentAccuracy: accuracy(trials.filter((t) => !t.congruent)),
    medianRt: rt(correct),
    repeatRt,
    switchRt,
    switchCost: switchRt !== null && repeatRt !== null ? switchRt - repeatRt : null,
    bestStreak,
  };
}
