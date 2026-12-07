// Tiny WebAudio sound bank: whistle, kick thump and crowd cheer, all
// synthesized — no audio files. Everything is guarded so the game
// plays silently when audio is unavailable (for example in a headless
// screenshot run). M toggles mute.
export function createSounds() {
  const sounds = {
    muted: false,
    context: null,
    ensure() {
      if (this.context) {
        if (this.context.state === 'suspended') this.context.resume().catch(() => {});
        return true;
      }
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return false;
        this.context = new AudioContext();
        return true;
      } catch {
        return false;
      }
    },
    tone(freqStart, freqEnd, seconds, type, gainValue) {
      if (this.muted || !this.ensure()) return;
      try {
        const ctx = this.context;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), ctx.currentTime + seconds);
        gain.gain.setValueAtTime(gainValue, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + seconds);
      } catch {
        // Silence is fine; never let sound break the game.
      }
    },
    noise(seconds, gainValue, filterFreq) {
      if (this.muted || !this.ensure()) return;
      try {
        const ctx = this.context;
        const length = Math.floor(ctx.sampleRate * seconds);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = filterFreq;
        const gain = ctx.createGain();
        gain.gain.value = gainValue;
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start();
      } catch {
        // Silence is fine.
      }
    },
    kick() {
      this.tone(150, 55, 0.12, 'sine', 0.5);
    },
    post() {
      this.tone(620, 590, 0.18, 'triangle', 0.25);
    },
    whistle(blasts = 1) {
      if (this.muted || !this.ensure()) return;
      for (let i = 0; i < blasts; i += 1) {
        const delay = i * 0.45;
        setTimeout(() => this.tone(2350, 2250, 0.35, 'square', 0.12), delay * 1000);
      }
    },
    cheer() {
      this.noise(1.4, 0.5, 900);
      this.tone(520, 780, 0.5, 'sine', 0.08);
    },
    click() {
      this.tone(700, 500, 0.06, 'sine', 0.15);
    },
  };
  return sounds;
}
