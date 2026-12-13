export type DraftRecoveryPage = 'board' | 'editor' | 'library' | 'pro';

export type ProReturnState = {
  page: DraftRecoveryPage;
  settingsVisible: boolean;
  resumeDraft: boolean;
};

/** A hidden in-progress draft must be resumed before a new creation can start. */
export function shouldPromptForHiddenDraft(hasDraft: boolean, draftHidden: boolean): boolean {
  return hasDraft && draftHidden;
}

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
