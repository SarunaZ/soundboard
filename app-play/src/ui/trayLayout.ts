import type { PlayPreferences } from '../data/preferences';

export type TraySkin = NonNullable<PlayPreferences['traySkin']>;
export const PLAYBACK_DOCK_HEIGHT = 60;

export function trayLayout(skin: TraySkin, windowHeight: number) {
  if (skin === 'Classic') return { height: 78, bottom: 0, sides: 0 };
  return windowHeight <= 720
    ? { height: 86, bottom: 4, sides: 8 }
    : { height: 100, bottom: 8, sides: 8 };
}

export function trayHeight(skin: TraySkin, windowHeight: number) {
  const { height, bottom } = trayLayout(skin, windowHeight);
  return height + bottom;
}
