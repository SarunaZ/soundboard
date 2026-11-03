import { FREE_LIMITS, type Usage } from '../monetization/limits.ts';

export function backupRestoreMessage(usage: Usage, isPro: boolean): string {
  if (!isPro && Object.keys(FREE_LIMITS).some((kind) => usage[kind as keyof Usage] > FREE_LIMITS[kind as keyof typeof FREE_LIMITS])) {
    return 'Your existing content is preserved and remains playable. This backup exceeds one or more Free limits. To add more, free up room or explore Stimmyz Pro.';
  }
  return 'Your saved sounds and boards are ready to use.';
}
