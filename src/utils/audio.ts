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
 * 日本語音声読み上げ（単語の読みを優先して参照する）
 * @param word 表示単語
 * @param reading 単語の読み（現代仮名遣い等）。指定されていればこちらを優先して読み上げる
 */
export function speakWord(word: string, reading?: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const targetText = (reading && reading.trim()) ? reading.trim() : word.trim();
    if (!targetText) return;

    const utterance = new SpeechSynthesisUtterance(targetText);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.92;
    utterance.pitch = 1.0;

    // Pick best Japanese voice if available
    const voices = window.speechSynthesis.getVoices();
    const jaVoice =
      voices.find(v => v.lang.startsWith('ja') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Kyoko') || v.name.includes('Otoya') || v.name.includes('Nanami'))) ||
      voices.find(v => v.lang.startsWith('ja'));
    if (jaVoice) {
      utterance.voice = jaVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch (e) {
    console.warn('SpeechSynthesis error:', e);
  }
}
