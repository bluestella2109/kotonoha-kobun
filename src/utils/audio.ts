import { SoundType } from '../types';

/**
 * Sound effects and BGM are disabled app-wide per user request.
 * Functions remain as lightweight no-ops to avoid breaking call sites.
 */
export function getSharedAudioContext(): AudioContext | null {
  return null;
}

export function playAlertSound(_type: SoundType = 'chime', _volume: number = 0) {}
export function playQuizPinponSound(_volume: number = 0) {}
export function playQuizBubuuSound(_volume: number = 0) {}
export function playHyoshigiSound(_volume: number = 0, _strikes: 1 | 2 = 2) {}
export function playCardFlipSound(_volume: number = 0) {}
export function playDojoFanfareSound(_volume: number = 0) {}
export function playSushiKeyClickSound(_volume: number = 0, _stepIndex: number = 0) {}
export function playSushiBackspaceSound(_volume: number = 0) {}
export function playSushiUrgentTickSound(_volume: number = 0) {}
export function playSushiErrorTapSound(_volume: number = 0) {}
export function playSushiServeSound(_volume: number = 0) {}
export function playSushiCashSound(_volume: number = 0, _combo: number = 1) {}
export function playSushiComboFeverSound(_volume: number = 0) {}
export function playSushiMissSound(_volume: number = 0) {}
export function setSushiBgmOptions(_volume: number, _isFever: boolean) {}
export function stopSushiBgm() {}
export function startSushiBgm(_volume: number = 0, _isFever: boolean = false) {}
export function playSoftWoodTapSound(_volume: number = 0) {}
export function playPageSlideSound(_volume: number = 0) {}
export function playMilestoneGoldChime(_volume: number = 0) {}
