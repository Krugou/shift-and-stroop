import type { Answered, Mode } from './engine';

export const COLORS = ['red', 'green', 'blue', 'yellow'];

const svg = (cls: string, body: string) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const icons = {
  ink: svg('glyph', '<path d="M12 2.5c3.6 4.6 6.2 7.9 6.2 11.600a6.2 6.2 0 0 1-12.4 0C5.8 10.4 8.4 7.1 12 2.500z"/>'),
  word: svg('glyph line', '<path d="M4 6h16M4 12h16M4 18h9"/>'),
  shapes: [
    svg('glyph', '<circle cx="12" cy="12" r="9.5"/>'),
    svg('glyph', '<rect x="3" y="3" width="18" height="18" rx="1.5"/>'),
  ],
  // Three pips cannot pair up; four can.
  parity: [
    svg('glyph', '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/>'),
    svg('glyph', '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/>'),
  ],
};

/** The INK/WORD cue: solid versus dashed, never a hue. */
export const cuePill = (rule: number, label: string) =>
  `<span class="pill pill-${rule}">${rule === 0 ? icons.ink : icons.word}${label}</span>`;

export const modeArt = (mode: Mode, colors: string[]) =>
  mode === 'stroop'
    ? `<span class="art" aria-hidden="true"><b class="blue">${colors[0]}</b><b class="yellow">${colors[1]}</b></span>`
    : `<span class="art" aria-hidden="true"><i class="token circle">7</i><i class="token square">4</i></span>`;

/* ---------- motion ---------- */

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let leaving: Animation | undefined;

const move = (el: Element, frames: Keyframe[], duration: number, easing = 'ease-out') =>
  calm.matches ? undefined : el.animate(frames, { duration, easing });

const centre = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

export function enter(stimulus: Element) {
  leaving?.cancel();
  leaving = undefined;
  // Fully opaque from the first frame, so it never delays reading.
  move(stimulus, [{ transform: 'scale(0.9)' }, { transform: 'none' }], 110);
}

export const turnCue = (cue: Element) =>
  move(cue, [{ transform: 'rotateX(80deg)' }, { transform: 'none' }], 140);

/** The stimulus drops into the tile that was pressed. */
export function flyInto(stimulus: HTMLElement, tile: HTMLElement, duration: number) {
  if (calm.matches) return;
  const from = centre(stimulus);
  const to = centre(tile);
  leaving = stimulus.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(0.12)`, opacity: 0.5 },
    ],
    { duration, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' },
  );
  move(tile, [{ transform: 'none' }, { transform: 'translateY(5px) scale(0.97)', offset: 0.5 }, { transform: 'none' }], duration + 120);
  shards(tile);
}

function shards(tile: HTMLElement) {
  const { width } = tile.getBoundingClientRect();
  for (let i = 0; i < 12; i++) {
    const bit = document.createElement('span');
    bit.className = i % 2 ? 'shard' : 'shard round';
    bit.style.left = `${50 + (i - 5.5) * 5}%`;
    tile.append(bit);
    // Kept low and close to the tile so colour never reaches the next stimulus.
    const x = (i - 5.5) * (width / 16);
    const y = -28 - Math.random() * 44;
    bit.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${x}px, ${y}px) rotate(${x * 4}deg) scale(0.3)`, opacity: 0 },
      ],
      { duration: 380, easing: 'cubic-bezier(.1,.7,.3,1)' },
    ).onfinish = () => bit.remove();
  }
}

export const pulse = (rings: Element, big: boolean) =>
  move(rings, [{ transform: 'none' }, { transform: `scale(${big ? 1.35 : 1.06})` }, { transform: 'none' }], big ? 520 : 260);

export const shake = (el: Element) =>
  move(el, [0, -14, 12, -8, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })), 300);

/* ---------- result charts ---------- */

export interface ChartText {
  title: string;
  same: string;
  changed: string;
  wrong: string;
  trial: string;
  median: string;
}

/** Two bars sharing one scale, each labelled with its value. */
export const comparison = (title: string, rows: { label: string; value: number | null; text: string; accent?: boolean }[], max: number) =>
  `<section class="compare"><h2>${title}</h2>${rows
    .map((r) => `<div class="row"><span>${r.label}</span><b>${r.text}</b>
      <div class="track"><i class="${r.accent ? 'accent' : ''}" style="width:${max ? ((r.value ?? 0) / max) * 100 : 0}%"></i></div></div>`)
    .join('')}</section>`;

export function trialChart(trials: Answered[], median: number | null, ms: (v: number) => string, text: ChartText) {
  const max = Math.max(...trials.map((r) => r.rt), 1);
  const bars = trials
    .map((r, i) => {
      const tip = [
        `${text.trial} ${i + 1}`, ms(r.rt),
        r.switched === null ? '' : r.switched ? text.changed : text.same,
        r.correct ? '' : text.wrong,
      ].filter(Boolean).join(' · ');
      return `<div class="bar${r.switched ? ' accent' : ''}${r.correct ? '' : ' miss'}" data-tip="${tip}"><i style="height:${(r.rt / max) * 100}%"></i></div>`;
    })
    .join('');
  return `<section class="chart"><h2>${text.title}</h2>
    <p class="key"><span><i></i>${text.same}</span><span><i class="accent"></i>${text.changed}</span><span><i class="miss"></i>${text.wrong}</span></p>
    <div class="plot${trials.length > 60 ? ' dense' : ''}" role="img" aria-label="${text.title}">
      ${bars}${median === null ? '' : `<span class="median" style="--at:${median / max}"></span>`}
    </div>
    <p class="tip" data-default="${median === null ? '' : `${text.median}: ${ms(median)}`}"></p></section>`;
}

export function bindChart(root: HTMLElement) {
  const plot = root.querySelector<HTMLElement>('.plot');
  const tip = root.querySelector<HTMLElement>('.tip');
  if (!plot || !tip) return;
  const reset = () => {
    plot.querySelector('.on')?.classList.remove('on');
    tip.textContent = tip.dataset.default ?? '';
  };
  const inspect = (e: PointerEvent) => {
    const bar = (e.target as Element).closest<HTMLElement>('.bar');
    if (!bar) return;
    reset();
    bar.classList.add('on');
    tip.textContent = bar.dataset.tip!;
  };
  plot.addEventListener('pointermove', inspect);
  plot.addEventListener('pointerdown', inspect);
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') reset(); });
  reset();
}
