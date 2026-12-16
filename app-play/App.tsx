import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { getEffectiveClipPlaybackPreference } from './src/data/clipPlayback';
import { getPlaybackSnapshot, play, setMasterVolume, stop, stopPad, subscribePlayback, type PlaybackSnapshot } from './src/media/playbackEngine';
import { addClipToBoard, loadBoards, selectBoard, type BoardCollection } from './src/data/boards';
import { emptyBoardCollection } from './src/data/boardModel';
import { clearLocalClipArtwork, deleteLocalClip, initializeLocalLibrary, loadLocalClips, renameLocalClip, setLocalClipPresentation, type LocalClip } from './src/data/library';
import { loadPlayPreferences, savePlayPreferences } from './src/data/preferences';
import { commitDraftArtwork, disposeDraftArtwork, type DraftArtwork } from './src/media/artwork';
import { cleanupStalePlayCache } from './src/media/cacheMaintenance';
import { getRecoverableDeviceAudioCapture, isDeviceAudioCaptureSupported } from './src/media/deviceAudioCapture';
import { importSoundbites } from './src/media/soundbiteTransfer';
import { CreateFlow, type AssignmentTarget, type InitialAction } from './src/ui/CreateFlow';
import { ActionButton } from './src/ui/controls';
import { BoardIcon, EditorIcon, Icon, LibraryIcon } from './src/ui/Icons';
import { BoardScreen } from './src/ui/BoardScreen';
import { planNewClipAssignment, resolveAssignedPad } from './src/ui/boardAssignment';
import { BOARD_NAV_BAR_HEIGHT, boardStopDockGeometry } from './src/ui/boardScrollRail';
import { EditorScreen } from './src/ui/EditorScreen';
import { LibraryScreen } from './src/ui/LibraryScreen';
import { BrandHeader } from './src/ui/BrandHeader';
import { contrastForeground, useTheme, type ThemeName } from './src/ui/theme';
import { textColorForBackground } from './src/ui/contrast';
import { SettingsModal } from './src/ui/SettingsModal';
import { ClipPlaybackOptionsModal } from './src/ui/ClipPlaybackOptionsModal';
import { createDeviceOnboardingStorage } from './src/onboarding/storage';
import { OnboardingCoordinator } from './src/onboarding/finalize';
import { OnboardingFlow } from './src/ui/OnboardingFlow';
import { getEntitlementState, isPro, subscribeEntitlement, type EntitlementState } from './src/monetization/entitlements';
import { getBillingSnapshot, initializeBilling, purchasePro, restorePro, retryBilling, subscribeBilling, type BillingSnapshot } from './src/monetization/playBilling';
import { FREE_LIMITS } from './src/monetization/limits';
import { getUsage } from './src/data/usage';
import { QuotaExceededError } from './src/monetization/limits';
import { ProScreen } from './src/ui/ProScreen';
import { ProLimitDialog, type ProLimitKind } from './src/ui/ProLimitDialog';
import { captureProReturn, shouldPromptForHiddenDraft, type ProReturnState } from './src/ui/draftRecovery';

type Page = 'board' | 'editor' | 'library' | 'pro';
const stopDockGeometry = boardStopDockGeometry();

export default function App() {
  const [appearance, setAppearance] = useState<ThemeName>(() => {
    try { return loadPlayPreferences(isDeviceAudioCaptureSupported()).appearance; } catch { return 'Vanilla'; }
  });
  const { theme, isDark } = useTheme(appearance);
  const [page, setPage] = useState<Page>('board');
  const [boards, setBoards] = useState<BoardCollection>(() => emptyBoardCollection());
  const [clips, setClips] = useState<LocalClip[]>([]);
  const [dataReady, setDataReady] = useState(false);
  const [onboardingState, setOnboardingState] = useState<'loading' | 'welcome' | 'ready'>('loading');
  const [playback, setPlayback] = useState<PlaybackSnapshot>(() => getPlaybackSnapshot());
  const [flow, setFlow] = useState<{ target: AssignmentTarget; key: number; initialAction?: InitialAction; libraryOnly: boolean } | null>(null);
  const [flowHidden, setFlowHidden] = useState(false);
  const [assignmentTarget, setAssignmentTarget] = useState<AssignmentTarget>(null);
  const [retry, setRetry] = useState<{ clip: LocalClip; target: AssignmentTarget } | null>(null);
  const [recoverableDeviceCapture, setRecoverableDeviceCapture] = useState(false);
  const [error, setError] = useState('');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [playbackSoundId, setPlaybackSoundId] = useState<string | null>(null);
  const [dataRevision, setDataRevision] = useState(0);
  const [appOptionsMenu, setAppOptionsMenu] = useState(false);
  const [appOptionsPosition, setAppOptionsPosition] = useState({ left: 0, top: 0 });
  const [newBoardRequest, setNewBoardRequest] = useState(0);
  const [boardRevealRequest, setBoardRevealRequest] = useState<{ id: number; boardId: string; padId: string } | null>(null);
  const boardRevealSequence = useRef(0);
  const recoveryRefreshSequence = useRef(0);
  const [pendingNewBoard, setPendingNewBoard] = useState(false);
  const [entitlement, setEntitlement] = useState<EntitlementState>(() => getEntitlementState());
  const [billing, setBilling] = useState<BillingSnapshot>(() => getBillingSnapshot());
  const [limitDialog, setLimitDialog] = useState<{ kind: ProLimitKind; boardId?: string; current?: number } | null>(null);
  const [manageBoardRequest, setManageBoardRequest] = useState<{ id: number; boardId: string } | null>(null);
  const appOptionsButton = useRef<View>(null);
  const onboardingCoordinator = useRef<OnboardingCoordinator | null>(null);
  const proReturn = useRef<ProReturnState>({ page: 'board', settingsVisible: false, resumeDraft: false });
  const draftReturnPage = useRef<Page>('library');
  const pendingCreate = useRef<{ target: AssignmentTarget; initialAction?: InitialAction } | null>(null);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const usage = useMemo(() => ({
    placementsByBoard: Object.fromEntries(boards.boards.map((board) => [board.id, board.pads.filter((pad) => pad.clipId !== null).length])),
    boards: boards.boards.length,
    librarySounds: new Set(clips.map((clip) => clip.id)).size,
  }), [boards, clips]);
  const closePlaybackOptions = useCallback(() => setPlaybackSoundId(null), []);
  const openPro = useCallback(() => {
    proReturn.current = captureProReturn({ page: page === 'pro' ? proReturn.current.page : page, settingsVisible, hasDraft: Boolean(flow), draftHidden: flowHidden });
    if (proReturn.current.resumeDraft) setFlowHidden(true);
    pendingCreate.current = null; setSettingsVisible(false); setPlaybackSoundId(null); setLimitDialog(null); setPage('pro');
  }, [flow, flowHidden, page, settingsVisible]);
  const closePro = useCallback(() => {
    const destination = proReturn.current;
    setPage(destination.page); setSettingsVisible(destination.settingsVisible);
    if (destination.resumeDraft) { draftReturnPage.current = destination.page; setFlowHidden(false); }
  }, []);
  const onQuotaExceeded = useCallback((cause: QuotaExceededError) => {
    if (cause.kind === 'padsPerBoard') { setLimitDialog({ kind: cause.kind, boardId: cause.boardId, current: cause.current }); return true; }
    if (cause.kind === 'boards' || cause.kind === 'librarySounds' || cause.kind === 'advancedPlayback') { setLimitDialog({ kind: cause.kind }); return true; }
    return false;
  }, []);
  const requestNewBoard = useCallback(() => {
    if (!isPro() && getUsage().boards >= FREE_LIMITS.boards) { setLimitDialog({ kind: 'boards' }); return; }
    setAssignmentTarget(null); setPendingNewBoard(true); setPage('board');
  }, []);
  const goManageLimit = useCallback(() => {
    const context = limitDialog;
    pendingCreate.current = null;
    setLimitDialog(null);
    setSettingsVisible(false);
    if (context?.kind === 'librarySounds') setPage('library');
    else {
      if (context?.kind === 'padsPerBoard' && context.boardId) {
        const boardId = context.boardId;
        try { setBoards(selectBoard(boardId)); } catch { /* board may have changed since the limit was reached */ }
        setManageBoardRequest((previous) => ({ id: (previous?.id ?? 0) + 1, boardId }));
      }
      setPage('board');
    }
  }, [limitDialog]);

  const finishOnboarding = useCallback(async () => {
    let coordinator = onboardingCoordinator.current;
    if (!coordinator) {
      try {
        coordinator = new OnboardingCoordinator(await createDeviceOnboardingStorage());
        onboardingCoordinator.current = coordinator;
      } catch {
        setError('Your choice applies for this session, but onboarding could not be saved and may appear again after restart.');
        setOnboardingState('ready'); return;
      }
    }
    const result = await coordinator.finishOnboarding();
    if (result.message) setError(result.message);
    setOnboardingState('ready');
  }, []);

  const refresh = useCallback(() => {
    try { cleanupStalePlayCache(); initializeLocalLibrary(); setBoards(loadBoards()); setClips(loadLocalClips()); setDataReady(true); }
    catch (cause) { setDataReady(false); setError(cause instanceof Error ? cause.message : 'Could not read your Play library.'); }
  }, []);

  const refreshRecoverableDeviceCapture = useCallback(async () => {
    const sequence = ++recoveryRefreshSequence.current;
    try {
      const status = await getRecoverableDeviceAudioCapture();
      if (sequence === recoveryRefreshSequence.current) setRecoverableDeviceCapture(Boolean(status));
    } catch {
      if (sequence === recoveryRefreshSequence.current) setRecoverableDeviceCapture(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!dataReady || onboardingState !== 'ready') return;
    void refreshRecoverableDeviceCapture();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshRecoverableDeviceCapture();
    });
    return () => { recoveryRefreshSequence.current += 1; subscription.remove(); };
  }, [dataReady, onboardingState, refreshRecoverableDeviceCapture]);
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const coordinator = new OnboardingCoordinator(await createDeviceOnboardingStorage());
        onboardingCoordinator.current = coordinator;
        const state = await coordinator.resolveStartup();
        if (current) setOnboardingState(state);
      } catch { if (current) setOnboardingState('welcome'); }
    })();
    return () => { current = false; };
  }, []);
  useEffect(() => {
    const unsubEntitlement = subscribeEntitlement(setEntitlement);
    const unsubBilling = subscribeBilling(setBilling);
    return () => { unsubEntitlement(); unsubBilling(); };
  }, []);
  useEffect(() => {
    if (!dataReady || onboardingState !== 'ready') return;
    // Billing starts only after the local soundboard is ready; it never gates playback.
    void initializeBilling().catch(() => {});
  }, [dataReady, onboardingState]);
  useEffect(() => {
    if (page !== 'pro') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { closePro(); return true; });
    return () => subscription.remove();
  }, [page, closePro]);
  useEffect(() => {
    if (!dataReady || page !== 'board' || !pendingNewBoard) return;
    setNewBoardRequest((request) => request + 1);
    setPendingNewBoard(false);
  }, [dataReady, page, pendingNewBoard]);
  useEffect(() => { try { setMasterVolume(loadPlayPreferences(isDeviceAudioCaptureSupported()).masterVolume); } catch { setMasterVolume(1); } }, []);
  useEffect(() => subscribePlayback(setPlayback), []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') { stop(); return; }
      if (dataReady && onboardingState === 'ready' && !getBillingSnapshot().busy) void initializeBilling().catch(() => {});
    });
    return () => subscription.remove();
  }, [dataReady, onboardingState]);
  useEffect(() => () => stop(), []);

  const updateBoards = useCallback((next: BoardCollection) => {
    setBoards(next);
    setError('');
  }, []);

  const toggleAppOptions = useCallback(() => {
    if (appOptionsMenu) { setAppOptionsMenu(false); return; }
    appOptionsButton.current?.measureInWindow((x, y, width, height) => {
      const menuWidth = Math.min(176, windowWidth - 24);
      const menuHeight = 102;
      const left = Math.max(12, Math.min(x + width - menuWidth, windowWidth - menuWidth - 12));
      let top = y + 32;
      if (top + menuHeight > windowHeight - 12) top = Math.max(12, y - menuHeight + 12);
      setAppOptionsPosition({ left, top });
      setAppOptionsMenu(true);
    });
  }, [appOptionsMenu, windowHeight, windowWidth]);

  const resumeDraft = useCallback(() => { setPage(draftReturnPage.current); setFlowHidden(false); }, []);
  const requestBoardReveal = useCallback((boardId: string, padId: string) => {
    boardRevealSequence.current += 1;
    setBoardRevealRequest({ id: boardRevealSequence.current, boardId, padId });
  }, []);
  const startCreation = useCallback((target: AssignmentTarget, initialAction?: InitialAction, libraryOnly = false, recoveringCapture = false) => {
    if (shouldPromptForHiddenDraft(Boolean(flow), flowHidden)) {
      Alert.alert('Your sound draft is waiting', 'Resume the existing draft before starting another sound, or cancel this new creation.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Resume draft', onPress: resumeDraft },
      ]);
      return;
    }
    if (!dataReady) { setError('Load your Play data before creating a sound.'); return; }
    stop();
    if (!isPro() && !recoveringCapture) {
      try {
        const usage = getUsage();
        if (usage.librarySounds >= FREE_LIMITS.librarySounds) { setLimitDialog({ kind: 'librarySounds' }); return; }
        if (!libraryOnly) {
          const current = loadBoards();
          const destination = target?.boardId ? current.boards.find((item) => item.id === target.boardId) : current.boards.find((item) => item.id === current.activeBoardId);
          const targetPad = target?.padId ? destination?.pads.find((item) => item.id === target.padId) : null;
          const addsPlacement = targetPad ? targetPad.clipId === null : true;
          const occupied = destination ? usage.placementsByBoard[destination.id] ?? 0 : 0;
          if (addsPlacement && destination && occupied >= FREE_LIMITS.padsPerBoard) {
            pendingCreate.current = { target: { boardId: destination.id, ...(target?.padId ? { padId: target.padId, expectedClipId: target.expectedClipId } : {}) }, initialAction };
            setLimitDialog({ kind: 'padsPerBoard', boardId: destination.id, current: occupied });
            return;
          }
        }
      } catch { /* persisted save performs the authoritative check */ }
    }
    setFlowHidden(false);
    setFlow({ target: libraryOnly ? null : target, key: Date.now(), initialAction, libraryOnly });
  }, [dataReady, flow, flowHidden, resumeDraft]);
  const continueLibraryOnly = useCallback(() => {
    const request = pendingCreate.current;
    pendingCreate.current = null;
    setLimitDialog(null);
    if (request) startCreation(request.target, request.initialAction, true);
  }, [startCreation]);
  const cancelCreation = useCallback(() => { setFlow(null); setFlowHidden(false); refresh(); void refreshRecoverableDeviceCapture(); }, [refresh, refreshRecoverableDeviceCapture]);
  const manageLibraryForDraft = useCallback(() => { draftReturnPage.current = page; setPage('library'); setFlowHidden(true); }, [page]);
  const playClip = useCallback(async (clip: LocalClip, padId?: string, boardId?: string, protectedPlayback = false): Promise<void> => {
    try {
      if (clip.missing) throw new Error('This sound file is unavailable. Remove it from Library and import it again.');
      const preference = getEffectiveClipPlaybackPreference(clip.id);
      const board = boardId ? boards.boards.find((item) => item.id === boardId) : undefined;
      const runtimePadId = padId ?? clip.id;
      await play(clip.uri, runtimePadId, { soundId: clip.id, gain: preference.gain, repeat: preference.repeat, allowOverlap: board?.allowOverlap, protected: protectedPlayback });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not play this sound.');
      throw cause;
    }
  }, [boards]);

  const applyRestoredSettings = useCallback(() => {
    refresh();
    try { const preferences = loadPlayPreferences(isDeviceAudioCaptureSupported()); setAppearance(preferences.appearance); setMasterVolume(preferences.masterVolume); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not reload restored settings.'); }
    setDataRevision((revision) => revision + 1);
  }, [refresh]);

  const completeSave = useCallback(async (clip: LocalClip, target: AssignmentTarget, artwork?: DraftArtwork, libraryOnly = false): Promise<boolean> => {
    let presentationSaved = true;
    let artworkSaved = true;
    try { setLocalClipPresentation(clip.id, { icon: clip.icon, color: clip.color, colorEnd: clip.colorEnd, colorIndex: clip.colorIndex }); }
    catch { presentationSaved = false; }
    if (artwork) {
      try { commitDraftArtwork(clip.id, artwork); }
      catch { artworkSaved = false; }
      finally { disposeDraftArtwork(artwork); }
    }
    if (libraryOnly) {
      setClips(loadLocalClips()); setRetry(null); setPage('library'); setAssignmentTarget(null);
      setError('Sound saved to your Library. Add it to a pad whenever you have room.');
      return true;
    }
    try {
      const before = loadBoards();
      const destination = planNewClipAssignment(before, target);
      const { boardId } = destination;
      const updated = addClipToBoard(clip.id, boardId, target?.padId, true);
      const assignedPadId = resolveAssignedPad(updated, boardId, clip.id, target?.padId);
      setBoards(updated); setPage('board');
      requestBoardReveal(boardId, assignedPadId);
      setClips(loadLocalClips()); setRetry(null); setError(!presentationSaved ? 'Sound saved, but its icon or color could not be stored.' : !artworkSaved ? 'Sound saved, but its artwork could not be stored.' : ''); return true;
    } catch (cause) {
      setClips(loadLocalClips());
      if (cause instanceof QuotaExceededError && cause.kind === 'padsPerBoard') {
        setRetry(null); setError('Saved to Library without a pad assignment. You can free a pad or add it to another board with space.'); setLimitDialog({ kind: 'padsPerBoard', boardId: cause.boardId, current: cause.current }); return true;
      }
      setRetry({ clip, target });
      setError('Saved in Library; board assignment failed.');
      return false;
    }
  }, [requestBoardReveal]);

  const retryAssignment = useCallback(() => {
    if (!retry) return;
    const assign = () => {
      try {
        const before = loadBoards();
        const destination = planNewClipAssignment(before, retry.target ? { ...retry.target, expectedClipId: undefined } : null);
        const { boardId } = destination;
        const updated = addClipToBoard(retry.clip.id, boardId, retry.target?.padId, true);
        const assignedPadId = resolveAssignedPad(updated, boardId, retry.clip.id, retry.target?.padId);
        setBoards(updated); setPage('board');
        requestBoardReveal(boardId, assignedPadId);
        setRetry(null); setError('');
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'Board assignment still needs a retry.'); }
    };
    if (retry.target) {
      const current = retry.target.padId === undefined ? undefined : loadBoards().boards.find((board) => board.id === retry.target?.boardId)?.pads.find((pad) => pad.id === retry.target?.padId)?.clipId;
      if (retry.target.padId !== undefined && retry.target.expectedClipId !== undefined && current !== retry.target.expectedClipId) {
        Alert.alert('Pad contents changed', 'Assigning this sound will replace what is now on the selected pad.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Replace pad contents', style: 'destructive', onPress: assign },
        ]);
        return;
      }
    }
    assign();
  }, [requestBoardReveal, retry]);

  if (onboardingState !== 'ready') return <SafeAreaProvider><SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    {onboardingState === 'welcome' ? <OnboardingFlow theme={theme} onFinish={finishOnboarding} /> : null}
  </SafeAreaView></SafeAreaProvider>;

  return <SafeAreaProvider><SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <View style={[styles.shell, { paddingHorizontal: windowWidth <= 365 ? 12 : 18 }]}>
      <BrandHeader theme={theme} optionsButtonRef={appOptionsButton} onOptions={toggleAppOptions} hidden={settingsVisible || page === 'pro' || Boolean(flow && !flowHidden)} />
      {recoverableDeviceCapture && dataReady && page !== 'pro' && !settingsVisible && !flow ? <Pressable accessibilityRole="button" accessibilityLabel="Review interrupted device recording" onPress={() => startCreation(null, undefined, false, true)} style={[styles.recoveryBanner, { backgroundColor: theme.surface, borderColor: theme.accent }]}><Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>A device recording is ready to review</Text><Text style={{ color: textColorForBackground(theme.accent, theme.text, [theme.surface]), fontWeight: '900' }}>Review</Text></Pressable> : null}
      {page !== 'pro' && flow && flowHidden ? <Pressable accessibilityRole="button" onPress={resumeDraft} style={[styles.draftBanner, { backgroundColor: theme.surface, borderColor: theme.accent }]}><Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>Your sound draft is waiting</Text><Text style={{ color: theme.accent, fontWeight: '900' }}>Resume</Text></Pressable> : null}

      <View style={{ flex: 1 }}>
      <View style={[{ flex: 1, paddingBottom: page === 'pro' ? 0 : stopDockGeometry.clearance, marginHorizontal: page === 'pro' ? -(windowWidth <= 365 ? 12 : 18) : 0 }, settingsVisible && page !== 'pro' && { display: 'none' }]} collapsable={false} pointerEvents={settingsVisible && page !== 'pro' || flow && !flowHidden ? 'none' : 'auto'} accessibilityElementsHidden={settingsVisible && page !== 'pro' || Boolean(flow && !flowHidden)} importantForAccessibility={settingsVisible && page !== 'pro' || flow && !flowHidden ? 'no-hide-descendants' : 'auto'}>
      {page === 'pro' ? <ProScreen theme={theme} billing={billing} entitlement={entitlement} onBack={closePro}
        onPurchase={() => { void purchasePro(); }} onRestore={() => { void restorePro(); }} onRetry={() => { void retryBilling(); }} /> : <>
      {error ? <View style={[styles.notice, { borderColor: retry ? theme.danger : theme.border, backgroundColor: theme.surface }]}>
        <Text accessibilityLiveRegion="polite" style={{ color: theme.text, flex: 1 }}>{error}</Text>
        {retry ? <Pressable accessibilityRole="button" onPress={retryAssignment} style={[styles.retryButton, { backgroundColor: theme.danger }]}><Text style={{ color: contrastForeground(theme.danger), fontWeight: '800' }}>Retry</Text></Pressable> : null}
        <Pressable onPress={() => setError('')} accessibilityRole="button" accessibilityLabel="Dismiss message" hitSlop={8} style={styles.dismissNotice}><Text style={{ color: theme.muted, fontSize: 20 }}>×</Text></Pressable>
      </View> : null}

      {!dataReady ? <View style={styles.loadError}><Text style={{ color: theme.text, fontSize: 17, fontWeight: '800' }}>Your local library could not be opened.</Text>
        <Text style={{ color: theme.muted }}>{error || 'Try loading your Play data again.'} Your saved files have not been cleared.</Text><ActionButton label="Retry loading" onPress={refresh} theme={theme} variant="primary" /><ActionButton label="Open backup & restore" onPress={() => setSettingsVisible(true)} theme={theme} variant="secondary" /></View>
        : page === 'board' ? <BoardScreen key={dataRevision} theme={theme} collection={boards} clips={clips} onChange={updateBoards} onQuotaExceeded={onQuotaExceeded} newBoardRequest={newBoardRequest} manageBoardRequest={manageBoardRequest} revealRequest={boardRevealRequest} onRevealHandled={(id) => setBoardRevealRequest((current) => current?.id === id ? null : current)}
        onPlay={playClip} onCreate={(boardId, padId, initialAction) => {
          const expectedClipId = padId === undefined ? undefined : boards.boards.find((board) => board.id === boardId)?.pads.find((pad) => pad.id === padId)?.clipId;
          startCreation({ boardId, padId, expectedClipId }, initialAction);
        }} onAddClip={() => startCreation(null)} onAppearance={() => setSettingsVisible(true)} onPlaybackOptions={(soundId) => setPlaybackSoundId(soundId)}
          onAssignClip={(clip, target) => {
            const availableClip = loadLocalClips().find((item) => item.id === clip.id);
            if (!availableClip || availableClip.missing) throw new Error('This sound is no longer available in the Library.');
            const currentBoards = loadBoards();
            const targetBoard = currentBoards.boards.find((board) => board.id === target.boardId);
            if (!targetBoard) throw new Error('This board no longer exists.');
            if (target.padId !== undefined) {
              const targetPad = targetBoard.pads.find((pad) => pad.id === target.padId);
              if (!targetPad) throw new Error('The selected pad no longer exists.');
              if (targetPad.clipId !== null) throw new Error('The selected pad is no longer empty. Choose another free pad.');
            }
            const updated = addClipToBoard(clip.id, target.boardId, target.padId);
            const assignedPadId = resolveAssignedPad(updated, target.boardId, clip.id, target.padId);
            stop();
            stopPad(`${target.boardId}:${assignedPadId}`);
            setBoards(updated);
            requestBoardReveal(target.boardId, assignedPadId);
            setError('');
          }}
          onOpenLibrary={(target) => {
            const expectedClipId = target?.padId === undefined ? undefined : boards.boards.find((board) => board.id === target.boardId)?.pads.find((pad) => pad.id === target.padId)?.clipId;
            stop(); setAssignmentTarget(target ? { ...target, expectedClipId } : null); setPage('library');
          }} /> :
        page === 'editor' ? <EditorScreen theme={theme} onCreate={(initialAction) => startCreation(null, initialAction)} /> :
        <LibraryScreen theme={theme} clips={clips} boards={boards} assignmentTarget={assignmentTarget} isPro={entitlement.tier === 'pro'} onOpenPro={openPro} onPlay={(clip) => { void playClip(clip).catch(() => {}); }} onCreate={(initialAction) => startCreation(assignmentTarget, initialAction)} onPlaybackOptions={(clip) => setPlaybackSoundId(clip.id)}
          onImportSoundbites={async (signal) => { const result = await importSoundbites(signal); if (result) refresh(); return result; }}
          onChangeArtwork={(clip, artwork) => { try { if (artwork) commitDraftArtwork(clip.id, artwork, true); else clearLocalClipArtwork(clip.id); refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this artwork.'); } finally { if (artwork) disposeDraftArtwork(artwork); } }}
          onRename={(clip, title) => { try { renameLocalClip(clip.id, title.trim()); refresh(); } catch (cause) { Alert.alert('Could not rename sound', cause instanceof Error ? cause.message : 'Try again.'); } }}
          onDelete={(clip) => { try {
            const snapshot = getPlaybackSnapshot();
            for (const voice of [...snapshot.voices, ...snapshot.pendingProtected]) if (voice.soundId === clip.id) stopPad(voice.padId);
            for (const board of boards.boards) for (const pad of board.pads) if (pad.clipId === clip.id) stopPad(`${board.id}:${pad.id}`);
            stopPad(clip.id);
            deleteLocalClip(clip.id); refresh();
          } catch (cause) { Alert.alert('Could not delete sound', cause instanceof Error ? cause.message : 'Try again.'); } }}
          onAddToBoard={(clip, boardId, padId) => { try {
            const updated = addClipToBoard(clip.id, boardId, padId, true);
            const assignedPadId = resolveAssignedPad(updated, boardId, clip.id, padId);
            stop(); if (padId) stopPad(`${boardId}:${padId}`);
            setBoards(updated); setPage('board'); setAssignmentTarget(null); requestBoardReveal(boardId, assignedPadId); setError('');
          } catch (cause) { if (!onQuotaExceeded(cause as QuotaExceededError)) setError(cause instanceof Error ? cause.message : 'Could not add this sound to the board.'); } }}
          onAssignToTarget={(clip, target) => { try {
            const current = target.padId === undefined ? undefined : loadBoards().boards.find((board) => board.id === target.boardId)?.pads.find((pad) => pad.id === target.padId)?.clipId;
            if (target.padId !== undefined && target.expectedClipId !== undefined && current !== target.expectedClipId) throw new Error('The selected pad changed while you were browsing. Review the pad before trying again.');
            const updated = addClipToBoard(clip.id, target.boardId, target.padId, true);
            const assignedPadId = resolveAssignedPad(updated, target.boardId, clip.id, target.padId);
            stop(); if (target.padId) stopPad(`${target.boardId}:${target.padId}`);
            setBoards(updated); setPage('board'); setAssignmentTarget(null); requestBoardReveal(target.boardId, assignedPadId); setError('');
          } catch (cause) { if (!onQuotaExceeded(cause as QuotaExceededError)) setError(cause instanceof Error ? cause.message : target.padId ? 'Could not add this sound to the selected pad.' : 'Could not add this sound to the board.'); } }} />}
      </>}
      </View>
      </View>

      <SettingsModal visible={settingsVisible} theme={theme} appearance={appearance} bottomInset={playback.active ? stopDockGeometry.modalInset : stopDockGeometry.modalInset - stopDockGeometry.clearance} usage={usage} boardNames={boards.boards.map(({ id, name }) => ({ id, name }))} selectedBoardId={boards.activeBoardId} billing={billing} entitlement={entitlement} onOpenPro={openPro} onRestorePro={() => { void restorePro(); }} onBusyChange={setSettingsBusy} onClose={() => setSettingsVisible(false)} onDataChanged={applyRestoredSettings}
        onAppearanceChange={(option) => { setAppearance(option); try { savePlayPreferences({ appearance: option }, isDeviceAudioCaptureSupported()); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save appearance preference.'); } }} />

      {flow ? <View pointerEvents={flowHidden || page === 'pro' ? 'none' : 'auto'} accessibilityViewIsModal={!flowHidden && page !== 'pro'} importantForAccessibility={!flowHidden && page !== 'pro' ? 'yes' : 'no-hide-descendants'} style={[styles.flowOverlay, { backgroundColor: theme.background }, (flowHidden || page === 'pro') && { display: 'none' }]}>
        {Platform.OS === 'ios'
          ? <KeyboardAvoidingView style={[styles.flow, { paddingHorizontal: windowWidth <= 365 ? 12 : 18 }]} behavior="padding"><CreateFlow key={flow.key} active={!flowHidden && page !== 'pro'} theme={theme} target={flow.target} initialAction={flow.initialAction} libraryOnly={flow.libraryOnly} onCancel={cancelCreation} onSaved={completeSave} onManageLibrary={manageLibraryForDraft} onExplorePro={openPro} /></KeyboardAvoidingView>
          : <View style={[styles.flow, { paddingHorizontal: windowWidth <= 365 ? 12 : 18 }]}><CreateFlow key={flow.key} active={!flowHidden && page !== 'pro'} theme={theme} target={flow.target} initialAction={flow.initialAction} libraryOnly={flow.libraryOnly} onCancel={cancelCreation} onSaved={completeSave} onManageLibrary={manageLibraryForDraft} onExplorePro={openPro} /></View>}
      </View> : null}

      {playback.active ? <View pointerEvents="box-none" accessibilityElementsHidden={Boolean(flow && !flowHidden)} importantForAccessibility={flow && !flowHidden ? 'no-hide-descendants' : 'auto'} style={[styles.stopAllOverlay, { bottom: stopDockGeometry.bottom }]}><Pressable accessibilityRole="button" accessibilityLabel="Stop all sounds" onPress={stop} style={[styles.stopAll, { backgroundColor: theme.surface, borderColor: theme.danger }]}><Icon name="stop" size={17} color={theme.danger} /><Text style={{ color: theme.danger, fontWeight: '800', fontSize: 12 }}>Stop all</Text></Pressable></View> : null}
      {dataReady && page !== 'pro' ? <View accessibilityElementsHidden={Boolean(flow && !flowHidden)} importantForAccessibility={flow && !flowHidden ? 'no-hide-descendants' : 'auto'} style={[styles.bottomBar, { backgroundColor: theme.navSurface, borderColor: theme.border, marginHorizontal: -(windowWidth <= 365 ? 12 : 18) }]}>
        <NavButton label="Board" active={page === 'board'} theme={theme} disabled={settingsVisible && settingsBusy} onPress={() => { if (settingsBusy) return; if (page !== 'board') stop(); setSettingsVisible(false); setAssignmentTarget(null); setPage('board'); }}><BoardIcon size={29} color={page === 'board' ? theme.accent : theme.muted} /></NavButton>
        <NavButton label="Editor" active={page === 'editor'} theme={theme} disabled={settingsVisible && settingsBusy} onPress={() => { if (settingsBusy) return; if (page !== 'editor') stop(); setSettingsVisible(false); setAssignmentTarget(null); setPage('editor'); }}><EditorIcon size={29} color={page === 'editor' ? theme.accent : theme.muted} /></NavButton>
        <NavButton label="Library" active={page === 'library'} theme={theme} disabled={settingsVisible && settingsBusy} onPress={() => { if (settingsBusy) return; if (page !== 'library') stop(); setSettingsVisible(false); setAssignmentTarget(null); setPage('library'); }}><LibraryIcon size={29} color={page === 'library' ? theme.accent : theme.muted} /></NavButton>
      </View> : null}
    </View>
    <Modal visible={appOptionsMenu} transparent animationType="none" statusBarTranslucent onRequestClose={() => setAppOptionsMenu(false)}>
      <View style={styles.appOptionsRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setAppOptionsMenu(false)} accessibilityRole="button" accessibilityLabel="Close app options" />
        <View style={[styles.optionsMenu, { left: appOptionsPosition.left, top: appOptionsPosition.top, backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Pressable accessibilityRole="button" onPress={() => { setAppOptionsMenu(false); setSettingsVisible(true); }} style={styles.optionsRow}>
            <Icon name="settings" size={18} color={theme.text} /><Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>Playback &amp; settings</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setAppOptionsMenu(false); requestNewBoard(); }} style={styles.optionsRow}>
            <Icon name="plus" size={18} color={theme.text} /><Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>New board</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    <ClipPlaybackOptionsModal visible={playbackSoundId !== null} soundId={playbackSoundId} soundName={clips.find((clip) => clip.id === playbackSoundId)?.title} theme={theme} isPro={entitlement.tier === 'pro'} onClose={closePlaybackOptions} onUpgrade={openPro} />
    <ProLimitDialog visible={limitDialog !== null} kind={limitDialog?.kind ?? null} boardName={limitDialog?.boardId ? boards.boards.find((board) => board.id === limitDialog.boardId)?.name : undefined} count={limitDialog?.kind === 'padsPerBoard' && limitDialog.boardId ? Math.max(limitDialog.current ?? 0, usage.placementsByBoard[limitDialog.boardId] ?? 0) : limitDialog?.kind === 'boards' ? usage.boards : limitDialog?.kind === 'librarySounds' ? usage.librarySounds : 0} limit={limitDialog?.kind === 'padsPerBoard' ? FREE_LIMITS.padsPerBoard : limitDialog?.kind === 'boards' ? FREE_LIMITS.boards : limitDialog?.kind === 'librarySounds' ? FREE_LIMITS.librarySounds : 0} theme={theme} billing={billing} canSaveLibraryOnly={Boolean(pendingCreate.current)} onClose={() => { pendingCreate.current = null; setLimitDialog(null); }} onUpgrade={openPro} onManage={goManageLimit} onLibraryOnly={continueLibraryOnly} />
  </SafeAreaView></SafeAreaProvider>;
}

function NavButton({ label, active, theme, disabled = false, onPress, children }: { label: string; active: boolean; theme: ReturnType<typeof useTheme>['theme']; disabled?: boolean; onPress: () => void; children: ReactNode }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: active, disabled }} accessibilityLabel={label}
    style={[styles.navItem, disabled && { opacity: 0.55 }]}>
    {children}
    <Text style={{ color: active ? theme.accent : theme.muted, fontSize: 12, fontWeight: '700' }}>{label.toUpperCase()}</Text>
    <View style={[styles.navIndicator, { backgroundColor: active ? theme.accent : 'transparent' }]} />
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, shell: { flex: 1, paddingHorizontal: 18, paddingTop: 2 }, flow: { flex: 1, paddingHorizontal: 18, paddingTop: 8 }, flowOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 }, draftBanner: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, recoveryBanner: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  appOptionsRoot: { flex: 1 }, optionsMenu: { position: 'absolute', width: 176, borderWidth: 1, borderRadius: 14, paddingVertical: 6, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, elevation: 14 }, optionsRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 9 }, loadError: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, padding: 24 },
  notice: { minHeight: 50, borderRadius: 15, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7, alignItems: 'center', flexDirection: 'row', gap: 10 }, retryButton: { minHeight: 40, minWidth: 68, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, dismissNotice: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginVertical: -8, marginRight: -8 },
  bottomBar: { height: BOARD_NAV_BAR_HEIGHT, borderTopWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', marginHorizontal: -18 }, navItem: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 10, paddingBottom: 15, position: 'relative' }, navIndicator: { position: 'absolute', bottom: 5, height: 4, width: 70, borderRadius: 2 },
  stopAllOverlay: { position: 'absolute', left: 18, right: 18, height: 48, alignItems: 'center', justifyContent: 'center', zIndex: 12 }, stopAll: { minHeight: 48, alignSelf: 'center', borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
});
