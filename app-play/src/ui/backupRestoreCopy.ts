import { FREE_LIMITS, type Usage } from '../monetization/limits.ts';

export function backupRestoreMessage(usage: Usage, isPro: boolean): string {
  const exceedsFreeCapacity = usage.boards > FREE_LIMITS.boards
    || usage.librarySounds > FREE_LIMITS.librarySounds
    || Object.values(usage.placementsByBoard).some((count) => count > FREE_LIMITS.padsPerBoard);
  if (!isPro && exceedsFreeCapacity) {
    return 'Your existing content is preserved and remains playable. This backup exceeds one or more Free limits. To add more, free up room or explore Stimmyz Pro.';
  }
  return 'Your saved sounds and boards are ready to use.';
}
