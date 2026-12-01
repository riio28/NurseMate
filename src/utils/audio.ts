let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) {
      audioCtx = new AudioCtor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playChime(enabled: boolean, freq = 432, duration = 0.22, gainPeak = 0.04) {
  if (!enabled) return;
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPortalTransitionTone(enabled: boolean) {
  if (!enabled) return;
  playChime(true, 329.63, 0.35, 0.035);
  window.setTimeout(() => playChime(true, 440, 0.4, 0.03), 75);
}

export function playBreathCue(enabled: boolean, phase: 'inhale' | 'hold' | 'exhale') {
  if (!enabled) return;
  if (phase === 'inhale') playChime(true, 396, 0.55, 0.03);
  else if (phase === 'hold') playChime(true, 528, 0.35, 0.02);
  else playChime(true, 297, 0.65, 0.03);
}
