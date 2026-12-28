export type AmbientTrackId =
  | 'koto_waves'
  | 'rain_bamboo'
  | 'shishi_odoshi'
  | 'furin_breeze'
  | 'silence_calm';

export interface AmbientTrackMeta {
  id: AmbientTrackId;
  label: string;
  shortLabel: string;
  description: string;
}

export const AMBIENT_TRACKS: AmbientTrackMeta[] = [];

interface AmbientState {
  isPlaying: boolean;
  trackId: AmbientTrackId;
  volume: number;
  pausedByGame: boolean;
}

const DISABLED_STATE: AmbientState = {
  isPlaying: false,
  trackId: 'koto_waves',
  volume: 0,
  pausedByGame: false,
};

export function subscribeAmbientState(_fn: (s: AmbientState) => void): () => void {
  return () => {};
}

export function getAmbientState(): AmbientState {
  return DISABLED_STATE;
}

export function startAmbientBgm(_trackId?: AmbientTrackId) {}
export function stopAmbientBgm() {}
export function toggleAmbientBgm() {}
export function setAmbientTrack(_trackId: AmbientTrackId) {}
export function setAmbientVolume(_volume: number) {}
