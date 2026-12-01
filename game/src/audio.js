// Procedural WebAudio effects: every sound is a short oscillator sweep,
// no audio files. The context opens on the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    return true;
  }

  function tone(fromHz, toHz, seconds, type, gain, delay) {
    if (!ctx) return;
    const start = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(fromHz, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(toHz, 1), start + seconds);
    amp.gain.setValueAtTime(gain || 0.5, start);
    amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    unlock() { ensure(); },
    start() { tone(440, 440, 0.08, 'triangle', 0.4); tone(659, 659, 0.08, 'triangle', 0.4, 0.07); tone(880, 880, 0.14, 'triangle', 0.45, 0.14); },
    deflect() { tone(520, 880, 0.09, 'triangle', 0.4); },
    collect() { tone(660, 660, 0.07, 'sine', 0.45); tone(990, 990, 0.1, 'sine', 0.4, 0.06); },
    graze() { tone(1180, 1760, 0.14, 'sawtooth', 0.22); },
    coreHit() { tone(180, 55, 0.32, 'square', 0.55); tone(90, 40, 0.4, 'sine', 0.6); },
    pulse() { tone(900, 160, 0.3, 'sawtooth', 0.3); },
    split() { tone(740, 420, 0.08, 'triangle', 0.3); },
    waveClear() { tone(523, 523, 0.09, 'sine', 0.4); tone(784, 784, 0.12, 'sine', 0.4, 0.08); },
    gameOver() { tone(392, 392, 0.16, 'triangle', 0.45); tone(311, 311, 0.16, 'triangle', 0.45, 0.16); tone(233, 110, 0.5, 'triangle', 0.5, 0.32); },
  };
}
