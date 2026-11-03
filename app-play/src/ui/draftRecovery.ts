export type DraftRecoveryPage = 'board' | 'editor' | 'library' | 'pro';

export type ProReturnState = {
  page: DraftRecoveryPage;
  settingsVisible: boolean;
  resumeDraft: boolean;
};

export function captureProReturn(input: {
  page: DraftRecoveryPage;
  settingsVisible: boolean;
  hasDraft: boolean;
  draftHidden: boolean;
}): ProReturnState {
  return {
    page: input.page,
    settingsVisible: input.settingsVisible,
    resumeDraft: input.hasDraft && !input.draftHidden,
  };
}
