export type FeedbackShareContent = { title: string; message: string };
export type FeedbackResult = 'email' | 'share' | 'manual';

const FEEDBACK_URL = 'mailto:support@stimmyz.app?subject=Stimmyz%20feedback';
const SHARE_CONTENT: FeedbackShareContent = {
  title: 'Send Stimmyz feedback',
  message: 'Send feedback to support@stimmyz.app. No sound, recording, filename, or diagnostic data is attached automatically.',
};

/** Opens a user-controlled email draft, then offers a generic share route if no mail app is available. */
export async function openFeedback(
  openUrl: (url: string) => Promise<unknown>,
  share: (content: FeedbackShareContent) => Promise<unknown>,
): Promise<FeedbackResult> {
  try { await openUrl(FEEDBACK_URL); return 'email'; } catch { /* no mail handler */ }
  try { await share(SHARE_CONTENT); return 'share'; } catch { return 'manual'; }
}
