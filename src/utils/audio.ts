import { SoundType } from '../types';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  } catch (e) {
    console.warn('AudioContext not available:', e);
    return null;
  }
}

/**
 * Play a synthesized chime / tone when the word timer completes
 */
export function playAlertSound(type: SoundType = 'chime', volume: number = 0.8) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
  masterGain.connect(ctx.destination);

  switch (type) {
    case 'chime': {
      // Pleasant double bell chime (G5, C6)
      const notes = [
        { freq: 783.99, delay: 0, duration: 0.35 },
        { freq: 1046.5, delay: 0.1, duration: 0.55 },
      ];
      notes.forEach(({ freq, delay, duration }) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);

        noteGain.gain.setValueAtTime(0, now + delay);
        noteGain.gain.linearRampToValueAtTime(0.3, now + delay + 0.02);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(now + delay);
        osc.stop(now + delay + duration);
      });
      break;
    }

    case 'marimba': {
      // Mellow wooden percussive triad (E5, G#5, B5)
      const notes = [659.25, 830.61, 987.77];
      notes.forEach((freq, idx) => {
        const delay = idx * 0.04;
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + delay);

        noteGain.gain.setValueAtTime(0.4, now + delay);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.28);

        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(now + delay);
        osc.stop(now + delay + 0.3);
      });
      break;
    }

    case 'bell': {
      // High harmonic chime / Rin bell feel
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(1174.66, now); // D6
      osc2.frequency.setValueAtTime(2349.32, now); // D7

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(masterGain);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.7);
      osc2.stop(now + 0.7);
      break;
    }

    case 'beep': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.12);
      break;
    }

    case 'ping': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1318.51, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
      break;
    }

    case 'whistle': {
      const freq1 = 2520;
      const freq2 = 2880;
      const duration = 0.35;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(28, now);
      lfoGain.gain.setValueAtTime(110, now);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const whistleGain = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq1, now);
      osc2.frequency.setValueAtTime(freq2, now);

      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfoGain.connect(osc2.frequency);

      whistleGain.gain.setValueAtTime(0.001, now);
      whistleGain.gain.linearRampToValueAtTime(0.42, now + 0.018);
      whistleGain.gain.setValueAtTime(0.42, now + duration - 0.06);
      whistleGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc1.connect(whistleGain);
      osc2.connect(whistleGain);
      whistleGain.connect(masterGain);

      lfo.start(now);
      osc1.start(now);
      osc2.start(now);

      lfo.stop(now + duration);
      osc1.stop(now + duration);
      osc2.stop(now + duration);
      break;
    }
  }
}

/**
 * クイズ・ゲーム正解時の「ピンポーン♪」効果音
 */
export function playQuizPinponSound(volume: number = 0.8) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
    masterGain.connect(ctx.destination);

    // Classic bright two-tone Japanese quiz chime ("ピン・ポーン")
    const notes = [
      { freq: 880.0, delay: 0, duration: 0.16, peak: 0.34 },       // ピン (A5)
      { freq: 1174.66, delay: 0.105, duration: 0.48, peak: 0.38 }, // ポーン (D6)
    ];

    notes.forEach(({ freq, delay, duration, peak }) => {
      const fundamental = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(freq, now + delay);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, now + delay);

      noteGain.gain.setValueAtTime(0.001, now + delay);
      noteGain.gain.linearRampToValueAtTime(peak, now + delay + 0.01);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

      overtoneGain.gain.setValueAtTime(0.001, now + delay);
      overtoneGain.gain.linearRampToValueAtTime(peak * 0.22, now + delay + 0.008);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration * 0.55);

      fundamental.connect(noteGain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(noteGain);
      noteGain.connect(masterGain);

      fundamental.start(now + delay);
      overtone.start(now + delay);
      fundamental.stop(now + delay + duration + 0.02);
      overtone.stop(now + delay + duration + 0.02);
    });
  } catch (e) {
    console.warn('Pinpon sound failed:', e);
  }
}

/**
 * クイズ・ゲーム不正解時の「ブブー」効果音
 */
export function playQuizBubuuSound(volume: number = 0.8) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
    masterGain.connect(ctx.destination);

    // Warm low-passed studio buzzer ("ブッ・ブー")
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, now);
    filter.connect(masterGain);

    const pulses = [
      { freqStart: 146.83, freqEnd: 142.0, delay: 0, duration: 0.11 },
      { freqStart: 138.59, freqEnd: 124.0, delay: 0.145, duration: 0.27 },
    ];

    pulses.forEach(({ freqStart, freqEnd, delay, duration }) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const pulseGain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'square';

      osc1.frequency.setValueAtTime(freqStart, now + delay);
      osc1.frequency.linearRampToValueAtTime(freqEnd, now + delay + duration);

      osc2.frequency.setValueAtTime(freqStart * 1.02, now + delay);
      osc2.frequency.linearRampToValueAtTime(freqEnd * 1.02, now + delay + duration);

      pulseGain.gain.setValueAtTime(0.001, now + delay);
      pulseGain.gain.linearRampToValueAtTime(0.24, now + delay + 0.012);
      pulseGain.gain.setValueAtTime(0.24, now + delay + duration - 0.035);
      pulseGain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

      osc1.connect(pulseGain);
      osc2.connect(pulseGain);
      pulseGain.connect(filter);

      osc1.start(now + delay);
      osc2.start(now + delay);
      osc1.stop(now + delay + duration + 0.02);
      osc2.stop(now + delay + duration + 0.02);
    });
  } catch (e) {
    console.warn('Bubuu sound failed:', e);
  }
}

/**
 * 和風演出・拍子木（ひょうしぎ）「カンッ！カンッ！」合成効果音
 */
export function playHyoshigiSound(volume: number = 0.85, strikes: 1 | 2 = 2) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
    masterGain.connect(ctx.destination);

    const strikeOffsets = strikes === 1 ? [0] : [0, 0.16];

    strikeOffsets.forEach((offset, idx) => {
      const t = now + offset;
      // Sharp wooden click noise burst
      const bufferSize = Math.floor(ctx.sampleRate * 0.045);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 1850 : 1960, t);
      bp.Q.setValueAtTime(3.2, t);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.85, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      noise.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(masterGain);
      noise.start(t);

      // Resonant oak wood partials ("カァーン")
      const freqs = idx === 0 ? [1460, 2240, 3180] : [1520, 2320, 3280];
      freqs.forEach((freq, fIdx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = fIdx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, t + 0.12);

        const amp = fIdx === 0 ? 0.36 : fIdx === 1 ? 0.2 : 0.11;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

        osc.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    });
  } catch (e) {
    console.warn('Hyoshigi sound failed:', e);
  }
}

/**
 * 短冊・めくり札の立体フリップ音（「シュッ」）
 */
export function playCardFlipSound(volume: number = 0.45) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.07);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.065);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.01, Math.min(0.6, volume * 0.25)), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  } catch {
    // ignore
  }
}

/**
 * ボス撃破・昇段・全問達成時の華やかな和風ファンファーレ
 */
export function playDojoFanfareSound(volume: number = 0.85) {
  playHyoshigiSound(volume, 2);
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + 0.24;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now);
    masterGain.connect(ctx.destination);

    // Japanese Yo pentatonic celebratory arpeggio: D5, E5, G5, A5, D6
    const notes = [
      { freq: 587.33, delay: 0, dur: 0.22 },
      { freq: 659.25, delay: 0.08, dur: 0.22 },
      { freq: 783.99, delay: 0.16, dur: 0.24 },
      { freq: 880.0, delay: 0.24, dur: 0.28 },
      { freq: 1174.66, delay: 0.33, dur: 0.65 },
    ];

    notes.forEach(({ freq, delay, dur }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);

      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(0.26, now + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    });
  } catch (e) {
    console.warn('Dojo fanfare failed:', e);
  }
}

