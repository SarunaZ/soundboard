import { hasCompletedOnboarding, type OnboardingStorage } from './storage.ts';

export class OnboardingCoordinator {
  private operation: Promise<{ completed: boolean; completionSaved: boolean; message: string }> | null = null;
  private readonly storage: OnboardingStorage;
  constructor(storage: OnboardingStorage) { this.storage = storage; }

  async resolveStartup(): Promise<'welcome' | 'ready'> {
    try { return hasCompletedOnboarding(await this.storage.readCompletion()) ? 'ready' : 'welcome'; }
    catch { return 'welcome'; }
  }

  finishOnboarding(): Promise<{ completed: boolean; completionSaved: boolean; message: string }> {
    if (this.operation) return this.operation;
    const pending = this.storage.writeCompletion({ version: 1, completed: true })
      .then(() => ({ completed: true, completionSaved: true, message: '' }))
      .catch(() => ({ completed: true, completionSaved: false, message: 'Welcome could not be saved on this device and may appear again after restart.' }));
    this.operation = pending;
    void pending.finally(() => { if (this.operation === pending) this.operation = null; });
    return pending;
  }
}
