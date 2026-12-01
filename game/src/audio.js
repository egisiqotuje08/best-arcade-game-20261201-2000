// AEGIS ORBIT — procedural WebAudio sound effects.
// One job: short synthesized blips for each rule outcome, no audio files.

import { EVENT_COLLECT, EVENT_CORE_HIT, EVENT_DEFLECT, EVENT_GAME_OVER, EVENT_GRAZE, EVENT_PULSE, EVENT_WAVE_CLEAR } from './world.js';

export function createAudio() {
  let context = null;
  function ensureContext() {
    if (!context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) context = new AudioCtor();
    }
    if (context && context.state === 'suspended') context.resume();
    return context;
  }
  function tone(frequency, seconds, type, gainValue, slideTo) {
    const ctx = ensureContext();
    if (!ctx) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + seconds);
  }
  return {
    unlock() {
      ensureContext();
    },
    playEvents(events) {
      for (const event of events) {
        if (event.type === EVENT_DEFLECT) tone(520, 0.07, 'square', 0.05, 760);
        else if (event.type === EVENT_COLLECT) tone(880, 0.12, 'triangle', 0.09, 1320);
        else if (event.type === EVENT_GRAZE) tone(1180, 0.16, 'sawtooth', 0.06, 1760);
        else if (event.type === EVENT_CORE_HIT) tone(180, 0.3, 'sawtooth', 0.12, 60);
        else if (event.type === EVENT_PULSE) tone(140, 0.35, 'sine', 0.14, 720);
        else if (event.type === EVENT_WAVE_CLEAR) tone(660, 0.2, 'triangle', 0.08, 990);
        else if (event.type === EVENT_GAME_OVER) tone(320, 0.7, 'triangle', 0.1, 80);
      }
    },
  };
}
