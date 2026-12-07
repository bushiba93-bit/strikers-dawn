// All sound is synthesised with WebAudio: no audio files, no network.
// Whistles, kicks, tackles and a crowd-cheer noise swell.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, seconds, type, gainValue, when = 0, slideTo = null) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  function noise(seconds, filterFreq, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + seconds * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
    source.stop(t0 + seconds + 0.05);
  }

  return {
    /** Call from the first user gesture so the context is allowed to start. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    kick(power = 0.5) {
      tone(150 + power * 60, 0.09, 'sine', 0.5);
      noise(0.06, 900, 0.25);
    },
    tackle() {
      noise(0.12, 500, 0.3);
    },
    save() {
      tone(320, 0.12, 'triangle', 0.3, 0, 180);
      noise(0.2, 1200, 0.2);
    },
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i += 1) {
        tone(2350, 0.28, 'square', 0.12, i * 0.36);
        tone(2480, 0.28, 'square', 0.07, i * 0.36);
      }
    },
    cheer() {
      noise(2.2, 1000, 0.5);
      noise(2.2, 2400, 0.22, 0.1);
      tone(660, 0.5, 'sine', 0.05, 0.05, 880);
    },
    click() {
      tone(880, 0.05, 'sine', 0.15);
    },
    toggleMuted() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
