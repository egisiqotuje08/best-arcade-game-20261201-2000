// NOVA DRIFT
// Procedural WebAudio sound effects, with no audio files.

import { EVENTS } from './config.js';
import { createRandom } from './random.js';

const AUDIO_EVENT_TYPES = new Set([
  'shoot',
  'enemyhit',
  'enemydeath',
  'shieldblock',
  'graze',
  'dashthrough',
  'dash',
  'bomb',
  'playerhit',
  'gempickup',
  'waveclear',
  'wavestart',
  'bossstart',
  'bossdeath',
  'bossphase',
  'upgradechosen',
  'gameover',
  'mineexplode',
]);

const EVENT_TYPE_ALIASES = {
  playershoot: 'shoot',
  playershot: 'shoot',
  enemydied: 'enemydeath',
  gemcollected: 'gempickup',
  wavecompleted: 'waveclear',
  bossspawn: 'bossstart',
  bossdefeated: 'bossdeath',
  bossphasechange: 'bossphase',
  upgrade: 'upgradechosen',
  mineexplosion: 'mineexplode',
};

function normalizeEventType(value) {
  return String(value ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function resolveEventType(value) {
  const normalized = normalizeEventType(value);
  const direct = EVENT_TYPE_ALIASES[normalized] || normalized;
  if (AUDIO_EVENT_TYPES.has(direct)) return direct;

  try {
    for (const [name, configuredValue] of Object.entries(EVENTS || {})) {
      if (value === configuredValue || value === name) {
        const key = normalizeEventType(name);
        const resolved = EVENT_TYPE_ALIASES[key] || key;
        if (AUDIO_EVENT_TYPES.has(resolved)) return resolved;
      }
    }
  } catch {}

  return direct;
}

export function createAudio() {
  let noiseBuffer = null;
  const noiseRng = createRandom(424242);
  let hasShot = false;

  const audio = {
    ctx: null,
    master: null,
    lastShootAt: 0,

    unlock() {
      if (audio.ctx) {
        try {
          if (audio.ctx.state === 'suspended') {
            const resumed = audio.ctx.resume();
            if (resumed && typeof resumed.catch === 'function') {
              resumed.catch(() => {});
            }
          }
        } catch {}
        return;
      }

      try {
        audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
        audio.master = audio.ctx.createGain();
        audio.master.gain.value = 0.16;
        audio.master.connect(audio.ctx.destination);
      } catch {
        audio.ctx = null;
        audio.master = null;
      }
    },

    playEvents(events) {
      if (!audio.ctx) return;

      try {
        if (!Array.isArray(events)) return;

        for (const event of events) {
          try {
            const value =
              event && typeof event === 'object' ? event.type : event;

            switch (resolveEventType(value)) {
              case 'shoot': {
                const now = audio.ctx.currentTime;
                if (
                  (hasShot || audio.lastShootAt !== 0) &&
                  now - audio.lastShootAt < 0.055
                ) {
                  break;
                }
                if (tone(880, 520, 0.06, 'square', 0.10)) {
                  audio.lastShootAt = now;
                  hasShot = true;
                }
                break;
              }
              case 'enemyhit':
                tone(300, 180, 0.05, 'triangle', 0.08);
                break;
              case 'enemydeath':
                noise(0.18, 0.22, 900);
                tone(220, 60, 0.16, 'sawtooth', 0.12);
                break;
              case 'shieldblock':
                tone(1400, 1100, 0.05, 'square', 0.06);
                break;
              case 'graze':
                tone(1250, 1750, 0.07, 'sine', 0.12);
                break;
              case 'dashthrough':
                tone(700, 1400, 0.09, 'sine', 0.14);
                break;
              case 'dash':
                noise(0.12, 0.10, 2400);
                break;
              case 'bomb':
                noise(0.5, 0.35, 500);
                tone(120, 40, 0.45, 'sine', 0.3);
                break;
              case 'playerhit':
                tone(200, 50, 0.25, 'sawtooth', 0.25);
                noise(0.2, 0.2, 700);
                break;
              case 'gempickup':
                tone(990, 1480, 0.06, 'sine', 0.08);
                break;
              case 'waveclear':
                [523, 659, 784].forEach((freq, index) => {
                  tone(freq, freq, 0.12, 'triangle', 0.12, index * 0.07);
                });
                break;
              case 'wavestart':
                tone(392, 523, 0.12, 'triangle', 0.10);
                break;
              case 'bossstart':
                tone(196, 196, 0.18, 'square', 0.16);
                tone(196, 196, 0.18, 'square', 0.16, 0.2);
                tone(147, 147, 0.3, 'square', 0.16, 0.42);
                break;
              case 'bossdeath':
                noise(0.7, 0.35, 600);
                [523, 784, 1046].forEach((freq, index) => {
                  tone(freq, freq, 0.24, 'triangle', 0.16, index * 0.12);
                });
                break;
              case 'bossphase':
                tone(330, 660, 0.15, 'square', 0.14);
                break;
              case 'upgradechosen':
                tone(659, 988, 0.1, 'triangle', 0.12);
                break;
              case 'gameover':
                [392, 330, 262, 196].forEach((freq, index) => {
                  tone(freq, freq, 0.16, 'triangle', 0.14, index * 0.16);
                });
                break;
              case 'mineexplode':
                noise(0.25, 0.25, 800);
                break;
            }
          } catch {}
        }
      } catch {}
    },
  };

  function tone(freqStart, freqEnd, dur, type, gainPeak, delay = 0) {
    try {
      const ctx = audio.ctx;
      if (!ctx || !audio.master) return false;

      const start = ctx.currentTime + delay;
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(freqStart, start);
      oscillator.frequency.linearRampToValueAtTime(freqEnd, start + dur);
      envelope.gain.setValueAtTime(gainPeak, start);
      envelope.gain.linearRampToValueAtTime(0.0001, start + dur);

      oscillator.connect(envelope);
      envelope.connect(audio.master);
      oscillator.start(start);
      oscillator.stop(start + dur);
      return true;
    } catch {
      return false;
    }
  }

  function noise(dur, gainPeak, filterFreq) {
    try {
      const ctx = audio.ctx;
      if (!ctx || !audio.master) return false;

      if (!noiseBuffer) {
        const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
        const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i += 1) {
          samples[i] = noiseRng.next() * 2 - 1;
        }
        noiseBuffer = buffer;
      }

      const start = ctx.currentTime;
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const envelope = ctx.createGain();

      source.buffer = noiseBuffer;
      source.loop = true;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, start);
      envelope.gain.setValueAtTime(gainPeak, start);
      envelope.gain.linearRampToValueAtTime(0.0001, start + dur);

      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(audio.master);
      source.start(start);
      source.stop(start + dur);
      return true;
    } catch {
      return false;
    }
  }

  return audio;
}
