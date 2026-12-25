import './style.css';
import { setMuted, sound } from './audio';
import {
  optionCount, summarize, timeLimit, trialLimit, TrialGenerator,
  type Answered, type Length, type Mode, type Trial,
} from './engine';
import { locale, messages } from './i18n';
import {
  bindChart, COLORS, comparison, cuePill, enter, flyInto, icons, modeArt, pulse, shake, trialChart, turnCue,
} from './visuals';
import { addRun, clearHistory, loadHistory, loadSettings, saveSettings, type Run } from './storage';

type Screen = 'menu' | 'countdown' | 'play' | 'paused' | 'results' | 'history';

const COUNTDOWN_STEP = 650;
const GAP_CORRECT = 200;
const DEMO_STEP = 2600;
const GAP_WRONG = 420;
const FLIP_SYMBOLS = ['◆', '#'];
const LETTERS = ['a', 's', 'd', 'f'];

const app = document.querySelector<HTMLDivElement>('#app')!;
const settings = loadSettings();
setMuted(settings.muted);

let screen: Screen = 'menu';
let lastRun: Run | null = null;
let confirmingClear = false;

// State of the run in progress.
let generator = new TrialGenerator(settings.mode);
let answered: Answered[] = [];
let streak = 0;
let trial: Trial | null = null;
let shownAt = 0; // 0 while no stimulus is accepting answers
let playedMs = 0;
let resumedAt = 0;
let count = 3;
let timer = 0;
let frame = 0;

// The looping example on the menu.
let demoTimer = 0;
let demoGenerator = new TrialGenerator(settings.mode);

const t = () => messages[settings.language];
const $ = <T extends HTMLElement>(selector: string) => app.querySelector<T>(selector);

/* ---------- formatting ---------- */

const percent = (v: number | null) =>
  v === null ? '–' : new Intl.NumberFormat(locale(settings.language), { style: 'percent', maximumFractionDigits: 0 }).format(v);
const ms = (v: number | null, signed = false) =>
  v === null
    ? '–'
    : `${new Intl.NumberFormat(locale(settings.language), { maximumFractionDigits: 0, signDisplay: signed ? 'exceptZero' : 'auto' }).format(v)} ms`;
const date = (at: number) =>
  new Intl.DateTimeFormat(locale(settings.language), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at);

/* ---------- views ---------- */

const button = (action: string, label: string, cls = '', value = '') =>
  `<button type="button" class="${cls}" data-action="${action}" data-value="${value}">${label}</button>`;

const muteButton = () => {
  const label = settings.muted ? t().unmute : t().mute;
  const waves = settings.muted ? '<path d="m16 9 6 6m0-6-6 6"/>' : '<path d="M16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>';
  return `<button type="button" class="icon" data-action="mute" data-value="" aria-label="${label}" title="${label} (M)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/>${waves}</svg></button>`;
};

const header = () => `<header class="top">
  <span class="brand">Shift <i>&amp;</i> Stroop</span>
  <span class="tools">
    <button type="button" class="icon lang" data-action="language" data-value="" aria-label="${t().switchLanguage}" title="${t().switchLanguage}">
      <span class="${settings.language === 'en' ? 'on' : ''}">EN</span><span class="${settings.language === 'fi' ? 'on' : ''}">FI</span>
    </button>${muteButton()}
  </span></header>`;

const choices = <T extends string>(action: string, legend: string, values: readonly T[], current: T) =>
  `<div class="choice" role="group" aria-label="${legend}"><span class="legend">${legend}</span><div class="segments">${values
    .map((v) => `<button type="button" data-action="${action}" data-value="${v}" aria-pressed="${v === current}">${t()[v as Mode | Length]}</button>`)
    .join('')}</div></div>`;

const rulesHelp = () => {
  const stroop = settings.mode === 'stroop';
  const help = stroop ? t().stroopHelp : t().flipHelp;
  return `<dl class="rules">${[0, 1]
    .map((i) => `<div><dt>${
      stroop
        ? cuePill(i, t().stroopRules[i])
        : `<span class="mini-symbol">${FLIP_SYMBOLS[i]}</span>${t().flipRules[i]}`
    }</dt><dd>${help[i]}</dd></div>`)
    .join('')}</dl>`;
};

const keysHelp = () => {
  const n = optionCount(settings.mode);
  const keys = (list: string[]) => list.map((k) => `<kbd>${k}</kbd>`).join('');
  return `<p class="keys">${t().keys} ${keys(['1', '2', '3', '4'].slice(0, n))} ${t().or} ${keys(LETTERS.slice(0, n).map((l) => l.toUpperCase()))}</p>`;
};

const modeCards = () =>
  `<div class="modes" role="group" aria-label="${t().mode}">${(['stroop', 'flip'] as const)
    .map((m) => `<button type="button" data-action="mode" data-value="${m}" aria-pressed="${m === settings.mode}">${modeArt(m, t().colors)}${t()[m]}</button>`)
    .join('')}</div>`;

const menuView = () => `${header()}<main class="menu">
  <div class="demo ${settings.mode}" aria-hidden="true"><div class="cue"></div><div class="stage-mini"><div class="stimulus"></div></div>
    <p><span class="why"></span><b class="solution"></b></p></div>
  <div class="setup"><h1>${t().tagline}</h1>
  <div class="sr-only">${rulesHelp()}</div>
  ${modeCards()}
  ${choices('length', t().length, ['30s', '60s', '30t'] as const, settings.length)}
  <div class="actions">${button('start', t().start, 'primary')}${button('history', t().history)}</div>
  ${keysHelp()}</div></main>`;

const countdownView = () => `<main class="panel center">
  <p class="legend">${t().getReady}</p><div class="count" aria-live="assertive" data-count="${count}">${count}</div>${rulesHelp()}</main>`;

const answers = () =>
  Array.from({ length: optionCount(settings.mode) }, (_, i) => {
    const face =
      settings.mode === 'stroop'
        ? `<span>${t().colors[i]}</span>`
        : `<span class="half">${icons.shapes[i]}${t().shapes[i]}</span><span class="half">${icons.parity[i]}${t().parity[i]}</span>`;
    return `<button type="button" class="answer ${settings.mode === 'stroop' ? COLORS[i] : ''}" data-answer="${i}"><kbd>${i + 1}</kbd>${face}</button>`;
  }).join('');

const playView = () => `<div class="game ${settings.mode}">
  <div class="rule-bar"></div>
  <div class="hud">
    <div class="clock"><div class="dial"><b id="progress"></b></div><span class="legend">${trialLimit(settings.length) ? t().trial : t().time}</span></div>
    <div class="streak"><span class="legend">${t().streak} <b id="streak"></b></span><div class="pips">${'<i></i>'.repeat(10)}</div></div>
    <div class="tools">${muteButton()}
      <button type="button" class="icon" data-action="pause" data-value="" aria-label="${t().pause}" title="${t().pause} (Esc)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6v12m7-12v12"/></svg></button></div>
  </div>
  <main class="stage"><div class="rings" aria-hidden="true">${'<i></i>'.repeat(6)}</div><div id="cue"></div><div id="stimulus"></div></main>
  <div class="answers">${answers()}</div></div>`;

const pausedView = () => `<main class="panel center"><h1>${t().paused}</h1>${rulesHelp()}
  <div class="actions">${button('resume', t().resume, 'primary')}${button('menu', t().quit)}</div></main>`;

const stat = (label: string, value: string, cls = '') =>
  `<div class="stat ${cls}"><dt>${label}</dt><dd>${value}</dd></div>`;

const resultsView = () => {
  const r = lastRun;
  const body = r
    ? `<dl class="stats">
        ${stat(t().switchCost, ms(r.switchCost, true))}
        ${stat(t().bestStreak, String(r.bestStreak))}
        ${stat(t().answered, `${r.trials} <small>${percent(r.accuracy)}</small>`)}
      </dl>
      <div class="pair">
        ${comparison(t().accuracy, [
          { label: t().congruent, value: r.congruentAccuracy, text: percent(r.congruentAccuracy) },
          { label: t().incongruent, value: r.incongruentAccuracy, text: percent(r.incongruentAccuracy), accent: true },
        ], 1)}
        ${comparison(t().speed, [
          { label: t().sameRule, value: r.repeatRt, text: ms(r.repeatRt) },
          { label: t().ruleChanged, value: r.switchRt, text: ms(r.switchRt), accent: true },
        ], Math.max(r.repeatRt ?? 0, r.switchRt ?? 0))}
      </div>
      ${trialChart(answered, r.medianRt, ms, {
        title: t().chartTitle, same: t().sameRule, changed: t().ruleChanged,
        wrong: t().wrong, trial: t().trial, median: t().medianRt,
      })}
      <p class="note">${t().switchCostHelp}</p>`
    : `<p class="note">${t().noAnswers}</p>`;
  return `${header()}<main class="panel results">
    <p class="legend">${t()[settings.mode]} · ${t()[settings.length]}</p><h1>${t().results}</h1>${body}
    <div class="actions">${button('start', t().again, 'primary')}${button('menu', t().menu)}${button('history', t().history)}</div></main>`;
};

const historyView = () => {
  const runs = loadHistory();
  const table = runs.length
    ? `<div class="scroll" tabindex="0" role="region" aria-label="${t().history}"><table><thead><tr>
        ${[t().date, t().mode, t().length, t().accuracy, t().medianRt, t().switchCost, t().bestStreak].map((h) => `<th scope="col">${h}</th>`).join('')}
      </tr></thead><tbody>${runs
        .map((r) => `<tr>${[date(r.at), t()[r.mode], t()[r.length], percent(r.accuracy), ms(r.medianRt), ms(r.switchCost, true), r.bestStreak]
          .map((c) => `<td>${c}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`
    : `<p class="note">${t().noHistory}</p>`;
  return `${header()}<main class="panel wide"><h1>${t().history}</h1>${table}
    <div class="actions">${button('menu', t().menu, 'primary')}${
      runs.length ? button('clear', confirmingClear ? t().confirmClear : t().clear, confirmingClear ? 'danger' : '') : ''
    }</div></main>`;
};

const views: Record<Screen, () => string> = {
  menu: menuView, countdown: countdownView, play: playView,
  paused: pausedView, results: resultsView, history: historyView,
};

function render() {
  clearInterval(demoTimer);
  const focused = document.activeElement as HTMLElement | null;
  const { action, value } = focused?.dataset ?? {};
  document.documentElement.lang = settings.language;
  document.querySelector('meta[name="description"]')!.setAttribute('content', t().description);
  app.innerHTML = views[screen]();
  if (screen === 'menu') startDemo();
  if (screen === 'results') bindChart(app);
  // Keep keyboard focus where it was, or put it on the main action.
  const same = action ? $(`[data-action="${action}"][data-value="${value ?? ''}"]`) : null;
  (same ?? $('.primary'))?.focus({ preventScroll: true });
}

function show(next: Screen) {
  screen = next;
  confirmingClear = false;
  (document.activeElement as HTMLElement | null)?.blur();
  render();
}

/** Paints a trial; the game and the menu example share it. */
function paint(trial: Trial, cue: HTMLElement, stimulus: HTMLElement) {
  if (settings.mode === 'stroop') {
    cue.innerHTML = cuePill(trial.rule, t().stroopRules[trial.rule]);
    stimulus.className = `stimulus ${COLORS[trial.a]}`;
    stimulus.textContent = t().colors[trial.b];
  } else {
    cue.textContent = FLIP_SYMBOLS[trial.rule];
    stimulus.className = `stimulus token ${trial.a === 0 ? 'circle' : 'square'}`;
    stimulus.textContent = String(trial.digit);
  }
}

function startDemo() {
  demoGenerator = new TrialGenerator(settings.mode);
  const step = () => {
    let example: Trial;
    // Only conflicting examples: they are the ones that explain the rule.
    do example = demoGenerator.next();
    while (example.congruent);
    const stimulus = $('.demo .stimulus')!;
    paint(example, $('.demo .cue')!, stimulus);
    enter(stimulus);
    const flip = example.rule === 0 ? t().shapes : t().parity;
    $('.demo .solution')!.textContent = settings.mode === 'stroop' ? t().colors[example.answer] : flip[example.answer];
    $('.demo .why')!.textContent = (settings.mode === 'stroop' ? t().stroopHelp : t().flipHelp)[example.rule];
  };
  step();
  demoTimer = window.setInterval(step, DEMO_STEP);
}

/* ---------- game loop ---------- */

function halt() {
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  shownAt = 0;
}

function startRun() {
  halt();
  generator = new TrialGenerator(settings.mode);
  answered = [];
  streak = 0;
  playedMs = 0;
  beginCountdown();
}

function beginCountdown() {
  count = 3;
  show('countdown');
  sound.tick();
  const step = () => {
    count--;
    if (count > 0) {
      $('.count')!.textContent = String(count);
      $('.count')!.dataset.count = String(count);
      sound.tick();
      timer = window.setTimeout(step, COUNTDOWN_STEP);
    } else {
      sound.go();
      show('play');
      showStreak();
      resumedAt = performance.now();
      nextTrial();
      tick();
    }
  };
  timer = window.setTimeout(step, COUNTDOWN_STEP);
}

const elapsed = () => playedMs + performance.now() - resumedAt;

function tick() {
  const limit = timeLimit(settings.length);
  if (limit !== null) {
    const left = limit - elapsed();
    if (left <= 0) return finish();
    setText('#progress', String(Math.ceil(left / 1000)));
    $('.dial')?.style.setProperty('--p', String(left / limit));
  }
  frame = requestAnimationFrame(tick);
}

function setText(selector: string, text: string) {
  const el = $(selector);
  if (el && el.textContent !== text) el.textContent = text;
}

function nextTrial() {
  const limit = trialLimit(settings.length);
  if (limit !== null) {
    if (answered.length >= limit) return finish();
    setText('#progress', `${answered.length + 1}/${limit}`);
    $('.dial')!.style.setProperty('--p', String(1 - answered.length / limit));
  }
  trial = generator.next();
  const game = $('.game')!;
  const cue = $('#cue')!;
  const stimulus = $('#stimulus')!;
  game.classList.remove('correct', 'wrong');
  app.querySelectorAll('.answer').forEach((el) => el.classList.remove('hit', 'miss'));

  if (settings.mode === 'stroop') game.dataset.rule = String(trial.rule);
  paint(trial, cue, stimulus);
  if (trial.switched && settings.mode === 'stroop') turnCue(cue);
  enter(stimulus);
  shownAt = performance.now();
}

function showStreak() {
  setText('#streak', String(streak));
  const filled = streak && (streak % 10 || 10);
  app.querySelectorAll('.pips i').forEach((el, i) => el.classList.toggle('on', i < filled));
  // One more backdrop ring for every three in a row.
  app.querySelectorAll('.rings i').forEach((el, i) => el.classList.toggle('on', streak >= (i + 1) * 3));
}

function answer(choice: number, at: number) {
  if (screen !== 'play' || !shownAt || !trial || choice >= optionCount(settings.mode)) return;
  const correct = choice === trial.answer;
  answered.push({
    congruent: trial.congruent,
    switched: trial.switched,
    correct,
    rt: Math.max(0, at - shownAt),
  });
  shownAt = 0;
  streak = correct ? streak + 1 : 0;
  showStreak();
  $('.game')!.classList.add(correct ? 'correct' : 'wrong');
  const tile = $(`[data-answer="${trial.answer}"]`)!;
  tile.classList.add('hit');
  if (correct) {
    flyInto($('#stimulus')!, tile, GAP_CORRECT);
    pulse($('.rings')!, streak % 10 === 0);
    sound.correct(streak);
  }
  else {
    $(`[data-answer="${choice}"]`)!.classList.add('miss');
    shake($('#stimulus')!);
    sound.wrong();
  }
  timer = window.setTimeout(nextTrial, correct ? GAP_CORRECT : GAP_WRONG);
}

function pause() {
  if (screen !== 'play' && screen !== 'countdown') return;
  if (screen === 'play') playedMs = elapsed();
  halt();
  // The trial on screen is dropped, so a pause can never distort timings.
  generator.breakSequence();
  show('paused');
}

function finish() {
  halt();
  lastRun = null;
  if (answered.length) {
    lastRun = { at: Date.now(), mode: settings.mode, length: settings.length, ...summarize(answered) };
    addRun(lastRun);
  }
  sound.finish();
  show('results');
}

/* ---------- input ---------- */

function toggleMute() {
  settings.muted = !settings.muted;
  setMuted(settings.muted);
  saveSettings(settings);
  if (screen === 'play') $('[data-action="mute"]')!.outerHTML = muteButton();
  else render();
}

const actions: Record<string, (value: string) => void> = {
  start: startRun,
  resume: beginCountdown,
  pause,
  menu: () => show('menu'),
  history: () => show('history'),
  mute: toggleMute,
  mode: (v) => { settings.mode = v as Mode; saveSettings(settings); render(); },
  length: (v) => { settings.length = v as Length; saveSettings(settings); render(); },
  language: () => {
    settings.language = settings.language === 'en' ? 'fi' : 'en';
    saveSettings(settings);
    render();
  },
  clear: () => {
    if (confirmingClear) clearHistory();
    confirmingClear = !confirmingClear;
    render();
  },
};

const closest = (e: Event, selector: string) => (e.target as Element).closest<HTMLElement>(selector);

// Answer on press, not release, so reaction times are not padded.
app.addEventListener('pointerdown', (e) => {
  const el = closest(e, '[data-answer]');
  if (el && e.button === 0) answer(Number(el.dataset.answer), e.timeStamp);
});

app.addEventListener('click', (e) => {
  const el = closest(e, '[data-action]');
  if (el) return actions[el.dataset.action!]?.(el.dataset.value ?? '');
  // detail 0 = activated by keyboard or assistive tech, which sends no pointerdown.
  const option = closest(e, '[data-answer]');
  if (option && e.detail === 0) answer(Number(option.dataset.answer), e.timeStamp);
});

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 'm') return toggleMute();
  if (key === 'escape') {
    if (screen === 'play' || screen === 'countdown') pause();
    else if (screen !== 'menu') show('menu');
    return;
  }
  const choice = '1234'.includes(key) ? Number(key) - 1 : LETTERS.indexOf(key);
  if (choice >= 0) answer(choice, e.timeStamp);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('blur', pause);

render();
