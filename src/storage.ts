import type { Length, Mode, Summary } from './engine';
import { detectLanguage, type Language } from './i18n';

export interface Run extends Summary {
  at: number;
  mode: Mode;
  length: Length;
}

export interface Settings {
  language: Language;
  muted: boolean;
  mode: Mode;
  length: Length;
}

const HISTORY = 'shift-stroop:history';
const SETTINGS = 'shift-stroop:settings';
const MAX_RUNS = 50;

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: the game still works, it just will not remember.
  }
}

const isMode = (v: unknown): v is Mode => v === 'stroop' || v === 'flip';
const isLength = (v: unknown): v is Length => v === '30s' || v === '60s' || v === '30t';

export function loadSettings(): Settings {
  const s = (read(SETTINGS) ?? {}) as Partial<Settings>;
  return {
    language: s.language === 'en' || s.language === 'fi' ? s.language : detectLanguage(),
    muted: s.muted === true,
    mode: isMode(s.mode) ? s.mode : 'stroop',
    length: isLength(s.length) ? s.length : '30s',
  };
}

export const saveSettings = (settings: Settings) => write(SETTINGS, settings);

function isRun(value: unknown): value is Run {
  const r = value as Run | null;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const maybe = (v: unknown) => v === null || num(v);
  return (
    !!r && isMode(r.mode) && isLength(r.length) &&
    [r.at, r.trials, r.accuracy, r.bestStreak].every(num) &&
    [r.congruentAccuracy, r.incongruentAccuracy, r.medianRt, r.switchCost].every(maybe)
  );
}

export function loadHistory(): Run[] {
  const list = read(HISTORY);
  return Array.isArray(list) ? list.filter(isRun) : [];
}

export const addRun = (run: Run) => write(HISTORY, [run, ...loadHistory()].slice(0, MAX_RUNS));
export const clearHistory = () => write(HISTORY, []);
