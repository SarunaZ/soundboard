import { FREE_LIMITS } from '../monetization/limits.ts';

export function formatLibraryCount(count: number, isPro: boolean): string {
  return isPro ? `${count} sounds · Pro` : `${count} / ${FREE_LIMITS.librarySounds} sounds`;
}
