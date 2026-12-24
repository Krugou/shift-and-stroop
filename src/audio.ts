let context: AudioContext | undefined;
let muted = false;

export const setMuted = (value: boolean) => {
  muted = value;
};

function tone(frequency: number, duration: number, volume: number, type: OscillatorType = 'sine') {
  if (muted) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch {
    // Sound is optional.
  }
}

export const sound = {
  tick: () => tone(440, 0.07, 0.05),
  go: () => tone(880, 0.14, 0.05),
  // Pitch climbs gently with the streak.
  correct: (streak: number) => tone(560 + Math.min(streak, 12) * 20, 0.07, 0.05),
  wrong: () => tone(150, 0.16, 0.07, 'triangle'),
  finish: () => {
    tone(523, 0.3, 0.04);
    tone(784, 0.4, 0.04);
  },
};
