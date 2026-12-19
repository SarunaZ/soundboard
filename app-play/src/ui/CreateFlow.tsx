import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, AppState, BackHandler, Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { play, stop, stopPad, subscribePlayback } from '../media/playbackEngine';
import { useKeyboardInputReveal } from '../../../app-client/src/keyboard/useKeyboardInputReveal';
import { disposeLocalAudioSource, invalidateLocalAudioRender, pickLocalAudioSource, renderLocalAudioRange, saveLocalAudioRender, type LocalAudioRender, type LocalAudioSource } from '../media/localAudio';
import { createLocalAudioRecorder } from '../media/recording';
import { createDeviceRecordingRightsStorage, RecordingCommandGate, RecordingRightsCoordinator, type RecordingRightsStorage } from '../media/recordingRights';
import { createDeviceAudioCaptureController, getRecoverableDeviceAudioCapture, resumeDeviceAudioCaptureController, isDeviceAudioCaptureSupported, isDeviceAudioSourceAlreadyOwned, type DeviceAudioCaptureController, type DeviceAudioStatus } from '../media/deviceAudioCapture';
import { disposeDraftArtwork, type DraftArtwork } from '../media/artwork';
import type { LocalClip } from '../data/library';
import { ActionButton, Panel } from './controls';
import type { Theme } from './theme';
import { padGradientStops } from './PadGradient';
import { allocateNextPadColorIndex } from '../data/preferences';
import { formatTime, Waveform } from './Waveform';
import { pickGalleryArtwork } from './ArtworkPicker';
import { Icon } from './Icons';
import { QuotaExceededError } from '../monetization/limits';
import { pressSoundPadAnimation, releaseSoundPadAnimation, SoundPad } from './SoundPad';
import { contrastForeground, mixHex, textColorForBackground } from './contrast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddSoundSources } from './AddSoundSources';
import { RecordingRightsModal } from './RecordingRightsModal';
import { getDeviceCaptureIssue, type DeviceCaptureIssue } from './deviceCaptureOutcome';

export type AssignmentTarget = { boardId: string; padId?: string; expectedClipId?: string | null } | null;
export type InitialAction = 'file' | 'record' | 'device-audio';
type Step = 'source' | 'trim' | 'test' | 'details';
type CreationSource = 'mic' | 'device' | 'file';

function waitForForeground(signal: AbortSignal): Promise<boolean> {
  if (AppState.currentState === 'active') return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') finish(true);
    });
    const onAbort = () => finish(false);
    const finish = (active: boolean) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      subscription.remove();
      signal.removeEventListener('abort', onAbort);
      resolve(active);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    timeout = setTimeout(() => finish(AppState.currentState === 'active'), 2000);
    if (signal.aborted) finish(false);
  });
}

export function CreateFlow({ active = true, theme, target, initialAction, libraryOnly = false, onCancel, onSaved, onManageLibrary, onExplorePro }: {
  active?: boolean; theme: Theme; target: AssignmentTarget; initialAction?: InitialAction; libraryOnly?: boolean; onCancel: () => void; onSaved: (clip: LocalClip, target: AssignmentTarget, artwork?: DraftArtwork, libraryOnly?: boolean) => Promise<boolean>; onManageLibrary?: () => void; onExplorePro?: () => void;
}) {
  const [step, setStep] = useState<Step>('source');
  const [source, setSource] = useState<LocalAudioSource | null>(null);
  const [render, setRender] = useState<LocalAudioRender | null>(null);
  const [startMs, setStartMs] = useState(0);
  const [endMs, setEndMs] = useState(0);
  const [fineTune, setFineTune] = useState(false);
  const [trimLoop, setTrimLoop] = useState(false);
  const trimPlayer = useAudioPlayer(null, { updateInterval: 50 });
  const trimStatus = useAudioPlayerStatus(trimPlayer);
  // Subscribe before preparing the local file. Fast loads can otherwise finish
  // before the status hook starts listening to a newly created player.
  const trimUri = source?.uri;
  useEffect(() => {
    if (trimUri) trimPlayer.replace(trimUri);
  }, [trimPlayer, trimUri]);
  const trimPlaybackRequest = useRef(0);
  const trimLoopPending = useRef(false);
  const trimPlaybackWanted = useRef(false);
  const trimPositionMs = Math.max(0, Math.min(endMs - startMs, trimStatus.currentTime * 1000 - startMs));
  useEffect(() => {
    if (step !== 'trim' || !active) { trimPlaybackRequest.current += 1; trimPlaybackWanted.current = false; trimPlayer.pause(); return; }
    if (trimPlaybackWanted.current && ((trimStatus.playing && trimStatus.currentTime * 1000 >= endMs) || trimStatus.didJustFinish)) {
      trimPlayer.pause();
      if (!trimLoop) trimPlaybackWanted.current = false;
      if (trimLoop && !trimLoopPending.current) {
        trimLoopPending.current = true;
        const request = ++trimPlaybackRequest.current;
        void trimPlayer.seekTo(startMs / 1000).then(() => { if (request === trimPlaybackRequest.current) trimPlayer.play(); }).catch(() => setMessage('Could not repeat this preview.')).finally(() => { trimLoopPending.current = false; });
      }
    }
  }, [active, step, trimStatus.currentTime, trimStatus.playing, trimStatus.didJustFinish, trimLoop, endMs, startMs, trimPlayer]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active') { trimPlaybackRequest.current += 1; trimPlaybackWanted.current = false; trimPlayer.pause(); } });
    return () => { trimPlaybackRequest.current += 1; subscription.remove(); };
  }, [trimPlayer]);
  async function toggleTrimPreview() {
    const request = ++trimPlaybackRequest.current;
    if (trimStatus.playing) { trimPlaybackWanted.current = false; trimPlayer.pause(); return; }
    trimPlaybackWanted.current = true;
    try {
      stop();
      const position = trimPlayer.currentTime * 1000;
      if (position < startMs || position >= endMs - 20) await trimPlayer.seekTo(startMs / 1000);
      if (request === trimPlaybackRequest.current) trimPlayer.play();
    } catch { setMessage('Could not play this preview. Try selecting the file again.'); }
  }
  const [name, setName] = useState('');
  const icon = 'music';
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingStopped, setRecordingStopped] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [previewPositionMs, setPreviewPositionMs] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewComplete, setPreviewComplete] = useState(false);
  const [deviceStatus, setDeviceStatus] = useState<DeviceAudioStatus | null>(null);
  const [deviceRecoveryChecked, setDeviceRecoveryChecked] = useState(false);
  const [deviceCaptureIssue, setDeviceCaptureIssue] = useState<DeviceCaptureIssue | null>(null);
  const [message, setMessage] = useState('');
  const [rightsModalVisible, setRightsModalVisible] = useState(false);
  const [rightsError, setRightsError] = useState('');
  const [libraryQuotaError, setLibraryQuotaError] = useState(false);
  const [artwork, setArtwork] = useState<DraftArtwork | null>(null);
  const [imagePreparing, setImagePreparing] = useState(false);
  const [artworkImageFailed, setArtworkImageFailed] = useState(false);
  const [artMode, setArtMode] = useState<'default' | 'gallery'>('default');
  const [draftColorIndex, setDraftColorIndex] = useState<number | null>(null);
  const draftColorIndexRef = useRef<number | null>(null);
  const { fontScale, width: viewportWidth } = useWindowDimensions();
  const testPadWidth = Math.min(194, viewportWidth * 0.56);
  const stackFineTuneControls = fontScale > 1.2 || viewportWidth < 340;
  const controller = useRef<AbortController | null>(null);
  const sourceRef = useRef<LocalAudioSource | null>(null);
  const artworkRef = useRef<DraftArtwork | null>(null);
  const pendingCaptureRef = useRef<LocalAudioSource | null>(null);
  const saveLocked = useRef(false);
  const recorderRef = useRef<ReturnType<typeof createLocalAudioRecorder> | null>(null);
  const previewRequestRef = useRef(0);
  const previewWasActiveRef = useRef(false);
  const preparePendingRef = useRef(false);
  const previewAnimation = useRef({ scale: new Animated.Value(1), opacity: new Animated.Value(1), highlight: new Animated.Value(0) });
  const [reduceMotion, setReduceMotion] = useState(true);
  const deviceCaptureRef = useRef<DeviceAudioCaptureController | null>(null);
  const deviceRefreshPendingRef = useRef(false);
  const deviceResultHandledRef = useRef(false);
  const deviceSourceOfferedRef = useRef(false);
  const recoveredDeviceCaptureRef = useRef(false);
  const recordingRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const permissionPendingRef = useRef(false);
  const rightsRequestPendingRef = useRef(false);
  const rightsAcceptancePendingRef = useRef(false);
  const rightsOperationTokenRef = useRef(0);
  const rightsStorageRef = useRef<Promise<RecordingRightsStorage> | null>(null);
  const recordingGateRef = useRef<RecordingCommandGate | null>(null);
  const mountedRef = useRef(true);
  const initialActionStartedRef = useRef(false);
  const scrollRef = useRef<ScrollView | null>(null);
  const nameInputRef = useRef<TextInput | null>(null);
  const keyboardReveal = useKeyboardInputReveal(scrollRef, true);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  useEffect(() => {
    if (step !== 'test') resetTrimPreview();
  }, [step]);

  useEffect(() => {
    if (!active) {
      rightsOperationTokenRef.current += 1;
      recordingGateRef.current?.decline();
      setRightsModalVisible(false);
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (Keyboard.isVisible()) { Keyboard.dismiss(); return true; }
      if (recorderRef.current) { confirmDiscardRecording(); return true; }
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [active, step, busy, source, deviceRecoveryChecked]);

  useEffect(() => {
    if (active) return;
    resetTrimPreview();
    if (permissionPendingRef.current) controller.current?.abort();
    if (recorderRef.current) void interruptRecording();
    if (deviceCaptureRef.current) void discardDeviceCapture();
  }, [active]);

  useEffect(() => {
    if (!active || deviceRecoveryChecked) return;
    if (!isDeviceAudioCaptureSupported()) { setDeviceRecoveryChecked(true); return; }
    let cancelled = false;
    void getRecoverableDeviceAudioCapture().then((status) => {
      if (cancelled || !mountedRef.current) return;
      if (status && !deviceCaptureRef.current && !recorderRef.current) {
        initialActionStartedRef.current = true;
        const capture = resumeDeviceAudioCaptureController(status);
        deviceCaptureRef.current = capture;
        recoveredDeviceCaptureRef.current = true;
        setDeviceStatus(status);
      }
    }).catch(() => {
      if (!cancelled && mountedRef.current) setMessage('Could not check for a previous recording. You can still import a file.');
    }).finally(() => { if (!cancelled && mountedRef.current) setDeviceRecoveryChecked(true); });
    return () => { cancelled = true; };
  }, [active, deviceRecoveryChecked]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      rightsOperationTokenRef.current += 1;
      recordingGateRef.current?.decline();
      mountedRef.current = false;
      controller.current?.abort();
      previewRequestRef.current += 1;
      stop();
      recordingRef.current = false;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) void recorder.cancel().finally(() => recorder.dispose());
      const deviceCapture = deviceCaptureRef.current;
      deviceCaptureRef.current = null;
      if (deviceCapture) void deviceCapture.cancel().catch(() => {});
      const current = sourceRef.current;
      if (current) void disposeLocalAudioSource(current);
      const pending = pendingCaptureRef.current;
      pendingCaptureRef.current = null;
      if (pending) void disposeLocalAudioSource(pending);
      const draftArtwork = artworkRef.current;
      artworkRef.current = null;
      if (draftArtwork) disposeDraftArtwork(draftArtwork);
    };
  }, []);

  useEffect(() => {
    if (!active || !deviceRecoveryChecked || deviceCaptureRef.current || !initialAction || initialActionStartedRef.current) return;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      if (cancelled || !mountedRef.current || initialActionStartedRef.current) return;
      initialActionStartedRef.current = true;
      const op = new AbortController();
      controller.current = op;
      void waitForForeground(op.signal).then((foreground) => {
        if (!foreground || op.signal.aborted || !mountedRef.current) return;
        if (initialAction === 'file') void chooseSource();
        else void requestRecordingAction(initialAction);
      });
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [active, initialAction, deviceRecoveryChecked]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      const recorder = recorderRef.current;
      if (recorder && recordingRef.current) {
        const status = recorder.getStatus();
        setRecordingElapsedMs(status.elapsedMs);
        if (status.error) {
          recordingRef.current = false; setRecording(false); setRecordingStopped(false); setMessage(status.error);
          void discardActiveRecording();
        } else if (!status.isRecording) {
          recordingRef.current = false; setRecording(false); setRecordingStopped(true);
          setMessage('Recording reached its 60-second limit. Stop and use it, or discard it.');
        }
      }
      if (deviceCaptureRef.current && appStateRef.current === 'active' && !deviceRefreshPendingRef.current) void refreshDeviceCapture();
    }, 250);
    const subscription = AppState.addEventListener('change', (next) => {
      appStateRef.current = next;
      if (next !== 'active') resetTrimPreview();
      if (next !== 'active' && recorderRef.current) {
        void interruptRecording();
      }
      if (next === 'active' && deviceCaptureRef.current) void refreshDeviceCapture();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [active]);

  useEffect(() => {
    if (step !== 'test' || !source) return;
    const previewPadId = source.id;
    return subscribePlayback((snapshot) => {
      const voice = snapshot.voices.find((candidate) => candidate.padId === previewPadId);
      if (voice) {
        previewWasActiveRef.current = true;
        setPreviewPlaying(true);
        setPreviewPositionMs(Math.min(render?.durationMs ?? 0, voice.position * 1000));
        setPreviewComplete(false);
      } else {
        setPreviewPlaying(false);
        if (previewWasActiveRef.current) {
          previewWasActiveRef.current = false;
          setPreviewPositionMs(render?.durationMs ?? 0);
          setPreviewComplete(true);
        }
      }
    });
  }, [step, source, render]);

  async function discardActiveRecording() {
    recordingRef.current = false;
    setRecording(false);
    setRecordingStopped(false);
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      await recorder.cancel().catch(() => {});
      await recorder.dispose().catch(() => {});
    }
    setRecordingElapsedMs(0);
  }

  function confirmDiscardRecording() {
    Alert.alert('Discard recording?', 'The recording will be stopped and deleted. Your existing draft will be kept.', [
      { text: 'Keep recording', style: 'cancel' },
      { text: 'Discard recording', style: 'destructive', onPress: () => { void discardActiveRecording().then(() => setMessage('Recording discarded. Nothing was saved.')); } },
    ]);
  }

  async function interruptRecording() {
    controller.current?.abort();
    await discardActiveRecording();
    if (mountedRef.current) setMessage('Recording stopped when the app was interrupted. Nothing was saved.');
  }

  async function startRecording() {
    if (busy || recorderRef.current || deviceCaptureRef.current || permissionPendingRef.current) return;
    const op = new AbortController(); controller.current = op;
    permissionPendingRef.current = true;
    setBusy(true); setMessage('Allow microphone access to record a sound.');
    let recorder: ReturnType<typeof createLocalAudioRecorder> | null = null;
    try {
      const currentPermission = await getRecordingPermissionsAsync();
      const permission = currentPermission.granted ? currentPermission : await requestRecordingPermissionsAsync();
      permissionPendingRef.current = false;
      if (!mountedRef.current || op.signal.aborted) return;
      if (!permission.granted) {
        setMessage('Microphone access is off. Allow microphone access in your device settings, then try again.');
        return;
      }
      if (!(await waitForForeground(op.signal)) || op.signal.aborted || !mountedRef.current) {
        setMessage('Return to the app to start recording. Nothing was recorded.');
        return;
      }
      appStateRef.current = 'active';
      recorder = createLocalAudioRecorder();
      recorderRef.current = recorder;
      await recorder.start();
      if (recorderRef.current !== recorder || op.signal.aborted || !mountedRef.current || AppState.currentState !== 'active') {
        await recorder.cancel().catch(() => {}); await recorder.dispose().catch(() => {}); recorderRef.current = null;
        if (mountedRef.current) setMessage('Recording could not start because the app left the foreground. Nothing was saved.');
        return;
      }
      recordingRef.current = true;
      setRecording(true); setRecordingStopped(false); setRecordingElapsedMs(0); setMessage('');
    } catch (error) {
      if (recorder) {
        if (recorderRef.current === recorder) recorderRef.current = null;
        await recorder.cancel().catch(() => {});
        await recorder.dispose().catch(() => {});
      }
      const detail = error instanceof Error ? error.message : 'Microphone access was not available.';
      if (mountedRef.current) setMessage(detail);
    } finally { permissionPendingRef.current = false; if (mountedRef.current) setBusy(false); }
  }

  async function startAuthorizedRecording(action: InitialAction) {
    if (action === 'record') await startRecording();
    else if (action === 'device-audio') await startDeviceCapture();
  }

  async function requestRecordingAction(action: InitialAction) {
    if (!active || !mountedRef.current || busy || action === 'file' || rightsRequestPendingRef.current || rightsAcceptancePendingRef.current) return;
    rightsRequestPendingRef.current = true;
    const token = ++rightsOperationTokenRef.current;
    setRightsError('');
    try {
      rightsStorageRef.current ??= createDeviceRecordingRightsStorage();
      const rights = new RecordingRightsCoordinator(await rightsStorageRef.current);
      recordingGateRef.current ??= new RecordingCommandGate(rights);
      const decision = await recordingGateRef.current.request(action);
      if (!mountedRef.current || !active || token !== rightsOperationTokenRef.current) return;
      if (decision.type === 'start') await startAuthorizedRecording(decision.action);
      else if (decision.type === 'acknowledge') setRightsModalVisible(true);
    } catch {
      setMessage('Recording could not start because the local rights acknowledgment could not be checked. Try again.');
    } finally {
      rightsRequestPendingRef.current = false;
    }
  }

  function dismissRecordingRights() {
    rightsOperationTokenRef.current += 1;
    recordingGateRef.current?.decline();
    setRightsModalVisible(false);
    setRightsError('');
  }

  async function acceptRecordingRights() {
    if (!active || !mountedRef.current || busy || rightsAcceptancePendingRef.current) return;
    if (!recordingGateRef.current) { dismissRecordingRights(); return; }
    rightsAcceptancePendingRef.current = true;
    const token = rightsOperationTokenRef.current;
    setRightsError('');
    try {
      rightsStorageRef.current ??= createDeviceRecordingRightsStorage();
      const rights = new RecordingRightsCoordinator(await rightsStorageRef.current);
      recordingGateRef.current ??= new RecordingCommandGate(rights);
      const action = await recordingGateRef.current.accept();
      if (!mountedRef.current || !active || token !== rightsOperationTokenRef.current || !action) return;
      dismissRecordingRights();
      await startAuthorizedRecording(action);
    } catch {
      setRightsError('This acknowledgment could not be saved on this device. Recording remains unavailable. Try again.');
    } finally {
      rightsAcceptancePendingRef.current = false;
    }
  }

  async function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder || (!recordingRef.current && !recordingStopped) || busy) return;
    recordingRef.current = false; setRecording(false); setRecordingStopped(false); setBusy(true); setMessage('Preparing your recording…');
    const op = new AbortController(); controller.current = op;
    try {
      const captured = await recorder.stop(op.signal);
      await recorder.dispose().catch(() => {});
      pendingCaptureRef.current = captured;
      if (op.signal.aborted) { pendingCaptureRef.current = null; void disposeLocalAudioSource(captured); return; }
      recorderRef.current = null;
      const current = sourceRef.current;
      if (current) {
        Alert.alert('Use this recording?', 'This will replace the current draft. You can keep the existing draft instead.', [
          { text: 'Keep existing draft', style: 'cancel', onPress: () => {
            if (pendingCaptureRef.current === captured) pendingCaptureRef.current = null;
            void disposeLocalAudioSource(captured);
            setBusy(false); setMessage('Recording discarded. Your existing draft is ready.');
          } },
          { text: 'Use recording', onPress: () => { void adoptRecording(captured); } },
        ]);
      } else {
        await adoptRecording(captured);
      }
    } catch (error) {
      await recorder.cancel().catch(() => {});
      await recorder.dispose().catch(() => {});
      recorderRef.current = null;
      if (!op.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not finish this recording. Try again.');
      setBusy(false);
    }
  }

  async function startDeviceCapture() {
    if (busy || recorderRef.current || deviceCaptureRef.current || permissionPendingRef.current) return;
    const capture = createDeviceAudioCaptureController();
    recoveredDeviceCaptureRef.current = false;
    deviceCaptureRef.current = capture;
    deviceResultHandledRef.current = false;
    deviceSourceOfferedRef.current = false;
    setDeviceCaptureIssue(null);
    setDeviceStatus(capture.getStatus());
    setBusy(true); setMessage('');
    try {
      const status = await capture.start();
      if (!mountedRef.current || deviceCaptureRef.current !== capture) { await capture.cancel(); return; }
      setDeviceStatus(status);
      if (status.state === 'cancelled') {
        try { await capture.cancel(); deviceCaptureRef.current = null; setDeviceStatus(null); setMessage('Recording consent was cancelled. Nothing was saved.'); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'Device audio cleanup is still finishing.'); }
      } else if (status.state === 'failed') {
        await showDeviceCaptureIssue(capture, status);
      } else if (status.state === 'ready') {
        await finishDeviceCapture(capture);
      } else if (status.state === 'idle') {
        await showDeviceCaptureIssue(capture, status, status.error || 'Device audio recording did not start.');
      }
    } catch (error) {
      const status = capture.getStatus();
      if (status.state === 'cancelled') {
        try { await capture.cancel(); if (deviceCaptureRef.current === capture) deviceCaptureRef.current = null; setDeviceStatus(null); setDeviceCaptureIssue(null); setMessage('Recording consent was cancelled. Nothing was saved.'); }
        catch (cleanupError) { setDeviceStatus(status); setMessage(cleanupError instanceof Error ? cleanupError.message : 'Device audio cleanup is still finishing.'); }
      } else {
        await showDeviceCaptureIssue(capture, status, error);
      }
    } finally { if (mountedRef.current) setBusy(false); }
  }

  async function refreshDeviceCapture() {
    const capture = deviceCaptureRef.current;
    if (!capture || recoveredDeviceCaptureRef.current || deviceRefreshPendingRef.current || deviceResultHandledRef.current || AppState.currentState !== 'active') return;
    deviceRefreshPendingRef.current = true;
    try {
      const status = await capture.refresh();
      if (!mountedRef.current || capture !== deviceCaptureRef.current || deviceResultHandledRef.current) return;
      setDeviceStatus(status);
      if (status.state === 'ready') await finishDeviceCapture(capture);
      else if (status.state === 'failed') {
        deviceResultHandledRef.current = true;
        await showDeviceCaptureIssue(capture, status);
      } else if (status.state === 'cancelled') {
        deviceResultHandledRef.current = true;
        setDeviceCaptureIssue(null);
        setMessage(status.error || 'Device audio recording was cancelled. Nothing was saved.');
        try {
          await capture.cancel();
          if (deviceCaptureRef.current === capture) deviceCaptureRef.current = null;
          setDeviceStatus(null);
          deviceResultHandledRef.current = false;
        } catch (error) {
          setDeviceStatus(capture.getStatus());
          setMessage(error instanceof Error ? error.message : 'Device audio cleanup is still finishing. Use Discard to retry cleanup.');
        }
      }
    } catch (error) {
      if (mountedRef.current && capture === deviceCaptureRef.current) setMessage(error instanceof Error ? error.message : 'Could not check device audio recording status.');
    } finally { deviceRefreshPendingRef.current = false; }
  }

  async function showDeviceCaptureIssue(capture: DeviceAudioCaptureController, status: DeviceAudioStatus, error?: unknown) {
    if (!mountedRef.current || capture !== deviceCaptureRef.current) return;
    setDeviceStatus(status);
    setDeviceCaptureIssue(getDeviceCaptureIssue(status, error));
    setMessage('');
    if (status.state !== 'failed') return;
    try {
      await capture.cancel();
      if (!mountedRef.current || capture !== deviceCaptureRef.current) return;
      deviceCaptureRef.current = null;
      recoveredDeviceCaptureRef.current = false;
      setDeviceStatus(null);
    } catch (cleanupError) {
      if (mountedRef.current && capture === deviceCaptureRef.current) {
        setDeviceStatus(capture.getStatus());
        setMessage(cleanupError instanceof Error ? cleanupError.message : 'Device audio cleanup is still finishing. Use Discard to retry cleanup.');
      }
    }
  }

  async function stopDeviceCapture() {
    const capture = deviceCaptureRef.current;
    if (!capture || busy || deviceResultHandledRef.current) return;
    deviceResultHandledRef.current = true;
    setBusy(true); setMessage('Finishing device audio…');
    const op = new AbortController(); controller.current = op;
    try {
      const status = await capture.refresh();
      setDeviceStatus(status);
      if (status.state === 'ready') await finishDeviceCapture(capture, op.signal, true);
      else {
        const adopted = await capture.stop(op.signal);
        deviceCaptureRef.current = null;
        setDeviceStatus(null);
        if (mountedRef.current && !op.signal.aborted) await offerDeviceCapturedSource(capture, adopted.source, adopted.quiet);
        else await disposeLocalAudioSource(adopted.source);
      }
    } catch (error) {
      if (!op.signal.aborted && mountedRef.current) {
        const status = capture.getStatus();
        if (capture === deviceCaptureRef.current && (status.state === 'ready' || status.state === 'failed')) {
          await showDeviceCaptureIssue(capture, status, error);
          deviceResultHandledRef.current = deviceCaptureRef.current === capture;
        } else if (capture === deviceCaptureRef.current && status.state === 'cancelled') {
          try {
            await capture.cancel();
            if (deviceCaptureRef.current === capture) deviceCaptureRef.current = null;
            setDeviceStatus(null); setDeviceCaptureIssue(null); setMessage('Device audio recording was cancelled. Nothing was saved.');
            deviceResultHandledRef.current = false;
          } catch (cleanupError) {
            setDeviceStatus(capture.getStatus());
            setMessage(cleanupError instanceof Error ? cleanupError.message : 'Device audio cleanup is still finishing. Use Discard to retry cleanup.');
          }
        } else if (capture === deviceCaptureRef.current) {
          setDeviceStatus(status);
          setMessage(error instanceof Error ? error.message : 'Could not finish device audio recording.');
          deviceResultHandledRef.current = false;
        }
      }
    } finally { if (mountedRef.current) setBusy(false); }
  }

  async function finishDeviceCapture(capture: DeviceAudioCaptureController, signal?: AbortSignal, lockHeld = false) {
    if ((deviceResultHandledRef.current && !lockHeld) || capture !== deviceCaptureRef.current) return;
    deviceResultHandledRef.current = true;
    setBusy(true); setMessage('Preparing the captured audio for review…');
    try {
      const adopted = await capture.consumeReady(signal);
      if (capture !== deviceCaptureRef.current || !mountedRef.current || signal?.aborted) { await disposeLocalAudioSource(adopted.source); return; }
      deviceCaptureRef.current = null;
      recoveredDeviceCaptureRef.current = false;
      setDeviceStatus(null);
      await offerDeviceCapturedSource(capture, adopted.source, adopted.quiet);
    } catch (error) {
      if (mountedRef.current && !signal?.aborted) {
        const status = capture.getStatus();
        if (capture === deviceCaptureRef.current) await showDeviceCaptureIssue(capture, status, error);
      }
    } finally { if (mountedRef.current) setBusy(false); }
  }

  async function offerDeviceCapturedSource(capture: DeviceAudioCaptureController, captured: LocalAudioSource, quiet: boolean) {
    if (deviceSourceOfferedRef.current) {
      if (!isDeviceAudioSourceAlreadyOwned(captured, sourceRef.current, pendingCaptureRef.current)) await disposeLocalAudioSource(captured);
      return;
    }
    deviceSourceOfferedRef.current = true;
    if (deviceCaptureRef.current === capture) deviceCaptureRef.current = null;
    setDeviceStatus(null);
    await offerCapturedSource(captured, 'Device audio recording', quiet, 'device');
  }

  async function clearDeviceCaptureForChoice(): Promise<boolean> {
    const capture = deviceCaptureRef.current;
    if (capture) {
      deviceResultHandledRef.current = true;
      controller.current?.abort();
      try {
        await capture.cancel();
      } catch (error) {
        if (mountedRef.current && capture === deviceCaptureRef.current) {
          setDeviceStatus(capture.getStatus());
          setDeviceCaptureIssue(getDeviceCaptureIssue(capture.getStatus(), error));
          setMessage(error instanceof Error ? error.message : 'Device audio cleanup is still finishing. Use Discard to retry cleanup.');
        }
        return false;
      }
      if (!mountedRef.current) return false;
      if (deviceCaptureRef.current === capture) deviceCaptureRef.current = null;
    }
    deviceResultHandledRef.current = false;
    setDeviceStatus(null);
    setDeviceCaptureIssue(null);
    setMessage('');
    return true;
  }

  async function tryAgainDeviceCapture() {
    if (deviceCaptureIssue?.canRetryOpening && deviceCaptureRef.current) {
      confirmDiscardDeviceCapture(() => { void requestRecordingAction('device-audio'); });
      return;
    }
    if (!await clearDeviceCaptureForChoice() || !mountedRef.current) return;
    await requestRecordingAction('device-audio');
  }

  async function chooseAnotherDeviceSource() {
    if (deviceCaptureIssue?.canRetryOpening && deviceCaptureRef.current) {
      confirmDiscardDeviceCapture(() => { setDeviceCaptureIssue(null); setMessage(''); });
      return;
    }
    await clearDeviceCaptureForChoice();
  }

  function retryOpeningDeviceCapture() {
    const capture = deviceCaptureRef.current;
    if (!capture || capture.getStatus().state !== 'ready' || !capture.getStatus().result || busy) return;
    setDeviceCaptureIssue(null);
    deviceResultHandledRef.current = false;
    void finishDeviceCapture(capture, undefined, true);
  }

  async function discardDeviceCapture() {
    const capture = deviceCaptureRef.current;
    if (!capture) return;
    controller.current?.abort();
    try {
      await capture.cancel();
      if (deviceCaptureRef.current === capture) deviceCaptureRef.current = null;
      recoveredDeviceCaptureRef.current = false;
      deviceResultHandledRef.current = false;
      if (mountedRef.current) { setDeviceStatus(null); setDeviceCaptureIssue(null); setMessage('Device audio recording discarded. Nothing was saved.'); }
    } catch (error) {
      if (mountedRef.current) { setDeviceStatus(capture.getStatus()); setMessage(error instanceof Error ? error.message : 'Device audio cleanup is still finishing. Use Discard to retry cleanup.'); }
    }
  }

  function confirmDiscardDeviceCapture(afterDiscard?: () => void) {
    const ready = deviceStatus?.state === 'ready';
    Alert.alert(ready ? 'Discard completed recording?' : 'Discard device recording?', ready
      ? 'This will delete the completed temporary audio. Your existing draft will be kept.'
      : 'The capture will stop and its temporary audio will be deleted. Your existing draft will be kept.', [
      { text: ready ? 'Keep for later' : 'Keep recording', style: 'cancel' },
      { text: 'Discard recording', style: 'destructive', onPress: () => { void discardDeviceCapture().then(() => { if (!deviceCaptureRef.current) afterDiscard?.(); }); } },
    ]);
  }

  async function offerCapturedSource(captured: LocalAudioSource, title: string, quiet = false, sourceKind: CreationSource = 'mic') {
    pendingCaptureRef.current = captured;
    if (!mountedRef.current) { pendingCaptureRef.current = null; await disposeLocalAudioSource(captured); return; }
    if (quiet) {
      Alert.alert('Very quiet recording', sourceRef.current ? 'Review the waveform and preview this capture before saving. Replacing the current draft requires your choice. Quiet audio can mean silence or an app that limits capture.' : 'Review the waveform and preview this capture before saving. Quiet audio can mean silence or an app that limits capture.', [
        { text: 'Discard and retry', style: 'cancel', onPress: () => {
          if (pendingCaptureRef.current === captured) pendingCaptureRef.current = null;
          void disposeLocalAudioSource(captured);
          setBusy(false); setMessage('The quiet recording was discarded. You can try another compatible app.');
        } },
        ...(sourceRef.current ? [{ text: 'Keep existing draft', onPress: () => {
          if (pendingCaptureRef.current === captured) pendingCaptureRef.current = null;
          void disposeLocalAudioSource(captured); setBusy(false); setMessage('The quiet recording was discarded. Your existing draft is ready.');
        } }] : []),
        { text: sourceRef.current ? 'Replace and review' : 'Review recording', onPress: () => { void adoptRecording(captured, title, true, sourceKind); } },
      ]);
      return;
    }
    if (sourceRef.current) {
      Alert.alert('Review this recording?', 'This will replace the current draft after you choose to use it. You can keep editing the existing draft.', [
        { text: 'Keep existing draft', style: 'cancel', onPress: () => {
          if (pendingCaptureRef.current === captured) pendingCaptureRef.current = null;
          void disposeLocalAudioSource(captured);
          setBusy(false); setMessage('Recording discarded. Your existing draft is ready.');
        } },
        { text: 'Review recording', onPress: () => { void adoptRecording(captured, title, quiet, sourceKind); } },
      ]);
    } else await adoptRecording(captured, title, quiet, sourceKind);
  }

  function resetDraftColor() {
    draftColorIndexRef.current = null;
    setDraftColorIndex(null);
  }

  function reserveDraftColor(): number {
    if (draftColorIndexRef.current !== null) return draftColorIndexRef.current;
    const index = allocateNextPadColorIndex();
    draftColorIndexRef.current = index;
    setDraftColorIndex(index);
    return index;
  }

  async function adoptRecording(captured: LocalAudioSource, title = 'My recording', quiet = false, sourceKind: CreationSource = 'mic') {
    if (pendingCaptureRef.current === captured) pendingCaptureRef.current = null;
    if (!mountedRef.current) { await disposeLocalAudioSource(captured); return; }
    const current = sourceRef.current;
    if (current) await disposeLocalAudioSource(current);
    if (!mountedRef.current) { await disposeLocalAudioSource(captured); return; }
    clearArtwork(); resetDraftColor();
    sourceRef.current = captured; setSource(captured); setName(title); setStartMs(0); setEndMs(Math.min(60_000, captured.durationMs)); setRender(null); setFineTune(false); setStep('trim'); setMessage(quiet ? 'This capture is very quiet. Review the waveform and preview it; retry if you hear no useful audio.' : ''); setBusy(false); setRecordingElapsedMs(0);
  }

  function requestCancel() {
    if (!deviceRecoveryChecked) return;
    if (busy && recoveredDeviceCaptureRef.current) { setMessage('Please wait for the captured audio to finish opening.'); return; }
    if (recoveredDeviceCaptureRef.current) { leaveRecoveredCapture(); return; }
    if (deviceCaptureRef.current) { confirmDiscardDeviceCapture(); return; }
    if (permissionPendingRef.current) {
      controller.current?.abort(); permissionPendingRef.current = false; setBusy(false);
      if (sourceRef.current) setMessage('Microphone request cancelled. Your existing draft is ready.');
      else onCancel();
      return;
    }
    if (recorderRef.current) { confirmDiscardRecording(); return; }
    if (saveLocked.current) { setMessage('Saving is in progress. Please wait before leaving.'); return; }
    if (busy && !sourceRef.current) {
      controller.current?.abort();
      onCancel();
      return;
    }
    if (busy) { setMessage('Please wait for the current operation to finish.'); return; }
    if (!sourceRef.current) { onCancel(); return; }
    Alert.alert('Discard this sound?', 'Your current trim and name will be removed.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { controller.current?.abort(); onCancel(); } },
    ]);
  }

  function goBack() {
    if (!deviceRecoveryChecked) return;
    if (busy && recoveredDeviceCaptureRef.current) { setMessage('Please wait for the captured audio to finish opening.'); return; }
    if (recoveredDeviceCaptureRef.current) { leaveRecoveredCapture(); return; }
    if (deviceCaptureRef.current) { confirmDiscardDeviceCapture(); return; }
    if (permissionPendingRef.current) { requestCancel(); return; }
    if (recorderRef.current) { confirmDiscardRecording(); return; }
    if (busy && sourceRef.current) { setMessage(saveLocked.current ? 'Saving is in progress. Please wait before leaving.' : 'Please wait for the current operation to finish.'); return; }
    if (step === 'details') setStep('test');
    else if (step === 'test') adjustTrim();
    else if (step === 'trim') { resetTrimPreview(); setStep('source'); }
    else requestCancel();
  }

  function leaveRecoveredCapture() {
    deviceCaptureRef.current = null;
    recoveredDeviceCaptureRef.current = false;
    setDeviceStatus(null);
    if (sourceRef.current) {
      setStep('source');
      setMessage('The completed device recording is kept for later. Your current draft is ready.');
    } else onCancel();
  }

  function adjustTrim() {
    resetTrimPreview();
    const currentSource = sourceRef.current;
    const currentRender = render;
    if (currentSource && currentRender) void invalidateLocalAudioRender(currentSource, currentRender).catch((error) => {
      if (mountedRef.current) setMessage(error instanceof Error ? error.message : 'Could not clear the previous preview.');
    });
    setRender(null);
    setStep('trim');
    setMessage('');
  }

  async function chooseSource() {
    controller.current?.abort();
    const previous = sourceRef.current;
    const previousStep = step;
    setBusy(true); setMessage('Choose one audio file to begin.'); setStep('source');
    const op = new AbortController(); controller.current = op;
    try {
      const picked = await pickLocalAudioSource(op.signal);
      if (!picked) { if (!op.signal.aborted) { setBusy(false); setStep(previousStep); setMessage(''); } return; }
      if (op.signal.aborted) { void disposeLocalAudioSource(picked); return; }
      if (previous) await disposeLocalAudioSource(previous);
      if (op.signal.aborted) { void disposeLocalAudioSource(picked); return; }
      clearArtwork(); resetDraftColor();
      sourceRef.current = picked; setSource(picked); setName(picked.title.slice(0, 100)); setStartMs(0); setEndMs(Math.min(60_000, picked.durationMs)); setRender(null); setFineTune(false); setStep('trim'); setMessage('');
    } catch (error) { if (!op.signal.aborted) {
      setStep(previousStep); setMessage(error instanceof Error ? error.message : 'Could not open that audio file.');
    } }
    finally { if (!op.signal.aborted) setBusy(false); }
  }

  function setRange(start: number, end: number) {
    if (preparePendingRef.current) return;
    resetTrimPreview();
    stop();
    const currentRender = render;
    setStartMs(start); setEndMs(end); setRender(null);
    if (source && currentRender) void invalidateLocalAudioRender(source, currentRender).catch((error) => {
      if (mountedRef.current) setMessage(error instanceof Error ? error.message : 'The previous preview could not be cleared yet.');
    });
  }

  function nudge(which: 'start' | 'end', amount: number) {
    if (!source || preparePendingRef.current) return;
    const minimum = Math.min(100, source.durationMs);
    const maximum = Math.min(60_000, source.durationMs);
    if (which === 'start') setRange(Math.max(Math.max(0, endMs - maximum), Math.min(endMs - minimum, startMs + amount)), endMs);
    else setRange(startMs, Math.min(source.durationMs, Math.max(startMs + minimum, Math.min(startMs + maximum, endMs + amount))));
  }

  function resetTrimPreview() {
    previewRequestRef.current += 1;
    trimPlaybackRequest.current += 1;
    trimPlaybackWanted.current = false;
    trimPlayer.pause();
    const currentSource = sourceRef.current;
    if (currentSource) stopPad(currentSource.id);
    previewWasActiveRef.current = false;
    if (mountedRef.current) {
      setPreviewPlaying(false);
      setPreviewComplete(false);
      setPreviewPositionMs(0);
    }
  }

  async function playDraftPreview() {
    if (!source || !render) return;
    const request = ++previewRequestRef.current;
    previewWasActiveRef.current = false;
    setPreviewPlaying(false);
    setPreviewComplete(false); setPreviewPositionMs(0); setMessage('');
    try {
      await play(render.uri, source.id, { repeat: 'once', gain: 1 });
    }
    catch (error) { if (request === previewRequestRef.current && mountedRef.current) setMessage(error instanceof Error ? error.message : 'Could not play this sound.'); }
  }

  async function renderRange() {
    if (!source || preparePendingRef.current) return;
    preparePendingRef.current = true;
    resetTrimPreview();
    controller.current?.abort();
    const op = new AbortController(); controller.current = op; setBusy(true); setMessage('Preparing your sound…');
    try {
      reserveDraftColor();
      const existing = render && render.startMs === startMs && render.endMs === endMs ? render : null;
      const rendered = existing ?? await renderLocalAudioRange(source, startMs, endMs, op.signal);
      if (op.signal.aborted || sourceRef.current !== source || controller.current !== op) return;
      setRender(rendered); setPreviewPositionMs(0); setPreviewComplete(false); setStep('test'); setMessage('');
    } catch (error) {
      if (!op.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not render this range. Choose a shorter section and try again.');
    } finally {
      preparePendingRef.current = false;
      if (!op.signal.aborted) setBusy(false);
    }
  }

  async function save() {
    if (!source || !render || saveLocked.current || imagePreparing) return;
    const cleanName = name.trim();
    if (!cleanName) { setMessage('Give this sound a name before saving.'); return; }
    const colorIndex = draftColorIndexRef.current;
    if (colorIndex === null) { setMessage('Preview your sound before saving.'); return; }
    saveLocked.current = true;
    setLibraryQuotaError(false);
    const op = new AbortController(); controller.current = op; setBusy(true); setMessage('Saving to Library…');
    try {
      // Reserve before writing audio so a settings I/O failure cannot leave a
      // committed clip with no stable gradient and invite an accidental retry.
      const [color, colorEnd] = padGradientStops(colorIndex);
      const clip = await saveLocalAudioRender(source, render, cleanName, op.signal);
      if (op.signal.aborted) return;
      try {
        const assigned = await onSaved({ ...clip, icon, color, colorEnd, colorIndex }, target, artworkRef.current ?? undefined, libraryOnly);
        // The app callback owns the local artwork after it copies it into library storage.
        artworkRef.current = null;
        setArtwork(null);
        setMessage(libraryOnly ? 'Saved to your Library.' : assigned ? 'Saved to your Library and board.' : 'Saved to Library. Board assignment failed; retry is available.');
      } catch {
        setMessage('Saved to Library. Board assignment failed; retry is available.');
      }
      onCancel();
    } catch (error) {
      if (!op.signal.aborted) {
        if (error instanceof QuotaExceededError && error.kind === 'librarySounds') {
          setLibraryQuotaError(true);
          setMessage('Your Library reached its Free sound limit while this draft was open. Your recording and edits are still here.');
        } else setMessage(error instanceof Error ? error.message : 'Could not save this sound. You can retry.');
        saveLocked.current = false;
      }
    } finally { if (!op.signal.aborted) setBusy(false); }
  }

  function clearArtwork() {
    const previous = artworkRef.current;
    artworkRef.current = null;
    setArtwork(null);
    if (previous) disposeDraftArtwork(previous);
  }

  function adoptArtwork(next: DraftArtwork) {
    const previous = artworkRef.current;
    artworkRef.current = next;
    setArtwork(next);
    setArtworkImageFailed(false);
    if (previous) disposeDraftArtwork(previous);
    setMessage('');
  }

  async function chooseGalleryArtwork() {
    if (busy || imagePreparing) return;
    setImagePreparing(true);
    try {
      const next = await pickGalleryArtwork();
      if (!mountedRef.current) { if (next) disposeDraftArtwork(next); return; }
      if (next) { setArtMode('gallery'); adoptArtwork(next); }
    } catch (error) {
      if (mountedRef.current) setMessage(error instanceof Error ? error.message : 'Could not open that image. Choose another one.');
    } finally { if (mountedRef.current) setImagePreparing(false); }
  }

  const steps: Array<{ id: Step; label: string }> = [{ id: 'source', label: 'Source' }, { id: 'trim', label: 'Trim' }, { id: 'details', label: 'Details' }];
  const activeIndex = steps.findIndex((item) => item.id === step);
  const deviceActive = Boolean(deviceStatus && ['requesting-permission', 'preparing', 'recording', 'stopping', 'ready'].includes(deviceStatus.state));
  const activeStepColor = theme.accentInk;
  const recordingHintColor = textColorForBackground(theme.muted, theme.text, [theme.surface]);
  const previewColors = padGradientStops(draftColorIndex ?? 15);
  const previewClip: LocalClip | null = source && render ? {
    id: source.id, title: name.trim() || source.title, durationMs: Math.round(render.durationMs), createdAt: '', extension: 'wav',
    uri: render.uri, missing: false, icon, color: previewColors[0], colorEnd: previewColors[1], colorIndex: draftColorIndex ?? 15,
  } : null;
  return <View style={styles.root}>
    <View style={styles.header}>
      <Pressable onPress={goBack} disabled={busy && Boolean(source) && !recordingRef.current} accessibilityRole="button" accessibilityLabel={recording ? 'Discard recording' : step === 'source' ? 'Cancel sound creation' : 'Back'} style={styles.back}><Icon name="back" size={28} color={theme.text} /></Pressable>
        <Text style={{ color: theme.text, fontSize: 20, lineHeight: 27, fontWeight: '700', letterSpacing: 0.4, top: 1.5, flex: 1, textAlign: 'center' }}>{step === 'test' ? 'Test your sound' : 'Create a sound'}</Text>
      <View style={{ width: 36 }} />
    </View>
    {step !== 'test' ? <View accessibilityRole="progressbar" accessibilityLabel={`${steps[activeIndex]!.label}, step ${activeIndex + 1} of 3`} style={styles.progress}>
      <View pointerEvents="none" style={styles.connectorLayer}>
        {steps.slice(1).map((item, index) => <View key={item.id} style={[styles.connector, { backgroundColor: theme.border }]} />)}
      </View>
      {steps.map((item, index) => <View key={item.id} style={styles.progressItem}>
        <View style={[styles.progressDot, { backgroundColor: index <= activeIndex ? theme.actionFill : theme.raised, borderColor: index <= activeIndex ? theme.actionFill : theme.border }]}>{index < activeIndex ? <Icon name="check" size={16} color={activeStepColor} /> : <Text style={{ color: index === activeIndex ? activeStepColor : theme.muted, fontSize: 12, fontWeight: '800' }}>{index + 1}</Text>}</View>
        <Text numberOfLines={2} style={{ color: index === activeIndex ? theme.accent : theme.muted, fontSize: 11, lineHeight: 15, fontWeight: index === activeIndex ? '800' : '400', textAlign: 'center', flexShrink: 1 }}>{item.label}</Text>
      </View>)}
    </View> : null}
    <ScrollView ref={scrollRef} style={styles.scroll} onLayout={keyboardReveal.onViewportLayout} onScroll={keyboardReveal.onScroll} scrollEventThrottle={16} contentContainerStyle={step === 'test' ? [styles.testContent, { paddingTop: 28 }] : step === 'trim' ? styles.trimContent : step === 'details' ? styles.detailsContent : styles.content} keyboardShouldPersistTaps="handled">
      {step === 'source' ? <View style={styles.sourceScreen}>
        {!recording && !recordingStopped && !deviceActive && !deviceCaptureIssue ? <>
          <AddSoundSources variant="flow" theme={theme} onSelect={(action) => action === 'file' ? void chooseSource() : void requestRecordingAction(action)} disabled={busy || !deviceRecoveryChecked} />
          {source ? <Panel theme={theme} style={styles.currentDraft}>
            <Text style={{ color: theme.text, fontWeight: '800' }}>Current draft</Text><Text style={{ color: theme.muted }} numberOfLines={1}>{source.title} · {formatTime(source.durationMs)}</Text>
            <ActionButton label="Continue editing this draft" onPress={() => { setStep('trim'); setMessage(''); }} theme={theme} variant="primary" disabled={busy} />
          </Panel> : null}
        </> : null}
        {recording || recordingStopped ? <Panel theme={theme} style={styles.recordingPanel}>
          <View style={styles.recordingHeadline}><View style={styles.recordingDot} /><Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>{recordingStopped ? 'Recording stopped' : 'Recording a sound'}</Text></View>
          <Text style={{ color: theme.text, fontSize: 34, fontVariant: ['tabular-nums'], fontWeight: '800' }}>{formatTime(recordingElapsedMs)}</Text>
          <Text style={{ color: theme.muted }}>{recordingStopped ? 'The recording reached the 60-second limit.' : 'Keep this screen open. Recording stops if you leave the app.'}</Text>
          <ActionButton label={recordingStopped ? 'Use recording' : 'Stop recording'} icon={recordingStopped ? undefined : '■'} onPress={() => void stopRecording()} theme={theme} variant="recording" disabled={busy} />
          <ActionButton label="Discard" onPress={confirmDiscardRecording} theme={theme} variant="quiet" />
        </Panel> : null}
        {deviceCaptureIssue ? <Panel theme={theme} style={styles.recordingPanel}>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 18, textAlign: 'center' }}>{deviceCaptureIssue.kind === 'no-audio' ? 'No audio captured' : deviceStatus?.state === 'ready' && deviceStatus.result ? 'Could not open captured audio' : 'Device audio unavailable'}</Text>
          <Text accessibilityLiveRegion="polite" style={{ color: recordingHintColor, textAlign: 'center', lineHeight: 21 }}>{deviceCaptureIssue.message}</Text>
          {deviceCaptureIssue.canRetryOpening ? <ActionButton label="Retry opening captured audio" onPress={retryOpeningDeviceCapture} theme={theme} variant="primary" disabled={busy} /> : null}
          <ActionButton label="Try again" onPress={() => void tryAgainDeviceCapture()} theme={theme} variant={deviceCaptureIssue.canRetryOpening ? 'secondary' : 'primary'} disabled={busy} />
          <ActionButton label="Choose another source" onPress={() => void chooseAnotherDeviceSource()} theme={theme} variant="quiet" disabled={busy} />
        </Panel> : null}
        {deviceActive && !deviceCaptureIssue ? <Panel theme={theme} style={styles.recordingPanel}>
          <View style={styles.recordingHeadline}><View style={styles.recordingDot} /><Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>{deviceStatus?.state === 'ready' ? 'Completed device recording' : busy || deviceStatus?.state === 'stopping' ? 'Finishing device audio' : deviceStatus?.state === 'requesting-permission' ? 'Waiting for Android consent' : 'Recording device audio'}</Text></View>
          <Text style={{ color: theme.text, fontSize: 34, fontVariant: ['tabular-nums'], fontWeight: '800' }}>{formatTime(deviceStatus?.state === 'ready' ? deviceStatus.result?.durationMs ?? deviceStatus.elapsedMs : deviceStatus?.elapsedMs ?? 0)}</Text>
          {deviceStatus?.state === 'recording' && deviceStatus.audioDetected !== undefined ? <Text style={{ color: theme.text, fontWeight: '800', textAlign: 'center' }}>{deviceStatus.audioDetected ? 'Audio detected' : 'Waiting for audio'}</Text> : null}
          <Text style={{ color: recordingHintColor, textAlign: 'center' }}>{deviceStatus?.state === 'requesting-permission' ? 'Complete or cancel the Android recording prompts.' : deviceStatus?.state === 'recording' ? 'Play sound in another app that allows recording. Stimmyz cannot record itself.' : deviceStatus?.state === 'ready' ? 'Review and save this temporary recording within 24 hours of capture.' : deviceStatus?.state === 'preparing' ? 'Preparing to record…' : 'Finalizing your captured audio.'}</Text>
          {deviceStatus?.state === 'ready' ? <ActionButton label="Review captured audio" onPress={() => { const capture = deviceCaptureRef.current; if (capture) void finishDeviceCapture(capture, undefined, true); }} theme={theme} variant="primary" disabled={busy} /> : <ActionButton label={busy ? 'Finishing…' : 'Stop device audio'} icon="■" onPress={() => void stopDeviceCapture()} theme={theme} variant="recording" disabled={busy || deviceStatus?.state === 'requesting-permission'} />}
          <ActionButton label={deviceStatus?.state === 'ready' ? 'Discard captured audio' : 'Discard recording'} onPress={() => confirmDiscardDeviceCapture()} theme={theme} variant="quiet" disabled={busy} />
        </Panel> : null}
      </View> : null}

      {step === 'trim' && source ? <>
        <View style={[styles.compactSource, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: 14 }]}>
          <View style={[styles.compactSourceIcon, { backgroundColor: '#FFF873', experimental_backgroundImage: 'linear-gradient(135deg, #FFF873 0%, #E8AB19 100%)' }]}><Icon name={source.title === 'Microphone recording' ? 'mic' : 'music'} size={22} color="#241B35" /></View>
          <View style={styles.compactSourceText}><Text style={{ color: theme.text, fontWeight: '700', letterSpacing: 0.3, fontSize: 14, lineHeight: 19 }} numberOfLines={1}>{source.title}</Text><Text style={{ color: theme.muted, fontSize: 12 }}>{formatTime(source.durationMs)} total · Up to 60 seconds</Text></View>
        </View>
        <View style={[styles.waveCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Waveform peaks={source.peaks} durationMs={source.durationMs} startMs={startMs} endMs={endMs} onChange={setRange} theme={theme} previewPositionMs={startMs + trimPositionMs} previewActive={trimStatus.playing} />
          <View style={styles.previewTransport}>
            <Pressable onPress={() => void toggleTrimPreview()} disabled={busy} accessibilityRole="button" accessibilityLabel={trimStatus.playing ? 'Pause preview' : 'Play preview'} style={[styles.previewButton, { backgroundColor: mixHex(theme.accent, theme.surface, 0.18), borderColor: theme.border }]}>
              {trimStatus.playing ? <Icon name="pause" size={22} color={theme.accent} /> : <Icon name="play" size={22} color={theme.accent} />}
              <Text style={{ color: theme.text, fontSize: 13, fontFamily: 'sans-serif-black', letterSpacing: 0.3 }}>{trimStatus.playing ? 'Pause preview' : 'Play preview'}</Text>
            </Pressable>
            <Pressable onPress={() => setTrimLoop(!trimLoop)} accessibilityRole="button" accessibilityState={{ selected: trimLoop }} accessibilityLabel="Loop selected clip" style={[styles.previewLoop, { backgroundColor: theme.raised, borderColor: trimLoop ? theme.accentText : theme.border }]}><Icon name="repeat" size={17} color={trimLoop ? theme.accentText : theme.muted} /><Text style={{ color: trimLoop ? theme.accentText : theme.muted, fontSize: 12, fontWeight: '800' }}>Loop</Text></Pressable>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel="Selection playback progress" accessibilityValue={{ min: 0, max: endMs - startMs, now: trimPositionMs }} style={[styles.previewProgress, { backgroundColor: mixHex(theme.accent, theme.raised, 0.14) }]}><View style={{ height: '100%', width: `${Math.min(100, trimPositionMs / Math.max(1, endMs - startMs) * 100)}%`, backgroundColor: theme.accent }} /></View>
          <View style={styles.previewTimes}><Text style={{ color: theme.text, fontSize: 16 }}>{formatTime(trimPositionMs)}</Text><Text style={{ color: theme.text, fontSize: 16 }}>{formatTime(endMs - startMs)}</Text></View>
        </View>
        <Panel theme={theme} style={[styles.finePanel, { marginTop: 14 }]}>
          <Pressable onPress={() => setFineTune(!fineTune)} disabled={busy} accessibilityRole="button" accessibilityState={{ expanded: fineTune }} accessibilityLabel={fineTune ? 'Hide fine tune controls' : 'Show fine tune controls'} style={styles.fineDisclosure}>
            <Text style={{ color: theme.text, fontFamily: 'sans-serif-black', fontSize: 13, letterSpacing: 0.4 }}>Fine tune</Text>
            <View style={styles.fineRight}><Text style={{ color: theme.muted, fontWeight: '400', fontSize: 11 }}>(optional)</Text><Icon name="chevron" size={18} color={theme.muted} /></View>
          </Pressable>
          {fineTune ? <View style={styles.fineControls}>
            {(['start', 'end'] as const).map((which) => <View key={which} style={[styles.tuneSection, stackFineTuneControls && styles.tuneSectionStacked]}>
              <View style={[styles.tuneLabels, stackFineTuneControls && styles.tuneLabelsStacked]}><Text style={{ color: theme.text, fontWeight: '700', width: stackFineTuneControls ? undefined : 42 }}>{which === 'start' ? 'Start' : 'End'}</Text><Text style={{ color: theme.text, fontVariant: ['tabular-nums'], fontSize: 12 }}>{formatTime(which === 'start' ? startMs : endMs)}</Text></View>
              <View style={[styles.tuneButtons, stackFineTuneControls && styles.tuneButtonsGrid]}>
                {([[-1000, '−1s'], [-100, '−100ms'], [100, '+100ms'], [1000, '+1s']] as const).map(([amount, label]) => <Pressable key={label} onPress={() => nudge(which, amount)} disabled={busy} accessibilityRole="button" accessibilityLabel={`${label} ${which}`} style={({ pressed }) => [styles.tuneButton, stackFineTuneControls && styles.tuneButtonGrid, { backgroundColor: theme.raised, borderColor: theme.border, opacity: busy ? 0.45 : pressed ? 0.72 : 1 }]}><Text numberOfLines={1} adjustsFontSizeToFit style={{ color: theme.text, fontWeight: '700', textAlign: 'center' }}>{label}</Text></Pressable>)}
              </View>
            </View>)}
          </View> : null}
        </Panel>
        <Text style={[styles.selectionInfo, { color: theme.muted }]}>Drag both waveform handles to select the moment. Fine tune is optional.</Text>
        <View style={styles.flowSpacer} />
        <ActionButton label={busy ? 'Preparing…' : 'Next'} onPress={() => void renderRange()} theme={theme} variant="primary" disabled={busy} buttonStyle={styles.detailsSave} textStyle={{ fontSize: 16 }} />
      </> : null}

      {step === 'test' && source && render && previewClip ? <View style={styles.testScreen}>
        <Animated.View style={[styles.testPad, { width: testPadWidth, borderColor: theme.border, transform: [{ scale: previewAnimation.current.scale }], opacity: previewAnimation.current.opacity }]}>
          <Pressable onPress={() => void playDraftPreview()} onPressIn={() => pressSoundPadAnimation(previewAnimation.current, reduceMotion)} onPressOut={() => releaseSoundPadAnimation(previewAnimation.current, reduceMotion)} accessibilityRole="button" accessibilityLabel={`Play ${previewClip.title}`} accessibilityState={{ selected: previewPlaying }} style={StyleSheet.absoluteFill}>
            <SoundPad clip={previewClip} label={previewClip.title} theme={theme} color={previewColors[0]} foreground={contrastForeground(previewColors[0])} gradientStops={previewColors} progress={previewPlaying ? Math.min(1, previewPositionMs / Math.max(1, render.durationMs)) : previewComplete ? 1 : 0} artworkUri={artwork && !artworkImageFailed ? artwork.uri : null} onArtworkError={() => setArtworkImageFailed(true)} highlight={previewAnimation.current.highlight} />
          </Pressable>
        </Animated.View>
        <Text accessibilityLiveRegion="polite" accessibilityLabel={`Elapsed ${formatTime(previewPositionMs)}, total ${formatTime(render.durationMs)}`} style={[styles.testTimes, { color: theme.text }]}>{formatTime(previewPositionMs)} / {formatTime(render.durationMs)}</Text>
      </View> : null}

      {step === 'details' && source && render ? <>
         <Text style={[styles.detailsTitle, { color: theme.text }]}>Make it yours</Text>
        <Panel theme={theme} style={[styles.artworkPreviewCard, styles.artworkPreviewCardDetails]}>
          <View style={[styles.artworkPreview, { backgroundColor: theme.raised }]}>
            {artwork && !artworkImageFailed ? <Image source={{ uri: artwork.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setArtworkImageFailed(true)} /> : <><View style={[StyleSheet.absoluteFill, { backgroundColor: '#B179FF', experimental_backgroundImage: 'linear-gradient(135deg, #B179FF 0%, #7640EA 100%)' }]} /><Icon name="music" size={37} color="#fff" /></>}
          </View>
          <View style={styles.artworkSummary}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, letterSpacing: 0.3 }}>{artwork ? 'Gallery picture selected' : 'Optional artwork'}</Text>
            <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 18, letterSpacing: 0.12, top: 1 }}>{artwork ? 'This Gallery picture will be saved on this device with your sound.' : 'Choose a picture from your phone or keep the default icon.'}</Text>
          </View>
        </Panel>
        <Text style={[styles.fieldLabel, { color: theme.muted }]}>Soundbite name</Text>
        <TextInput ref={nameInputRef} onFocus={() => { if (nameInputRef.current) keyboardReveal.onFocus(nameInputRef.current); }} onBlur={() => { if (nameInputRef.current) keyboardReveal.onBlur(nameInputRef.current); }} value={name} onChangeText={(value) => setName(value.slice(0, 100))} placeholder="Name this sound" placeholderTextColor={theme.muted} maxLength={100} selectionColor={theme.focus} accessibilityLabel="Soundbite name" style={[styles.soundNameInput, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]} />
        <View style={styles.artOptions}>
          <Pressable onPress={() => { if (busy || imagePreparing) return; setArtMode('default'); clearArtwork(); }} disabled={busy || imagePreparing} accessibilityRole="button" accessibilityState={{ selected: artMode === 'default', disabled: busy || imagePreparing }} style={[styles.artOption, { backgroundColor: artMode === 'default' ? theme.raised : theme.surface, borderColor: artMode === 'default' ? theme.focus : theme.border, borderWidth: artMode === 'default' ? 2 : 1, opacity: busy || imagePreparing ? 0.6 : 1 }]}><Icon name="music" size={26} color={theme.accent} /><Text style={{ color: theme.text, fontSize: 12, fontWeight: '700', letterSpacing: 0.35 }}>Default</Text></Pressable>
          <Pressable onPress={() => void chooseGalleryArtwork()} disabled={busy || imagePreparing} accessibilityRole="button" accessibilityLabel="Open gallery" accessibilityState={{ selected: artMode === 'gallery', disabled: busy || imagePreparing }} style={[styles.artOption, { backgroundColor: artMode === 'gallery' ? theme.raised : theme.surface, borderColor: artMode === 'gallery' ? theme.focus : theme.border, borderWidth: artMode === 'gallery' ? 2 : 1, opacity: busy || imagePreparing ? 0.6 : 1 }]}><Icon name="image" size={26} color={theme.accent} /><Text style={{ color: theme.text, fontSize: 12, fontWeight: '700', letterSpacing: 0.35 }}>Open gallery</Text></Pressable>
        </View>
        <Text style={[styles.detailHint, { color: theme.muted }]}>{artwork ? 'Your sound and Gallery picture will be stored on this device for offline use.' : 'Artwork is optional. Images you choose are kept on your device for offline use. You can save a picture from your browser to your gallery first.'}</Text>
        <View style={styles.flowSpacer} />
        <ActionButton label={busy ? 'Saving…' : imagePreparing ? 'Preparing image…' : 'Save soundbite'} onPress={() => void save()} theme={theme} variant="primary" disabled={busy || imagePreparing || !name.trim()} buttonStyle={styles.detailsSave} textStyle={{ fontSize: 16 }} />
      </> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={{ color: libraryQuotaError || /could not|failed|microphone access is off|denied|recording is empty|too short|stopped when the app/i.test(message.toLowerCase()) ? theme.danger : theme.muted }}>{message}</Text> : null}
      {libraryQuotaError ? <View style={styles.quotaActions}>
        <ActionButton label="Manage my library" onPress={() => onManageLibrary?.()} theme={theme} variant="secondary" buttonStyle={{ flex: 1 }} />
        <ActionButton label="Explore Stimmyz Pro" onPress={() => onExplorePro?.()} theme={theme} variant="primary" buttonStyle={{ flex: 1 }} />
      </View> : null}
    </ScrollView>
    {step === 'source' && !recording && !recordingStopped ? <View style={[styles.footer, { borderTopColor: theme.border, backgroundColor: theme.background }]}><ActionButton label="Cancel" onPress={requestCancel} theme={theme} variant="secondary" disabled={busy && Boolean(source)} /></View> : null}
    {step === 'test' ? <View style={[styles.footer, styles.testFooter, { borderTopColor: theme.border, backgroundColor: theme.background, paddingBottom: Math.max(10, insets.bottom) }]}><ActionButton label="Adjust trim" onPress={adjustTrim} theme={theme} variant="secondary" buttonStyle={{ flex: 1 }} /><ActionButton label="Continue" onPress={() => setStep('details')} theme={theme} variant="primary" buttonStyle={{ flex: 1 }} /></View> : null}
    <RecordingRightsModal visible={rightsModalVisible} theme={theme} error={rightsError} onDismiss={dismissRecordingRights} onAccept={() => void acceptRecordingRights()} />
  </View>;
}

const styles = StyleSheet.create({
  previewTransport: { flexDirection: 'row', gap: 8, marginBottom: 13 }, previewButton: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, previewLoop: { width: 86, minHeight: 46, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }, previewProgress: { height: 7, borderRadius: 99, overflow: 'hidden' }, previewTimes: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 21 }, selectionInfo: { fontSize: 12, lineHeight: 16, marginTop: 8 },
  root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 56, marginBottom: 7 }, back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', position: 'relative', paddingBottom: 20 }, progressItem: { flex: 1, alignItems: 'center', gap: 5 }, progressDot: { width: 27, height: 27, borderRadius: 14, borderWidth: 0, alignItems: 'center', justifyContent: 'center', zIndex: 1 }, connectorLayer: { position: 'absolute', top: 13, left: '16.666%', right: '16.666%', height: 2, flexDirection: 'row' }, connector: { height: 2, flex: 1 },
  scroll: { flex: 1 }, content: { gap: 12, paddingBottom: 20 }, testContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 54, paddingBottom: 12 }, testScreen: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: 16 }, testPad: { width: 210, aspectRatio: 0.88, maxWidth: '100%', borderWidth: 1, borderRadius: 20, overflow: 'hidden' }, testTimes: { fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '700', textAlign: 'center' }, testFooter: { flexDirection: 'row', gap: 10 }, card: { gap: 14 }, sourceScreen: { gap: 10, paddingTop: 4 }, sourceCard: { minHeight: 82, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }, sourceIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, sourceCardCopy: { flex: 1, gap: 4 }, currentDraft: { gap: 10 }, recordingPanel: { minHeight: 230, justifyContent: 'center', alignItems: 'center', gap: 16, borderColor: '#ff526b' }, recordingHeadline: { flexDirection: 'row', alignItems: 'center', gap: 10 }, recordingDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ff304f' }, compactSource: { minHeight: 81, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1 }, compactSourceIcon: { width: 55, height: 55, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, compactSourceText: { flex: 1, gap: 6, minWidth: 0 }, waveCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 14, gap: 0 }, finePanel: { boxShadow: 'none', paddingHorizontal: 18, paddingVertical: 10, gap: 0, borderRadius: 17 }, fineDisclosure: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, fineRight: { flexDirection: 'row', alignItems: 'center', gap: 2, top: -1 }, fineControls: { gap: 10, paddingBottom: 12 }, tuneSection: { flexDirection: 'row', alignItems: 'center', gap: 8 }, tuneSectionStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6 }, tuneLabels: { flexDirection: 'row', alignItems: 'center', gap: 2 }, tuneLabelsStacked: { justifyContent: 'space-between' }, tuneButtons: { flex: 1, flexDirection: 'row', flexWrap: 'nowrap', gap: 4 }, tuneButtonsGrid: { flex: 0, width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, tuneButton: { minHeight: 44, minWidth: 0, flex: 1, borderRadius: 12, borderWidth: 1, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }, tuneButtonGrid: { minHeight: 48, flex: 0, width: '47%' },
  artworkPreviewCard: { minHeight: 112, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 }, artworkPreviewCardDetails: { boxShadow: 'none', marginBottom: 18, borderRadius: 17 }, artworkPreview: { width: 86, height: 86, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, artworkSummary: { flex: 1, gap: 12, paddingBottom: 12 }, detailsTitle: { fontSize: 20, top: 1.5, lineHeight: 27, letterSpacing: 0.4, fontFamily: 'sans-serif-black', marginBottom: 11 }, fieldLabel: { fontSize: 11, lineHeight: 15, letterSpacing: 0.2, fontFamily: 'sans-serif-black', marginTop: 19, marginBottom: 7 }, soundNameInput: { minHeight: 47, borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 13, fontSize: 16 }, artOptions: { flexDirection: 'row', gap: 8, marginVertical: 16 }, artOption: { flex: 1, minHeight: 88, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }, detailHint: { fontSize: 12, lineHeight: 18, letterSpacing: 0.12, marginTop: 12, marginBottom: 12 }, detailsSave: { minHeight: 44, marginTop: 14, borderRadius: 22 }, trimContent: { gap: 0, flexGrow: 1, paddingBottom: 22 }, detailsContent: { gap: 0, flexGrow: 1, paddingBottom: 22 }, flowSpacer: { flexGrow: 1, minHeight: 12 }, trimGuard: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 11 }, trimGuardCopy: { flex: 1, fontSize: 11, lineHeight: 15, fontWeight: '700' }, trimGuardRight: { textAlign: 'right' }, trimPrimary: { minHeight: 54, borderRadius: 14, marginTop: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, trimPrimaryLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' }, quotaActions: { flexDirection: 'row', gap: 8 }, footer: { paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
