import type { DeviceAudioStatus } from '../media/deviceAudioCapture.ts';

export type DeviceCaptureIssue = {
  kind: 'no-audio' | 'error';
  message: string;
  canRetryOpening: boolean;
};

const NO_AUDIO_GUIDANCE = 'Play audio in another app that permits capture before you press Stop. Stimmyz cannot record its own audio.';

/** Describe a terminal capture problem without discarding a ready native result. */
export function getDeviceCaptureIssue(status: DeviceAudioStatus, error?: unknown): DeviceCaptureIssue {
  const detail = error instanceof Error ? error.message : typeof error === 'string' ? error : status.error ?? '';
  const readyResult = status.state === 'ready' ? status.result : undefined;
  const invalidReadyResult = Boolean(readyResult && (!Number.isFinite(readyResult.durationMs) || readyResult.durationMs <= 0 || readyResult.frames <= 0));
  const nativeNoAudio = /no usable audio was captured/i.test(status.error ?? '');
  const emptyResultError = !readyResult && /no playable audio|recording is empty/i.test(detail);
  if (nativeNoAudio || invalidReadyResult || emptyResultError) {
    return { kind: 'no-audio', message: NO_AUDIO_GUIDANCE, canRetryOpening: false };
  }
  return {
    kind: 'error',
    message: detail || 'Device audio could not be opened. Try again or choose another source.',
    canRetryOpening: Boolean(readyResult),
  };
}
