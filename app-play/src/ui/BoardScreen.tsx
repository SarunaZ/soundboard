import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, AppState, FlatList, Keyboard, KeyboardAvoidingView, Modal, PanResponder, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stop, stopPad, protectPad, getPlaybackSnapshot, subscribePlayback, type PlaybackSnapshot } from '../media/playbackEngine';
import { clearPad, createBoard as persistBoard, deleteBoard as persistBoardDelete, loadBoards, movePad, renameBoard as persistBoardRename, renamePad, reorderBoard as persistBoardReorder, reorderPad, selectBoard, setBoardPreferences, type Board, type BoardCollection, type BoardPad } from '../data/boards';
import { boardDeletionErrorMessage } from '../data/boardModel';
import type { LocalClip } from '../data/library';
import { loadPlayPreferences, savePlayPreferences, type QuickAction } from '../data/preferences';
import { isDeviceAudioCaptureSupported } from '../media/deviceAudioCapture';
import { ActionButton, Heading, Panel } from './controls';
import { Icon } from './Icons';
import { calculateBoardGrid, calculateBoardTileHeight } from './boardLayout';
import { clampScrollOffset, edgeScrollStep, gridIndexAtPoint } from '../../../app-client/src/board/reorderGeometry';
import { gridIndexToPadIndex, gridItemCountWithQuickAdd } from './quickAddGrid';
import { appendTrailingFreePad, boardDistanceFromEnd, boardPageCount, boardPageCountWithTrailingPad, boardPageSlice, boardSoundsPerPage, nextBoardBatchCount, shouldAutoLoadBoardSounds, trailingPadVisible } from './boardNavigation';
import { boardNeedsScrollRail, boardScrollRailGeometry, boardScrollRailOffset, boardScrollRailShouldLoadMore } from './boardScrollRail';
import { boardRevealPlan } from './boardReveal';
import type { Theme } from './theme';
import { QuotaExceededError } from '../monetization/limits';
import { FREE_LIMITS } from '../monetization/limits';
import { isPro } from '../monetization/entitlements';
import { candyShadows, contrastForeground } from './theme';
import { textColorForBackground } from './contrast';
import { PROTECTED_HOLD_MS, holdProgress, movedBeyondHoldThreshold, runBoardHold } from './boardHold';
import { pressSoundPadAnimation, releaseSoundPadAnimation, SoundPad } from './SoundPad';
import { LibraryScreen } from './LibraryScreen';

const TRAILING_PAD_ID = '__virtual_trailing_empty__';

type Props = {
  theme: Theme;
  collection: BoardCollection;
  clips: LocalClip[];
  onChange: (collection: BoardCollection) => void;
  onPlay: (clip: LocalClip, padId: string, boardId: string, protectedPlayback?: boolean) => Promise<void> | void;
  onCreate: (boardId: string, padId?: string, initialAction?: 'file' | 'record' | 'device-audio') => void;
  onAddClip: () => void;
  onOpenLibrary: (target?: { boardId: string; padId?: string }) => void;
  onAssignClip: (clip: LocalClip, target: { boardId: string; padId?: string }) => void;
  onAppearance?: () => void;
  onPlaybackOptions?: (soundId: string) => void;
  onQuotaExceeded?: (error: QuotaExceededError) => void;
  newBoardRequest?: number;
  manageBoardRequest?: { id: number; boardId: string } | null;
  revealRequest?: { id: number; boardId: string; padId: string } | null;
  onRevealHandled?: (id: number) => void;
};

type PopupKind = 'quick' | 'pad' | 'replace' | 'move';
type BoardGridItem = { kind: 'quick'; key: 'quick-add' } | { kind: 'pad'; key: string; pad: BoardPad };
type PopupRect = { x: number; y: number; width: number; height: number };
type PopupState = { kind: PopupKind; rect: PopupRect; pad?: { boardId: string; pad: BoardPad } };

function blendTowardWhite(hex: string, amount: number): string {
  const normalized = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '8B5CF6';
  const channels = [0, 2, 4].map((offset) => parseInt(normalized.slice(offset, offset + 2), 16));
  return `#${channels.map((channel) => Math.round(channel + (255 - channel) * amount).toString(16).padStart(2, '0')).join('')}`;
}

export function BoardScreen({ theme, collection, clips, onChange, onPlay, onCreate, onAddClip, onOpenLibrary, onAssignClip, onPlaybackOptions, onQuotaExceeded, newBoardRequest, manageBoardRequest, revealRequest, onRevealHandled }: Props) {
  const [editing, setEditing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [charge, setCharge] = useState<{ padId: string; progress: number } | null>(null);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [reduceMotionKnown, setReduceMotionKnown] = useState(false);
  const reduceMotionRef = useRef(true);
  const [scrollMetrics, setScrollMetrics] = useState({ offset: 0, contentHeight: 0, viewportHeight: 0 });
  const [scrollRailTrackHeight, setScrollRailTrackHeight] = useState(0);
  const [railVisibleScope, setRailVisibleScope] = useState<string | null>(null);
  const scrollRailCue = useRef(new Animated.Value(0)).current;
  const [newBoard, setNewBoard] = useState(false);
  const [boardNameEditing, setBoardNameEditing] = useState(false);
  const [boardNameDraft, setBoardNameDraft] = useState('');
  const [boardName, setBoardName] = useState('');
  const [selectedPad, setSelectedPad] = useState<{ boardId: string; pad: BoardPad } | null>(null);
  const [rename, setRename] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [popup, setPopup] = useState<PopupState | null>(null);
  const [boardSelectorOpen, setBoardSelectorOpen] = useState(false);
  const [boardSelectorSearch, setBoardSelectorSearch] = useState('');
  const [boardSelectorRect, setBoardSelectorRect] = useState<PopupRect | null>(null);
  const [search, setSearch] = useState('');
  const [pickerTarget, setPickerTarget] = useState<{ boardId: string; padId?: string } | null>(null);
  const [pickerError, setPickerError] = useState('');
  const [availableWidth, setAvailableWidth] = useState(0);
  const [drag, setDrag] = useState<{ sourcePadId: string; targetPadId: string } | null>(null);
  const [selectedMovePadId, setSelectedMovePadId] = useState<string | null>(null);
  const [failedArtworkUris, setFailedArtworkUris] = useState<Set<string>>(() => new Set());
  const scrollRef = useRef<FlatList<BoardGridItem>>(null);
  const viewportRef = useRef<View>(null);
  const boardButtonAnchor = useRef<View>(null);
  const quickAnchor = useRef<View>(null);
  const padAnchors = useRef(new Map<string, View>());
  const viewport = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const scroll = useRef({ offset: 0, contentHeight: 0, viewportHeight: 0 });
  const scrollRailStart = useRef<{ y: number; offset: number } | null>(null);
  const scrollRailSeen = useRef(new Set<string>());
  const activeDrag = useRef<{ sourcePadId: string; targetPadId: string } | null>(null);
  const armedPadId = useRef<string | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const lastNewBoardRequest = useRef(newBoardRequest ?? 0);
  const lastManageBoardRequest = useRef(manageBoardRequest?.id ?? 0);
  const lastRevealRequest = useRef(0);
  const pendingReveal = useRef<{ id: number; boardId: string; padId: string; index: number; attempts: number; requested: boolean } | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRevealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScrolled = useRef(false);
  const lastAutoLoadedCount = useRef(-1);
  const touchStartY = useRef<number | null>(null);
  const hold = useRef<{ padId: string; runtimePadId: string; soundId: string; startedAt: number; x: number; y: number; timer: ReturnType<typeof setTimeout> | null; progressTimer: ReturnType<typeof setInterval> | null; cancelled: boolean; fired: boolean; playPromise?: Promise<void> } | null>(null);
  const touchPressLatch = useRef(new Map<string, ReturnType<typeof setTimeout> | null>());
  const padAnimations = useRef(new Map<string, { scale: Animated.Value; opacity: Animated.Value; highlight: Animated.Value }>());
  const [quickAction, setQuickAction] = useState<QuickAction>(() => {
    try {
      const saved = loadPlayPreferences(isDeviceAudioCaptureSupported()).quickAction;
      return saved === 'device-audio' && !isDeviceAudioCaptureSupported() ? 'file' : saved;
    } catch { return 'file'; }
  });
  const [playback, setPlayback] = useState<PlaybackSnapshot>(() => getPlaybackSnapshot());
  const [page, setPage] = useState(0);
  const [loadedCount, setLoadedCount] = useState(15);
  const [revealedPadId, setRevealedPadId] = useState<string | null>(null);
  const [revealMessage, setRevealMessage] = useState('');
  const { fontScale, width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const padAnimation = (padId: string) => {
    let animation = padAnimations.current.get(padId);
    if (!animation) {
      animation = { scale: new Animated.Value(1), opacity: new Animated.Value(1), highlight: new Animated.Value(0) };
      padAnimations.current.set(padId, animation);
    }
    return animation;
  };
  const compact = windowWidth <= 365;
  const boardGap = compact ? 6 : 8;
  const shadows = candyShadows(theme);
  const layout = calculateBoardGrid(availableWidth, fontScale, boardGap, PixelRatio.get(), collection.boards.find((board) => board.id === collection.activeBoardId)?.grid === '3x4' ? 3 : 4);
  const tileHeight = calculateBoardTileHeight(layout.tileWidth, fontScale);
  const narrowTile = layout.tileWidth < 74;
  const basePopupWidth = popup?.kind === 'quick' ? 204 : 176;
  const popupScale = fontScale > 1.2 && (popup?.kind === 'quick' || popup?.kind === 'pad') ? Math.min(fontScale, 1.5) : 1;
  const popupWidth = Math.min(basePopupWidth * popupScale, Math.max(0, windowWidth - insets.left - insets.right - 20));
  const popupMaxHeight = Math.max(180, Math.min(420, windowHeight - insets.top - insets.bottom - 24));
  const popupEstimatedHeight = popup?.kind === 'pad' ? 48 * 5 : popup?.kind === 'move' ? Math.min(48 * Math.max(1, collection.boards.length - 1), popupMaxHeight)
      : popup?.kind === 'replace' ? 48 * 2 : popup?.kind === 'quick' ? 48 * 4 : 48 * 3;
  const popupLeft = popup ? Math.min(Math.max(insets.left + 10, popup.rect.x), windowWidth - insets.right - popupWidth - 10) : 0;
  const popupBelow = popup ? popup.rect.y + popup.rect.height + 6 : 0;
  const popupTop = popup ? (popupBelow + popupEstimatedHeight <= windowHeight - insets.bottom - 10 ? popupBelow : Math.max(insets.top + 10, popup.rect.y - popupEstimatedHeight - 6)) : 0;
  const active = collection.boards.find((board) => board.id === collection.activeBoardId) ?? collection.boards[0] ?? { id: '', name: '', pads: [], pageIndex: 0 };
  const boardDeleteReason = boardDeletionErrorMessage(collection, active.id);
  useEffect(() => {
    if (!manageBoardRequest || manageBoardRequest.id === lastManageBoardRequest.current) return;
    lastManageBoardRequest.current = manageBoardRequest.id;
    if (manageBoardRequest.boardId !== active.id) return;
    Keyboard.dismiss(); setSearch(''); setPopup(null); setEditing(true); setSettingsOpen(true);
  }, [manageBoardRequest, active.id]);
  const matchingBoards = useMemo(() => {
    const query = boardSelectorSearch.trim().toLocaleLowerCase();
    return collection.boards.filter((board) => board.name.trim().toLocaleLowerCase().includes(query));
  }, [collection.boards, boardSelectorSearch]);
  const compactBoardSelector = collection.boards.length <= 4 && windowWidth >= 360 && windowHeight >= 600 && fontScale <= 1.2;
  const compactBoardMenuWidth = Math.min(238, Math.max(0, windowWidth - insets.left - insets.right - 24));
  const compactBoardMenuMaxHeight = Math.max(180, Math.min(420, windowHeight - insets.top - insets.bottom - 24));
  const compactBoardRowsHeight = collection.boards.length ? collection.boards.length * 44 : 84;
  const compactBoardMenuHeight = Math.min(compactBoardRowsHeight + 1 + 44 + (playback.active ? 44 : 0) + 14, compactBoardMenuMaxHeight);
  const compactBoardMenuLeft = boardSelectorRect ? Math.min(Math.max(insets.left + 12, boardSelectorRect.x), windowWidth - insets.right - compactBoardMenuWidth - 12) : insets.left + 12;
  const compactBoardMenuBelow = boardSelectorRect ? boardSelectorRect.y + boardSelectorRect.height + 6 : 0;
  const compactBoardMenuTop = boardSelectorRect
    ? compactBoardMenuBelow + compactBoardMenuHeight <= windowHeight - insets.bottom - 10
      ? compactBoardMenuBelow
      : Math.max(insets.top + 10, boardSelectorRect.y - compactBoardMenuHeight - 6)
    : insets.top + 10;
  const compactBoardListMaxHeight = Math.max(collection.boards.length ? 44 : 84, compactBoardMenuHeight - 1 - 44 - (playback.active ? 44 : 0) - 14);
  const viewScope = `${active.id}:${active.grid}:${active.navigation}:${search}`;
  const viewScopeRef = useRef(viewScope);
  viewScopeRef.current = viewScope;
  const clipById = useMemo(() => new Map(clips.map((clip) => [clip.id, clip])), [clips]);
  const matchingPads = useMemo(() => active?.pads.filter((pad, index) => {
    const clip = pad.clipId ? clipById.get(pad.clipId) : undefined;
    const label = pad.label || clip?.title || `Pad ${index + 1}`;
    const query = search.trim().toLocaleLowerCase();
    return label.toLocaleLowerCase().includes(query);
  }) ?? [], [active?.pads, clipById, search]);
  const filteredPads = useMemo(() => matchingPads.filter((pad) => pad.clipId !== null), [matchingPads]);
  const emptyPads = useMemo(() => search.trim() ? [] : matchingPads.filter((pad) => pad.clipId === null), [matchingPads, search]);
  const columns = active.grid === '3x4' ? 3 : 4;
  const pageCapacity = columns * 4;
  const ordinaryPerPage = boardSoundsPerPage(columns);
  const hasSearch = Boolean(search.trim());
  // Only editing needs a separate page for an empty slot. Quick add is always available.
  const pageCount = editing && !hasSearch
    ? boardPageCountWithTrailingPad(filteredPads.length, columns)
    : boardPageCount(filteredPads.length, columns);
  const displayPage = Math.min(Math.max(0, page), Math.max(0, pageCount - 1));
  const pageSounds = useMemo(() => active.navigation === 'pages'
    ? boardPageSlice(filteredPads, columns, displayPage)
    : filteredPads.slice(0, Math.min(filteredPads.length, Math.max(ordinaryPerPage, loadedCount))),
  [active.navigation, filteredPads, columns, displayPage, ordinaryPerPage, loadedCount]);
  const visiblePads = useMemo(() => {
    if (hasSearch) return pageSounds;
    const lastPage = active.navigation === 'pages' ? displayPage + 1 >= pageCount : trailingPadVisible('scroll', filteredPads.length, pageSounds.length, false);
    if (!lastPage) return pageSounds;
    const capacity = active.navigation === 'pages' ? Math.max(0, ordinaryPerPage - pageSounds.length) : Math.max(1, ordinaryPerPage - pageSounds.length);
    return appendTrailingFreePad(pageSounds, emptyPads, capacity, { id: TRAILING_PAD_ID, clipId: null });
  }, [pageSounds, ordinaryPerPage, active.navigation, displayPage, pageCount, filteredPads.length, emptyPads, hasSearch]);
  const gridItems = useMemo<BoardGridItem[]>(() => [{ kind: 'quick', key: 'quick-add' }, ...visiblePads.map((pad) => ({ kind: 'pad' as const, key: pad.id, pad }))], [visiblePads]);
  useEffect(() => () => { if (revealTimer.current) clearTimeout(revealTimer.current); if (pendingRevealTimer.current) clearTimeout(pendingRevealTimer.current); }, []);
  useEffect(() => {
    if (!revealRequest || revealRequest.id === lastRevealRequest.current || active.id !== revealRequest.boardId) return;
    const padIndex = filteredPads.findIndex((pad) => pad.id === revealRequest.padId);
    if (padIndex < 0) return;
    lastRevealRequest.current = revealRequest.id;
    const plan = boardRevealPlan({ padIndex, navigation: active.navigation, columns, loadedCount });
    pendingReveal.current = { ...revealRequest, index: plan.rowIndex, attempts: 0, requested: false };
    onRevealHandled?.(revealRequest.id);
    setRevealedPadId(revealRequest.padId);
    setRevealMessage(`Added to ${active.name}, Pad ${active.pads.findIndex((pad) => pad.id === revealRequest.padId) + 1}.`);
    if (revealTimer.current) clearTimeout(revealTimer.current);
    revealTimer.current = setTimeout(() => { setRevealedPadId(null); setRevealMessage(''); }, 4_000);
    if (pendingRevealTimer.current) clearTimeout(pendingRevealTimer.current);
    pendingRevealTimer.current = setTimeout(() => { if (pendingReveal.current?.id === revealRequest.id) pendingReveal.current = null; }, 10_000);
    if (active.navigation === 'pages' && plan.page !== displayPage) selectPage(plan.page, true);
    if (active.navigation === 'scroll' && plan.loadedCount > loadedCount) setLoadedCount(plan.loadedCount);
  }, [revealRequest, onRevealHandled, active.id, active.name, active.navigation, active.pads, filteredPads, columns, loadedCount, displayPage]);
  useEffect(() => {
    const pending = pendingReveal.current;
    if (!pending || pending.requested || pending.boardId !== active.id || availableWidth <= 0 || scrollMetrics.viewportHeight <= 0 ||
      scrollMetrics.contentHeight + 1 < (pending.index + 1) * (tileHeight + layout.gap) || !pageSounds.some((pad) => pad.id === pending.padId)) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled || pendingReveal.current?.id !== pending.id) return;
      pending.requested = true;
      scrollRef.current?.scrollToIndex({ index: pending.index, viewPosition: 0.28, animated: false });
    }, 80);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active.id, pageSounds, displayPage, loadedCount, availableWidth, scrollMetrics.viewportHeight, scrollMetrics.contentHeight, tileHeight, layout.gap]);
  const cancelDrag = useCallback(() => {
    pointer.current = null;
    activeDrag.current = null;
    armedPadId.current = null;
    setDrag(null);
  }, []);

  const cancelDragAndSelection = useCallback(() => {
    cancelDrag();
    setSelectedMovePadId(null);
  }, [cancelDrag]);

  const cancelPadHold = useCallback(() => {
    const activeHold = hold.current;
    if (activeHold?.timer) clearTimeout(activeHold.timer);
    if (activeHold?.progressTimer) clearInterval(activeHold.progressTimer);
    if (activeHold) activeHold.cancelled = true;
    if (activeHold) animatePadRelease(activeHold.padId);
    hold.current = null;
    setCharge(null);
  }, []);

  const railScope = `${viewScope}:${Math.round(scrollMetrics.viewportHeight)}:${active.navigation === 'pages' ? displayPage : 'scroll'}`;
  const hasScrollRail = boardNeedsScrollRail({
    navigation: active.navigation,
    filteredSoundCount: filteredPads.length,
    loadedSoundCount: pageSounds.length,
    contentHeight: scrollMetrics.contentHeight,
    viewportHeight: scrollMetrics.viewportHeight,
    latchedVisible: railVisibleScope === railScope,
  });
  const scrollRailGeometry = boardScrollRailGeometry(scrollMetrics.contentHeight, scrollMetrics.viewportHeight, scrollRailTrackHeight, 42, scrollMetrics.offset);
  const scrollRailThumbHeight = scrollRailGeometry.thumbHeight;
  const scrollRailMaxOffset = scrollRailGeometry.maxScrollOffset;
  const scrollRailTravel = scrollRailGeometry.thumbTravel;
  const scrollRailThumbTop = scrollRailGeometry.thumbTop;
  const scrollRailPan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (_event, gesture) => { cancelPadHold(); pendingReveal.current = null; userScrolled.current = true; scrollRailStart.current = { y: gesture.y0, offset: scroll.current.offset }; },
    onPanResponderMove: (_event, gesture) => {
      const start = scrollRailStart.current;
      if (!start) return;
      const geometry = boardScrollRailGeometry(scroll.current.contentHeight, scroll.current.viewportHeight, scrollRailTrackHeight, 42, start.offset);
      const next = boardScrollRailOffset(start.offset, gesture.moveY - start.y, scroll.current.contentHeight, scroll.current.viewportHeight, geometry.thumbTravel);
      scroll.current.offset = next;
      setScrollMetrics({ ...scroll.current, offset: next });
      scrollRef.current?.scrollToOffset({ offset: next, animated: false });
      if (boardScrollRailShouldLoadMore(next, scroll.current.contentHeight, scroll.current.viewportHeight, Math.max(120, scroll.current.viewportHeight * 0.6), pageSounds.length, filteredPads.length)) requestNextSoundBatch();
    },
    onPanResponderRelease: () => { scrollRailStart.current = null; },
    onPanResponderTerminate: () => { scrollRailStart.current = null; },
    onPanResponderTerminationRequest: () => false,
  }), [cancelPadHold, scrollRailTrackHeight, pageSounds.length, filteredPads.length, viewScope, active.navigation]);

  const animatePadRelease = (padId: string) => {
    releaseSoundPadAnimation(padAnimation(padId), reduceMotionRef.current);
  };

  const beginPadHold = (pad: BoardPad, clip: LocalClip) => (event: { nativeEvent: { pageX: number; pageY: number } }) => {
    if (editing || playback.voices.some((voice) => voice.protected && voice.soundId === clip.id)
      || playback.pendingProtected.some((voice) => voice.soundId === clip.id)) return;
    cancelPadHold();
    const activeHold: NonNullable<typeof hold.current> = { padId: pad.id, runtimePadId: `${active.id}:${pad.id}`, soundId: clip.id, startedAt: Date.now(), x: event.nativeEvent.pageX, y: event.nativeEvent.pageY,
      timer: null as ReturnType<typeof setTimeout> | null, progressTimer: null as ReturnType<typeof setInterval> | null, cancelled: false, fired: false };
    hold.current = activeHold;
    setCharge({ padId: pad.id, progress: 0 });
    const oldLatchTimer = touchPressLatch.current.get(activeHold.runtimePadId);
    if (oldLatchTimer) clearTimeout(oldLatchTimer);
    touchPressLatch.current.set(activeHold.runtimePadId, null);
    activeHold.playPromise = Promise.resolve(onPlay(clip, activeHold.runtimePadId, active.id));
    void activeHold.playPromise.catch((error) => Alert.alert('Could not play sound', error instanceof Error ? error.message : 'Playback could not start.'));
    pressSoundPadAnimation(padAnimation(pad.id), reduceMotion);
    activeHold.progressTimer = setInterval(() => {
      if (hold.current !== activeHold) return;
      setCharge({ padId: pad.id, progress: holdProgress(Date.now() - activeHold.startedAt) });
    }, 40);
    activeHold.timer = setTimeout(() => finishPadHold(false), PROTECTED_HOLD_MS);
  };

  const finishPadHold = (cancelled: boolean) => {
    const activeHold = hold.current;
    if (!activeHold || activeHold.fired) return;
    activeHold.fired = true;
    if (activeHold.timer) clearTimeout(activeHold.timer);
    if (activeHold.progressTimer) clearInterval(activeHold.progressTimer);
    hold.current = null;
    animatePadRelease(activeHold.padId);
    const pad = active?.pads.find((item) => item.id === activeHold.padId);
    const clip = pad?.clipId ? clipById.get(pad.clipId) : undefined;
    if (!clip || clip.missing) { setCharge(null); return; }
    const resolution = runBoardHold(Date.now() - activeHold.startedAt, cancelled || activeHold.cancelled, {
      tap: () => {},
      protect: () => {
        if (!protectPad(activeHold.runtimePadId)) {
          const snapshot = getPlaybackSnapshot();
          const alreadyProtected = snapshot.voices.some((voice) => voice.protected && voice.soundId === clip.id)
            || snapshot.pendingProtected.some((voice) => voice.soundId === clip.id);
          if (!alreadyProtected) launchProtectedPad(clip, activeHold.runtimePadId);
        }
      },
    });
    if (resolution === 'protect') {
      setCharge({ padId: activeHold.padId, progress: 1 });
      setTimeout(() => setCharge((current) => current?.padId === activeHold.padId && current.progress === 1 ? null : current), 110);
    } else setCharge(null);
  };

  const movePadHold = (padId: string) => (event: { nativeEvent: { pageX: number; pageY: number } }) => {
    const activeHold = hold.current;
    if (!activeHold || activeHold.padId !== padId) return;
    if (movedBeyondHoldThreshold(event.nativeEvent.pageX - activeHold.x, event.nativeEvent.pageY - activeHold.y)) finishPadHold(true);
  };

  const accessibilityProtect = (pad: BoardPad, clip: LocalClip) => {
    if (playback.voices.some((voice) => voice.protected && voice.soundId === clip.id) || playback.pendingProtected.some((voice) => voice.soundId === clip.id)) return;
    launchProtectedPad(clip, `${active.id}:${pad.id}`);
  };

  const launchProtectedPad = (clip: LocalClip, runtimePadId: string) => {
    Promise.resolve(onPlay(clip, runtimePadId, active.id, true)).catch((error) => {
      Alert.alert('Could not protect playback', error instanceof Error ? error.message : 'Playback could not start.');
    });
  };

  const playPadNow = (pad: BoardPad) => {
    const clip = pad.clipId ? clipById.get(pad.clipId) : undefined;
    if (pad.clipId === null) { onCreate(active.id, pad.id); return; }
    if (!clip || clip.missing) { alertUnavailableSavedPad(); return; }
    const runtimePadId = `${active.id}:${pad.id}`;
    if (touchPressLatch.current.has(runtimePadId)) {
      const timer = touchPressLatch.current.get(runtimePadId);
      if (timer) clearTimeout(timer);
      touchPressLatch.current.delete(runtimePadId);
      return;
    }
    if (playback.voices.some((voice) => voice.protected && voice.soundId === clip.id) || playback.pendingProtected.some((voice) => voice.soundId === clip.id)) return;
    void Promise.resolve(onPlay(clip, runtimePadId, active.id)).catch((error) => Alert.alert('Could not play sound', error instanceof Error ? error.message : 'Playback could not start.'));
  };

  useEffect(() => subscribePlayback(setPlayback), []);
  useEffect(() => {
    let mounted = true;
    const updatePreference = (value: boolean) => { reduceMotionRef.current = value; setReduceMotion(value); setReduceMotionKnown(true); };
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) updatePreference(value); }).catch(() => { if (mounted) setReduceMotionKnown(true); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', updatePreference);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    cancelPadHold();
    const revealing = pendingReveal.current?.boardId === active.id;
    if (!revealing) {
      setPage(active.pageIndex);
      setLoadedCount((active.grid === '3x4' ? 3 : 4) * 4 - 1);
    }
    userScrolled.current = false;
    lastAutoLoadedCount.current = -1;
    scroll.current.offset = 0;
    scroll.current.contentHeight = 0;
    setScrollMetrics({ ...scroll.current });
    scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [viewScope, active.pageIndex, cancelPadHold]);
  useEffect(() => { cancelPadHold(); }, [editing, settingsOpen, cancelPadHold]);

  useEffect(() => {
    if (hasScrollRail) setRailVisibleScope(railScope);
  }, [hasScrollRail, railScope]);

  function openPopupFromRef(kind: PopupKind, anchor: View | null, pad?: { boardId: string; pad: BoardPad }) {
    if (!anchor) return;
    anchor.measureInWindow((x, y, width, height) => {
      if (pad) setSelectedPad(pad);
      const rect = kind === 'quick' || kind === 'pad' ? { x, y: y + 24, width, height: 0 } : { x, y, width, height };
      setPopup({ kind, rect, ...(pad ? { pad } : {}) });
    });
  }

  const completeMove = (sourcePadId: string, targetPadId: string) => {
    if (sourcePadId === targetPadId) return;
    try {
      onChange(reorderPad(active.id, sourcePadId, targetPadId));
      setSelectedMovePadId(null);
    } catch (error) {
      Alert.alert('Could not reorder board', error instanceof Error ? error.message : 'The board order could not be saved.');
    }
  };

  const selectOrMove = (padId: string) => {
    if (!selectedMovePadId) {
      setSelectedMovePadId(padId);
      return;
    }
    if (selectedMovePadId === padId) {
      setSelectedMovePadId(null);
      return;
    }
    completeMove(selectedMovePadId, padId);
  };

  const updateDrag = (sourcePadId: string, pageX: number, pageY: number) => {
    const box = viewport.current;
    pointer.current = { x: pageX, y: pageY };
    const index = gridIndexAtPoint({ x: pageX - box.x, y: pageY - box.y }, {
      // Use the snapped width rendered by each tile so drag destinations share
      // the same column pitch as the visible grid.
      width: layout.tileWidth * layout.columns + layout.gap * (layout.columns - 1),
      scrollOffset: scroll.current.offset, itemCount: gridItemCountWithQuickAdd(visiblePads.length),
      columns: layout.columns, gap: layout.gap, padding: 0, itemHeight: tileHeight,
    });
    const padIndex = gridIndexToPadIndex(index);
    const candidateTargetPadId = padIndex === null ? sourcePadId : visiblePads[padIndex]?.id ?? sourcePadId;
    const targetPadId = candidateTargetPadId === TRAILING_PAD_ID ? sourcePadId : candidateTargetPadId;
    const current = activeDrag.current;
    if (current?.sourcePadId !== sourcePadId) return;
    activeDrag.current = { sourcePadId, targetPadId };
    setDrag(activeDrag.current);
  };

  const gripIndexAtPoint = (x: number, y: number): number | null => {
    const box = viewport.current;
    const localX = x - box.x;
    const localY = y - box.y + scroll.current.offset;
    const rowPitch = tileHeight + layout.gap;
    const columnPitch = layout.tileWidth + layout.gap;
    if (localX < 0 || localY < 0 || rowPitch <= 0 || columnPitch <= 0) return null;
    const column = Math.floor(localX / columnPitch);
    const row = Math.floor(localY / rowPitch);
    const insideX = localX - column * columnPitch;
    const insideY = localY - row * rowPitch;
    if (column >= layout.columns || insideX > layout.tileWidth || insideY > tileHeight) return null;
    // Keep hit testing equal to the visible 48 × 48 dp edit grip.
    if (insideX < layout.tileWidth - 48 || insideY < tileHeight - 48) return null;
    const index = row * layout.columns + column;
    const padIndex = gridIndexToPadIndex(index);
    return padIndex !== null && padIndex < visiblePads.length ? padIndex : null;
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: (event) => {
      if (!editing) return false;
      const index = gripIndexAtPoint(event.nativeEvent.pageX, event.nativeEvent.pageY);
      const pad = index === null ? undefined : visiblePads[index];
      if (!pad) return false;
      armedPadId.current = pad.id;
      return true;
    },
    onMoveShouldSetPanResponderCapture: () => editing && armedPadId.current !== null,
    onPanResponderGrant: () => {
      const sourcePadId = armedPadId.current;
      if (!sourcePadId) return;
      moved.current = false;
      activeDrag.current = { sourcePadId, targetPadId: sourcePadId };
      setSelectedMovePadId(sourcePadId);
      setDrag(activeDrag.current);
    },
    onPanResponderMove: (_event, gesture) => {
      const sourcePadId = armedPadId.current;
      if (!sourcePadId) return;
      if (Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5) moved.current = true;
      if (moved.current) updateDrag(sourcePadId, gesture.moveX, gesture.moveY);
    },
    onPanResponderRelease: () => {
      const sourcePadId = armedPadId.current;
      if (sourcePadId) {
        const targetPadId = activeDrag.current?.targetPadId ?? sourcePadId;
        cancelDrag();
        if (moved.current && targetPadId !== sourcePadId) completeMove(sourcePadId, targetPadId);
        else setSelectedMovePadId(sourcePadId);
      }
      armedPadId.current = null;
    },
    onPanResponderTerminate: () => {
      cancelDrag();
      setSelectedMovePadId(null);
    },
    onPanResponderTerminationRequest: () => false,
  }), [editing, visiblePads, layout.columns, layout.gap, layout.tileWidth, tileHeight]);

  const measureViewport = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setAvailableWidth((current) => Math.abs(current - width) > 0.5 ? width : current);
    viewportRef.current?.measureInWindow((x, y) => { viewport.current = { x, y, width, height }; });
  };

  const measureListViewport = (event: LayoutChangeEvent) => {
    scroll.current.viewportHeight = event.nativeEvent.layout.height;
    setScrollMetrics({ ...scroll.current });
    if (scroll.current.viewportHeight > 0 && scroll.current.contentHeight > scroll.current.viewportHeight + 1) setRailVisibleScope(railScope);
  };

  useEffect(() => {
    if (!drag) return;
    const timer = setInterval(() => {
      const currentPointer = pointer.current;
      const box = viewport.current;
      if (!currentPointer || box.height <= 0) return;
      const step = edgeScrollStep(currentPointer.y - box.y, box.height);
      if (!step) return;
      const next = clampScrollOffset(scroll.current.offset + step, scroll.current.contentHeight, box.height);
      if (next === scroll.current.offset) return;
      scroll.current.offset = next;
      scrollRef.current?.scrollToOffset({ offset: next, animated: false });
      const latest = activeDrag.current;
      if (latest) updateDrag(latest.sourcePadId, currentPointer.x, currentPointer.y);
    }, 50);
    return () => clearInterval(timer);
  }, [Boolean(drag), layout.columns, layout.gap, tileHeight, visiblePads]);

  useEffect(() => () => {
    const activeHold = hold.current;
    if (activeHold?.timer) clearTimeout(activeHold.timer);
    if (activeHold?.progressTimer) clearInterval(activeHold.progressTimer);
    pointer.current = null;
    activeDrag.current = null;
    armedPadId.current = null;
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') { cancelDragAndSelection(); cancelPadHold(); }
    });
    return () => subscription.remove();
  }, [cancelDrag, cancelDragAndSelection, cancelPadHold]);
  useEffect(() => {
    if (!hasScrollRail || !reduceMotionKnown) return;
    const cueKey = `${active.id}:${active.navigation}`;
    if (scrollRailSeen.current.has(cueKey)) return;
    scrollRailSeen.current.add(cueKey);
    scrollRailCue.setValue(0);
    if (reduceMotion) return;
    const cue = Animated.sequence([
      Animated.timing(scrollRailCue, { toValue: 5, duration: 220, useNativeDriver: true }),
      Animated.timing(scrollRailCue, { toValue: 0, duration: 260, useNativeDriver: true }),
      Animated.timing(scrollRailCue, { toValue: -4, duration: 200, useNativeDriver: true }),
      Animated.timing(scrollRailCue, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]);
    cue.start();
    return () => cue.stop();
  }, [hasScrollRail, active.id, active.navigation, reduceMotion, reduceMotionKnown, scrollRailCue]);

  useEffect(() => {
    if (newBoardRequest === undefined || newBoardRequest === lastNewBoardRequest.current) return;
    lastNewBoardRequest.current = newBoardRequest;
    setBoardSelectorOpen(false);
    setPopup(null);
    setBoardName('');
    setNewBoard(true);
  }, [newBoardRequest]);

  if (!active.id) return null;

  function switchBoard(board: Board) {
    cancelPadHold();
    setBoardNameEditing(false);
    cancelDrag();
    setSelectedMovePadId(null);
    setEditing(false);
    onChange(selectBoard(board.id));
    setPopup(null);
  }

  function openBoardSelector() {
    cancelPadHold();
    cancelDragAndSelection();
    setPopup(null);
    setBoardSelectorSearch('');
    Keyboard.dismiss();
    if (compactBoardSelector && boardButtonAnchor.current) {
      boardButtonAnchor.current.measureInWindow((x, y, width, height) => {
        setBoardSelectorRect({ x, y, width, height });
        setBoardSelectorOpen(true);
      });
    } else {
      setBoardSelectorRect(null);
      setBoardSelectorOpen(true);
    }
  }

  function closeBoardSelector() {
    Keyboard.dismiss();
    setBoardSelectorOpen(false);
    setBoardSelectorRect(null);
  }

  function chooseQuickAction(action: QuickAction) {
    try {
      const current = loadPlayPreferences();
      const supportedAction = action === 'device-audio' && !isDeviceAudioCaptureSupported() ? 'file' : action;
      setQuickAction(savePlayPreferences({ appearance: current.appearance, quickAction: supportedAction }, isDeviceAudioCaptureSupported()).quickAction);
      if (action === 'device-audio' && supportedAction === 'file') Alert.alert('Device audio is unavailable', 'Choose a local file or record with your microphone on this device.');
    } catch (error) {
      Alert.alert('Could not save Quick add preference', error instanceof Error ? error.message : 'Try again.');
    }
    setPopup(null);
  }

  function runQuickAction() {
    if (quickAction === 'device-audio' && isDeviceAudioCaptureSupported()) onCreate(active.id, undefined, quickAction);
    else if (quickAction === 'file' || quickAction === 'device-audio') onCreate(active.id, undefined, 'file');
    else if (quickAction === 'record') onCreate(active.id, undefined, quickAction);
    else onOpenLibrary({ boardId: active.id });
  }

  function moveSelectedPad(board: Board) {
    if (!selectedPad) return;
    try {
      onChange(movePad(selectedPad.boardId, selectedPad.pad.id, board.id));
      onChange(selectBoard(board.id));
    } catch (error) {
      Alert.alert('Could not move sound', error instanceof Error ? error.message : 'Try another board.');
      return;
    }
    setPopup(null);
    setSelectedPad(null);
  }

  function createBoard() {
    const name = boardName.trim().slice(0, 40);
    if (!name) return;
    try {
      persistBoard(name);
      onChange(loadBoards());
    } catch (error) {
      if (error instanceof QuotaExceededError) { onQuotaExceeded?.(error); return; }
      Alert.alert('Could not create board', error instanceof Error ? error.message : 'Try another board name.');
    }
    setBoardName(''); setNewBoard(false); setPopup(null);
  }

  function saveBoardName() {
    try {
      onChange(persistBoardRename(active.id, boardNameDraft));
      setBoardNameEditing(false);
      Keyboard.dismiss();
    } catch (error) {
      Alert.alert('Could not rename board', error instanceof Error ? error.message : 'Try another board name.');
    }
  }

  function moveBoardBy(delta: -1 | 1) {
    const index = collection.boards.findIndex((board) => board.id === active.id);
    const target = collection.boards[index + delta];
    if (!target) return;
    try { onChange(persistBoardReorder(active.id, target.id)); }
    catch (error) { Alert.alert('Could not reorder board', error instanceof Error ? error.message : 'Try again.'); }
  }

  function confirmDeleteBoard() {
    if (boardDeleteReason) return;
    Alert.alert('Delete board?', `“${active.name}” and its pad assignments will be deleted. Sounds remain in Library.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete board', style: 'destructive', onPress: () => {
        try {
          for (const pad of active.pads) stopPad(`${active.id}:${pad.id}`);
          onChange(persistBoardDelete(active.id));
          cancelPadHold(); cancelDragAndSelection(); setEditing(false); setSettingsOpen(false); setBoardNameEditing(false);
        } catch (error) { Alert.alert('Could not delete board', error instanceof Error ? error.message : 'Try again.'); }
      } },
    ]);
  }

  const finishPadRename = () => {
    if (!selectedPad) return;
    const label = rename.trim().slice(0, 100);
    try { onChange(renamePad(selectedPad.boardId, selectedPad.pad.id, label || undefined)); }
    catch (error) { Alert.alert('Could not rename pad', error instanceof Error ? error.message : 'Try again.'); }
    setSelectedPad(null);
    setRenameOpen(false);
  };

  function maybeLoadMoreSounds(distanceFromEnd: number, nearEndDistance: number) {
    if (viewScopeRef.current !== viewScope || active.navigation !== 'scroll') return;
    if (!shouldAutoLoadBoardSounds({
      userScrolled: userScrolled.current,
      distanceFromEnd,
      nearEndDistance,
      loadedSoundCount: pageSounds.length,
      totalSoundCount: filteredPads.length,
      lastRequestedSoundCount: lastAutoLoadedCount.current,
    })) return;
    requestNextSoundBatch();
  }

  function requestNextSoundBatch() {
    if (viewScopeRef.current !== viewScope || active.navigation !== 'scroll' || pageSounds.length >= filteredPads.length) return;
    if (lastAutoLoadedCount.current === pageSounds.length) return;
    lastAutoLoadedCount.current = pageSounds.length;
    setLoadedCount(nextBoardBatchCount(pageSounds.length, filteredPads.length, columns));
  }

  function selectPage(nextPage: number, automaticReveal = false) {
    if (!automaticReveal) pendingReveal.current = null;
    const pageIndex = Math.min(Math.max(0, nextPage), Math.max(0, pageCount - 1));
    setPage(pageIndex);
    if (!search.trim() && pageIndex !== active.pageIndex) onChange(setBoardPreferences(active.id, { pageIndex }));
    scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
  }

  function openPad(pad: BoardPad) {
    const clip = pad.clipId ? clipById.get(pad.clipId) : undefined;
    if (pad.clipId !== null) {
      if (!clip || clip.missing) { alertUnavailableSavedPad(); return; }
      void Promise.resolve(onPlay(clip, `${active.id}:${pad.id}`, active.id)).catch((error) => Alert.alert('Could not play sound', error instanceof Error ? error.message : 'Playback could not start.'));
    } else onCreate(active.id, pad.id);
  }

  function alertUnavailableSavedPad() {
    Alert.alert('Saved sound is unavailable', 'This pad is still saved, but its Library record or audio file could not be opened. Check the sound in Library or restore a backup.', [
      { text: 'Close', style: 'cancel' },
      { text: 'Open Library', onPress: () => onOpenLibrary() },
    ]);
  }

  function openSoundPicker(pad?: BoardPad) {
    Keyboard.dismiss();
    cancelPadHold();
    cancelDragAndSelection();
    setPopup(null);
    setPickerError('');
    setPickerTarget({ boardId: active.id, ...(pad && pad.id !== TRAILING_PAD_ID ? { padId: pad.id } : {}) });
  }

  function assignPickedClip(clip: LocalClip) {
    if (!pickerTarget) return;
    try {
      onAssignClip(clip, pickerTarget);
      setPickerTarget(null);
      setPickerError('');
    } catch (error) {
      if (error instanceof QuotaExceededError) { onQuotaExceeded?.(error); return; }
      setPickerError(error instanceof Error ? error.message : 'Could not assign this sound. Try again.');
    }
  }

  function stopProtectedPad(pad: BoardPad, clip?: LocalClip) {
    stopPad(`${active.id}:${pad.id}`);
    if (clip?.id) {
      playback.voices.filter((voice) => voice.protected && voice.soundId === clip.id).forEach((voice) => stopPad(voice.padId));
      playback.pendingProtected.filter((voice) => voice.soundId === clip.id).forEach((voice) => stopPad(voice.padId));
    }
  }

  function popupRow(label: string, icon: 'controller' | 'check' | 'file' | 'mic' | 'library' | 'plus' | 'spark' | 'stop' | 'more' | 'pencil' | 'music' | 'close', onPress: () => void, disabled = false, selected = false) {
    return <Pressable key={label} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled, selected }}
      style={({ pressed }) => [styles.popupRow, { backgroundColor: selected ? theme.raised : pressed ? theme.surface : 'transparent', opacity: disabled ? 0.45 : 1 }]}>
      <Icon name={icon} size={17} color={selected ? theme.accent : theme.text} />
      <Text numberOfLines={1} style={[styles.popupLabel, { color: selected ? theme.accent : theme.text }]}>{label}</Text>
      {selected ? <Icon name="check" size={16} color={theme.accent} /> : null}
    </Pressable>;
  }

  return <View style={styles.root}>
    <View style={styles.boardTitleRow}>
      <Text accessibilityRole="header" style={[styles.boardTitle, { color: theme.text }]}>Soundboard</Text>
      {revealMessage ? <Text accessibilityLiveRegion="polite" accessibilityLabel={revealMessage} numberOfLines={1} ellipsizeMode="middle" style={[styles.revealNotice, { color: theme.accentText }]}>{revealMessage}</Text> : null}
    </View>
    <View style={[styles.boardControls, compact && { gap: 5 }]}>
      <Pressable ref={boardButtonAnchor} onPress={openBoardSelector} accessibilityRole="button" accessibilityLabel={`Choose board, current board ${active.name}`} style={({ pressed }) => [styles.boardButton, { borderColor: theme.border, backgroundColor: theme.surfaceAlt, boxShadow: pressed ? shadows.pressed : shadows.control }, pressed && styles.pressed]}>
        <Icon name="controller" size={25} color={theme.accent} />
        <Text numberOfLines={1} style={[styles.boardName, { color: theme.text }]}>{active.name}</Text><Icon name="chevron" size={17} color={theme.text} />
      </Pressable>
      <Pressable onPress={() => { if (editing) { cancelPadHold(); setSettingsOpen(false); cancelDrag(); setSelectedMovePadId(null); setEditing(false); } else { Keyboard.dismiss(); setSearch(''); setPopup(null); setEditing(true); setSettingsOpen(true); } }} accessibilityRole="button" accessibilityState={{ selected: editing }} accessibilityLabel={editing ? 'Done editing board' : 'Edit board'} style={({ pressed }) => [styles.editButton, { width: compact ? 118 : 138, borderColor: theme.accent, boxShadow: pressed ? shadows.pressed : shadows.control }, pressed && styles.pressed]}>
        <Icon name="pencil" size={17} color={theme.accent} />
        <Text accessible={false} numberOfLines={2} style={[styles.editButtonLabel, { color: theme.text }]}>{editing ? 'Done editing' : 'Edit board'}</Text>
      </Pressable>
    </View>
    <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border, boxShadow: 'inset 0 2px 4px #65388617' }]}>
      {editing ? <Pressable onPress={() => { cancelPadHold(); setSettingsOpen(true); }} accessibilityRole="button" accessibilityLabel={`Board settings for ${active.name}`} style={styles.settingsReopen}><Icon name="spark" size={17} color={theme.accent} /><Text style={{ color: textColorForBackground(theme.accent, theme.text, [theme.background]), fontSize: 13, fontWeight: '700' }}>Board settings</Text></Pressable>
        : <><Icon name="search" size={23} color={theme.muted} /><TextInput value={search} onChangeText={setSearch} placeholder="Search soundbites..." placeholderTextColor={theme.muted} accessibilityLabel="Search pads" returnKeyType="search" selectionColor={theme.focus} style={[styles.searchInput, { color: theme.text }]} /></>}
    </View>
    <View style={[styles.boardViewportRow, active.scrollbarSide === 'left' && { flexDirection: 'row-reverse' }]}>
    <View ref={viewportRef} collapsable={false} onLayout={measureViewport} {...pan.panHandlers} style={{ flex: 1 }}>
    <FlatList ref={scrollRef} onLayout={measureListViewport} style={{ flex: 1 }} data={gridItems} numColumns={columns} key={`${active.id}:${columns}:${active.navigation}`} keyExtractor={(item) => item.key}
      windowSize={5} initialNumToRender={pageCapacity} maxToRenderPerBatch={pageCapacity} updateCellsBatchingPeriod={50}
      columnWrapperStyle={[styles.gridRow, { gap: boardGap }]} ItemSeparatorComponent={() => <View style={{ height: layout.gap }} />} scrollEnabled={!drag} onScrollBeginDrag={() => { pendingReveal.current = null; userScrolled.current = true; cancelPadHold(); }} onScroll={(event) => {
        const metrics = event.nativeEvent;
        scroll.current.offset = metrics.contentOffset.y;
        scroll.current.contentHeight = metrics.contentSize.height;
        scroll.current.viewportHeight = metrics.layoutMeasurement.height;
        setScrollMetrics({ ...scroll.current });
        const pending = pendingReveal.current;
        if (pending?.boardId === active.id && pending.requested && metrics.contentOffset.y >= Math.max(0, (tileHeight + layout.gap) * pending.index - metrics.layoutMeasurement.height * 0.75)) pendingReveal.current = null;
        if (metrics.layoutMeasurement.height > 0 && metrics.contentSize.height > metrics.layoutMeasurement.height + 1) setRailVisibleScope(railScope);
        const distanceFromEnd = boardDistanceFromEnd(metrics.contentSize.height, metrics.layoutMeasurement.height, metrics.contentOffset.y);
        maybeLoadMoreSounds(distanceFromEnd, Math.max(120, metrics.layoutMeasurement.height * 0.6));
      }} onTouchStart={(event) => { touchStartY.current = event.nativeEvent.pageY; }} onTouchMove={(event) => {
        const startY = touchStartY.current;
        const pageY = event.nativeEvent.pageY;
        if (startY !== null && startY - pageY > 24 && scroll.current.contentHeight <= viewport.current.height + 1) {
          userScrolled.current = true;
          maybeLoadMoreSounds(0, Number.POSITIVE_INFINITY);
          touchStartY.current = pageY;
        }
      }} onTouchEnd={() => { touchStartY.current = null; }} scrollEventThrottle={16}
      onContentSizeChange={(_width, height) => {
        scroll.current.contentHeight = height;
        setScrollMetrics({ ...scroll.current });
        if (scroll.current.viewportHeight > 0 && height > scroll.current.viewportHeight + 1) setRailVisibleScope(railScope);
      }}
      onScrollToIndexFailed={(info) => {
        const pending = pendingReveal.current;
        if (!pending || pending.index !== info.index || pending.attempts >= 1) { if (pending?.index === info.index) pendingReveal.current = null; return; }
        pending.attempts += 1;
        scrollRef.current?.scrollToOffset({ offset: Math.max(0, info.averageItemLength * info.index), animated: false });
        setTimeout(() => {
          if (pendingReveal.current?.id === pending.id) { pending.requested = true; scrollRef.current?.scrollToIndex({ index: pending.index, viewPosition: 0.28, animated: false }); }
        }, 100);
      }}
      getItemLayout={(_data, index) => ({ length: tileHeight + layout.gap, offset: (tileHeight + layout.gap) * index, index })}
      contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled" extraData={{ editing, selectedMovePadId, drag, playback, theme }}
      onEndReached={() => maybeLoadMoreSounds(boardDistanceFromEnd(scroll.current.contentHeight, scroll.current.viewportHeight, scroll.current.offset), Math.max(120, scroll.current.viewportHeight * 0.6))}
      onEndReachedThreshold={0.6}
      ListFooterComponent={active.navigation === 'scroll' && filteredPads.length > pageSounds.length ? <Pressable accessibilityRole="button" onPress={() => { userScrolled.current = true; requestNextSoundBatch(); }} style={[styles.loadMore, { borderColor: theme.border, backgroundColor: theme.surface }]}><Text style={{ color: theme.accent, fontWeight: '800' }}>Load more sounds</Text></Pressable> : active.navigation === 'scroll' && filteredPads.length ? <Text accessibilityLiveRegion="polite" style={{ color: theme.muted, textAlign: 'center', paddingVertical: 14 }}>All sounds loaded</Text> : null}
      renderItem={({ item }) => {
      if (item.kind === 'quick') return <View ref={quickAnchor} style={[styles.tileWrap, { width: layout.tileWidth, height: tileHeight }]}>
        <Pressable onPress={runQuickAction} accessibilityRole="button"
          accessibilityLabel={`Quick add to ${active.name}, using ${quickAction === 'device-audio' ? 'device audio recording' : quickAction === 'record' ? 'microphone recording' : quickAction === 'file' ? 'audio file' : 'Library'}`}
          style={({ pressed }) => [styles.tile, styles.quickTile, { gap: compact ? 4 : 5, backgroundColor: theme.surface, borderColor: theme.accent, opacity: pressed ? 0.8 : 1 }, narrowTile && styles.narrowQuickTile]}>
          <Icon name="plus" size={narrowTile ? 20 : compact ? 26 : 34} color={theme.accent} />
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tileLabel, { color: theme.text, fontSize: compact ? 11 : 12 }, narrowTile && styles.narrowTitle]}>Quick add</Text>
          <Text numberOfLines={narrowTile ? 1 : 2} adjustsFontSizeToFit style={[styles.padIdentity, { color: theme.muted }, narrowTile && styles.narrowIdentity]}>
            {quickAction === 'device-audio' ? (narrowTile ? 'Device audio' : 'Record device audio')
              : quickAction === 'record' ? (narrowTile ? 'Record mic' : 'Record microphone')
              : quickAction === 'file' ? 'Import file' : 'Open library'}
          </Text>
        </Pressable>
        {editing ? <Pressable onPress={() => openPopupFromRef('quick', quickAnchor.current)} accessibilityRole="button" accessibilityLabel="Choose Quick add action" style={styles.quickMenuButton}>
          <View style={styles.quickMenuGlyph}><Icon name="chevron" size={15} color={theme.accentText} /></View>
        </Pressable> : null}
      </View>;
      const pad = item.pad;
      {
        const storedIndex = active.pads.findIndex((item) => item.id === pad.id);
        const index = storedIndex >= 0 ? storedIndex : active.pads.length;
        const clip = pad.clipId ? clipById.get(pad.clipId) : undefined;
        const padLabel = pad.label || clip?.title || `Pad ${index + 1}`;
        const color = pad.color || clip?.color || theme.primary;
        const gradientStops: [string, string] = clip?.colorEnd && !pad.color
          ? [clip.color || color, clip.colorEnd]
          : [blendTowardWhite(color, 0.2), color];
        const artworkUri = clip?.artworkUri && !failedArtworkUris.has(clip.artworkUri) ? clip.artworkUri : undefined;
        const foreground = contrastForeground(color);
        const usableClip = Boolean(clip && !clip.missing);
        const isSelected = selectedMovePadId === pad.id;
        const isSource = drag?.sourcePadId === pad.id;
        const isTarget = drag?.targetPadId === pad.id;
        const runtimePadId = `${active.id}:${pad.id}`;
        const voice = playback.voices.find((row) => row.padId === runtimePadId)
          ?? (clip ? playback.voices.find((row) => row.protected && row.soundId === clip.id) : undefined);
        const soundProtected = Boolean(clip && (playback.voices.some((row) => row.protected && row.soundId === clip.id)
          || playback.pendingProtected.some((row) => row.soundId === clip.id)));
        const animation = padAnimation(pad.id);
        const chargeActive = charge?.padId === pad.id;
        const currentCharge = chargeActive ? charge.progress : 0;
        return <Animated.View key={pad.id} ref={(node) => { if (node) padAnchors.current.set(pad.id, node as unknown as View); else padAnchors.current.delete(pad.id); }} style={[styles.tileWrap, { width: layout.tileWidth, height: tileHeight, opacity: animation.opacity, transform: [{ scale: animation.scale }] }]}>
          <Pressable disabled={soundProtected && !editing} onPressIn={!editing && usableClip && !soundProtected ? beginPadHold(pad, clip!) : undefined}
            onTouchMove={!editing && usableClip ? movePadHold(pad.id) : undefined}
            onTouchEnd={!editing && usableClip ? () => { if (hold.current?.padId === pad.id) finishPadHold(false); } : undefined}
            onPressOut={!editing && usableClip ? (event) => {
              const x = event.nativeEvent.locationX;
              const y = event.nativeEvent.locationY;
              const leftControl = x >= 0 && x <= layout.tileWidth && y >= 0 && y <= tileHeight;
              if (hold.current?.padId === pad.id) finishPadHold(!leftControl);
              animatePadRelease(pad.id);
              if (touchPressLatch.current.has(runtimePadId)) {
                const timer = setTimeout(() => touchPressLatch.current.delete(runtimePadId), 3_000);
                touchPressLatch.current.set(runtimePadId, timer);
              }
            } : undefined}
            onPress={pad.clipId === null
              ? editing && selectedMovePadId && pad.id !== TRAILING_PAD_ID ? () => selectOrMove(pad.id) : () => openSoundPicker(pad)
              : editing ? selectedMovePadId ? () => selectOrMove(pad.id) : () => openPad(pad)
                : () => playPadNow(pad)}
            accessibilityRole="button" accessibilityActions={!editing && usableClip && !soundProtected ? [{ name: 'activate', label: `Play ${padLabel}` }, { name: 'protectPlayback', label: 'Protect playback' }] : undefined}
            onAccessibilityAction={!editing && usableClip && !soundProtected ? (event) => { if (event.nativeEvent.actionName === 'protectPlayback') accessibilityProtect(pad, clip!); else if (event.nativeEvent.actionName === 'activate') playPadNow(pad); } : undefined}
            accessibilityState={{ selected: isSelected, disabled: soundProtected }}
            accessibilityLabel={`${editing ? selectedMovePadId ? `Move to ${padLabel}` : clip ? `Play ${padLabel}. Use its grip to move.` : `Add sound to ${padLabel}` : soundProtected ? `${padLabel}, protected playback. Disabled until playback finishes or you stop it.` : voice ? `${padLabel}, playing. Hold one second to protect playback.` : clip ? `Play ${padLabel}. Hold one second to protect playback.` : `Add sound to ${padLabel}`}${revealedPadId === pad.id ? ' Newly added sound.' : ''}`}
            style={({ pressed }) => [styles.tile, {
              backgroundColor: pad.clipId !== null ? color : theme.surface,
              boxShadow: usableClip ? shadows.pad : undefined,
              borderColor: pad.clipId !== null ? 'transparent' : theme.border,
              borderWidth: pad.clipId !== null ? 0 : 1.5,
              opacity: pressed && (editing || !usableClip) ? 0.8 : 1,
              ...(soundProtected ? { opacity: 0.58 } : {}),
            }, pad.clipId !== null && styles.occupiedTile, pad.clipId === null && styles.emptyTile, isSource && { opacity: 0.62 }]}>
            <SoundPad clip={clip ?? null} compact={narrowTile} label={padLabel} theme={theme} color={color} foreground={foreground} gradientStops={gradientStops}
              artworkUri={artworkUri} showGradient={usableClip} underlay={soundProtected ? <View pointerEvents="none" style={styles.protectedDisabledOverlay} /> : null}
              progress={voice?.progress}
              onArtworkError={(uri) => setFailedArtworkUris((current) => new Set(current).add(uri))}
              highlight={animation.highlight} />
            {revealedPadId === pad.id ? <View pointerEvents="none" style={[styles.tileHighlight, { borderColor: theme.focus }]} /> : null}
            {soundProtected ? <View pointerEvents="none" style={styles.protectedOutline}><View style={styles.protectedOutlineInner} /></View> : null}
            {chargeActive ? <View pointerEvents="none" style={styles.chargeRing}>
              <View style={styles.chargeTrack} />
              <View style={[styles.chargeTop, { width: `${Math.min(1, currentCharge * 4) * 100}%` }]} />
              <View style={[styles.chargeRight, { height: `${Math.max(0, Math.min(1, (currentCharge - 0.25) * 4)) * 100}%` }]} />
              <View style={[styles.chargeBottom, { width: `${Math.max(0, Math.min(1, (currentCharge - 0.5) * 4)) * 100}%` }]} />
              <View style={[styles.chargeLeft, { height: `${Math.max(0, Math.min(1, (currentCharge - 0.75) * 4)) * 100}%` }]} />
            </View> : null}
            {editing && (isSelected || isTarget) ? <View pointerEvents="none" style={[styles.tileHighlight, { borderColor: theme.focus }]} /> : null}
          </Pressable>
          {soundProtected ? <Pressable onPress={() => stopProtectedPad(pad, clip)} accessibilityRole="button" accessibilityLabel={`Stop protected playback for ${padLabel}`} style={styles.stopProtected}><View style={styles.stopProtectedBadge}><Icon name="stop" size={14} color="#ffffff" /></View></Pressable> : null}
          {editing && pad.clipId ? <Pressable onPress={() => {
            setRename(pad.label ?? clip?.title ?? ''); setRenameOpen(false);
            openPopupFromRef('pad', padAnchors.current.get(pad.id) ?? null, { boardId: active.id, pad });
          }} accessibilityRole="button" accessibilityLabel={`Options for ${padLabel}`} style={styles.menuButton}>
            <View pointerEvents="none" style={styles.moreGlyphPosition}><Icon name="more" size={19} color={foreground} /></View>
          </Pressable> : null}
          {editing && pad.id !== TRAILING_PAD_ID ? <Pressable accessibilityRole="button" accessibilityLabel={`Move ${padLabel}. Tap to select a source, then tap a destination.`}
            accessibilityState={{ selected: isSelected }} onPress={() => selectedMovePadId && selectedMovePadId !== pad.id ? selectOrMove(pad.id) : setSelectedMovePadId((current) => current === pad.id ? null : pad.id)} style={styles.dragGrip}>
            <Text allowFontScaling={false} style={[styles.dragGripGlyph, { bottom: narrowTile ? 28 : 33, color: theme.text, backgroundColor: theme.surface }]}>⠿</Text>
          </Pressable> : null}
        </Animated.View>;
      }
    }} />
    {active.navigation === 'pages' && pageCount > 1 ? <View style={styles.pageNav}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous page" disabled={displayPage === 0} onPress={() => selectPage(displayPage - 1)} style={[styles.pageButton, { backgroundColor: theme.surfaceAlt, opacity: displayPage === 0 ? 0.45 : 1 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>‹ Prev</Text></Pressable>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.muted, fontSize: 12 }}>{`Page ${displayPage + 1} of ${pageCount}`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next page" disabled={displayPage + 1 >= pageCount} onPress={() => selectPage(displayPage + 1)} style={[styles.pageButton, { backgroundColor: theme.surfaceAlt, opacity: displayPage + 1 >= pageCount ? 0.45 : 1 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>Next ›</Text></Pressable>
    </View> : active.navigation === 'scroll' ? <Text style={{ color: theme.muted, textAlign: 'center', fontSize: 11, paddingVertical: 2 }}>{`${pageSounds.length} of ${filteredPads.length} sounds`}</Text> : null}
    </View>
    {hasScrollRail ? <View {...scrollRailPan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Scroll board. Drag up or down." accessibilityValue={{ min: 0, max: scrollRailMaxOffset, now: scrollMetrics.offset }} accessibilityActions={[{ name: 'scrollBackward', label: 'Scroll up' }, { name: 'scrollForward', label: 'Scroll down' }]} onAccessibilityAction={(event) => {
      const direction = event.nativeEvent.actionName === 'scrollForward' ? 1 : event.nativeEvent.actionName === 'scrollBackward' ? -1 : 0;
      if (!direction) return;
      const offset = clampScrollOffset(scroll.current.offset + direction * Math.max(100, scroll.current.viewportHeight * 0.75), scroll.current.contentHeight, scroll.current.viewportHeight);
      scroll.current.offset = offset; setScrollMetrics({ ...scroll.current }); scrollRef.current?.scrollToOffset({ offset, animated: true });
    }} style={styles.scrollRailTarget}>
      <View pointerEvents="none" accessible={false} style={[styles.scrollRailVisual, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
        <Text style={[styles.scrollRailArrow, { color: theme.accent }]}>⌃</Text>
        <View onLayout={(event) => setScrollRailTrackHeight(event.nativeEvent.layout.height)} style={[styles.scrollRailTrack, { backgroundColor: theme.border }]}>
          <Animated.View style={[styles.scrollRailThumb, { top: scrollRailThumbTop, height: scrollRailThumbHeight, backgroundColor: theme.accent, transform: [{ translateY: scrollRailCue }] }]}>
            <Text style={styles.scrollRailGrip}>⠿</Text>
          </Animated.View>
        </View>
        <Text style={[styles.scrollRailArrow, { color: theme.accent }]}>⌄</Text>
      </View>
    </View> : null}
    </View>

    <Modal visible={settingsOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { cancelPadHold(); setSettingsOpen(false); setBoardNameEditing(false); }}>
      <View style={styles.dialogScrim}>
        <KeyboardAvoidingView style={styles.boardSettingsAvoid} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.boardSettingsScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Panel theme={theme} style={styles.boardSettingsDialog}>
          <View style={styles.boardSettingsHeader}>
            <View style={[styles.settingsIcon, { backgroundColor: theme.surfaceAlt }]}><Icon name="pencil" size={18} color={theme.accent} /></View>
            <View style={{ flex: 1 }}><Text style={[styles.settingsEyebrow, { color: textColorForBackground(theme.accent, theme.text, [theme.surface]) }]}>EDIT BOARD</Text><Text accessibilityRole="header" style={[styles.settingsTitle, { color: theme.text }]}>{active.name}</Text></View>
            <Pressable onPress={() => { cancelPadHold(); setSettingsOpen(false); setBoardNameEditing(false); }} accessibilityRole="button" accessibilityLabel="Close board settings" style={[styles.settingsClose, { backgroundColor: theme.surfaceAlt }]}><Icon name="close" size={19} color={theme.text} /></Pressable>
          </View>
          <Text style={[styles.settingsIntro, { color: theme.muted }]}>{isPro() ? 'Unlimited pads with Pro' : `${active.pads.filter((pad) => pad.clipId !== null).length} of ${FREE_LIMITS.padsPerBoard} pads`}</Text>
          {boardNameEditing ? <View style={styles.boardRenameForm}>
            <TextInput value={boardNameDraft} onChangeText={setBoardNameDraft} placeholder="Board name" placeholderTextColor={theme.muted} maxLength={40} accessibilityLabel="Board name" returnKeyType="done" onSubmitEditing={saveBoardName} selectionColor={theme.focus} style={[styles.boardNameInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.raised }]} />
            <View style={styles.actions}><ActionButton label="Cancel" onPress={() => { setBoardNameEditing(false); setBoardNameDraft(active.name); }} theme={theme} /><ActionButton label="Save name" onPress={saveBoardName} theme={theme} variant="primary" disabled={!boardNameDraft.trim()} /></View>
          </View> : <Pressable onPress={() => { setBoardNameDraft(active.name); setBoardNameEditing(true); }} accessibilityRole="button" accessibilityLabel={`Rename board ${active.name}`} style={[styles.renameBoardButton, { backgroundColor: theme.surfaceAlt }]}><Icon name="pencil" size={15} color={theme.accent} /><Text style={{ color: textColorForBackground(theme.accent, theme.text, [theme.surfaceAlt]), fontSize: 12, fontWeight: '700' }}>Rename board</Text></Pressable>}
          <View style={[styles.settingsDivider, { backgroundColor: theme.border }]} />
          <View style={styles.boardOrderRow}>
            <Text style={[styles.preferenceLabel, { color: theme.text }]}>Board order</Text>
            <View style={styles.boardOrderActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Move board earlier" accessibilityState={{ disabled: collection.boards.findIndex((board) => board.id === active.id) === 0 }} disabled={collection.boards.findIndex((board) => board.id === active.id) === 0} onPress={() => moveBoardBy(-1)} style={[styles.boardOrderButton, { backgroundColor: theme.surfaceAlt, opacity: collection.boards.findIndex((board) => board.id === active.id) === 0 ? 0.45 : 1 }]}><Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>↑ Earlier</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Move board later" accessibilityState={{ disabled: collection.boards.findIndex((board) => board.id === active.id) === collection.boards.length - 1 }} disabled={collection.boards.findIndex((board) => board.id === active.id) === collection.boards.length - 1} onPress={() => moveBoardBy(1)} style={[styles.boardOrderButton, { backgroundColor: theme.surfaceAlt, opacity: collection.boards.findIndex((board) => board.id === active.id) === collection.boards.length - 1 ? 0.45 : 1 }]}><Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>↓ Later</Text></Pressable>
            </View>
          </View>
          <View style={[styles.settingsDivider, { backgroundColor: theme.border }]} />
          <View style={styles.preferenceRow}><Text style={[styles.preferenceLabel, { color: theme.text }]}>Grid size</Text>
            <View style={[styles.preferenceGroup, { backgroundColor: theme.surfaceAlt }]}>{(['3x4', '4x4'] as const).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: active.grid === value }} onPress={() => onChange(setBoardPreferences(active.id, { grid: value }))} style={[styles.preferenceButton, active.grid === value && { backgroundColor: theme.actionFill }]}><Text style={{ color: active.grid === value ? theme.accentInk : theme.text, fontSize: 12, fontWeight: '800' }}>{value === '3x4' ? '3 × 4' : '4 × 4'}</Text></Pressable>)}</View>
          </View>
          <View style={[styles.settingsDivider, { backgroundColor: theme.border }]} />
          <View style={styles.preferenceRow}><Text style={[styles.preferenceLabel, { color: theme.text }]}>More sounds</Text>
            <View style={[styles.preferenceGroup, { backgroundColor: theme.surfaceAlt }]}>{(['pages', 'scroll'] as const).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: active.navigation === value }} onPress={() => onChange(setBoardPreferences(active.id, { navigation: value }))} style={[styles.preferenceButton, active.navigation === value && { backgroundColor: theme.actionFill }]}><Text style={{ color: active.navigation === value ? theme.accentInk : theme.text, fontSize: 12, fontWeight: '800' }}>{value === 'pages' ? 'Pages' : 'Scroll'}</Text></Pressable>)}</View>
          </View>
          <View style={[styles.settingsDivider, { backgroundColor: theme.border }]} />
          <View style={styles.preferenceRow}><Text style={[styles.preferenceLabel, { color: theme.text }]}>Scroll rail side</Text>
            <View style={[styles.preferenceGroup, { backgroundColor: theme.surfaceAlt }]}>{(['left', 'right'] as const).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: active.scrollbarSide === value }} onPress={() => onChange(setBoardPreferences(active.id, { scrollbarSide: value }))} style={[styles.preferenceButton, active.scrollbarSide === value && { backgroundColor: theme.actionFill }]}><Text style={{ color: active.scrollbarSide === value ? theme.accentInk : theme.text, fontSize: 12, fontWeight: '800' }}>{value === 'left' ? 'Left' : 'Right'}</Text></Pressable>)}</View>
          </View>
          <View style={[styles.settingsDivider, { backgroundColor: theme.border }]} />
          <Pressable accessibilityRole="switch" accessibilityLabel="Allow overlapping sounds" accessibilityState={{ checked: active.allowOverlap }} onPress={() => onChange(setBoardPreferences(active.id, { allowOverlap: !active.allowOverlap }))} style={styles.overlapRow}>
            <View style={{ flex: 1, gap: 3 }}><Text style={[styles.preferenceLabel, styles.overlapLabel, { color: theme.text }]}>Allow overlapping sounds</Text><Text style={[styles.preferenceNote, { color: theme.muted }]}>Normal taps can play multiple sounds together. Protected holds work even when this is off.</Text></View>
            <View style={[styles.switchTrack, { backgroundColor: active.allowOverlap ? theme.accent : theme.border }]}><View style={[styles.switchThumb, { alignSelf: active.allowOverlap ? 'flex-end' : 'flex-start', backgroundColor: '#fff' }]} /></View>
          </Pressable>
          <View style={[styles.settingsFootnote, { backgroundColor: theme.surfaceAlt }]}><Text style={[styles.preferenceNote, { color: theme.muted }]}>Normal tap: play a sound · Hold one second: protect it from interruption until it finishes (or you stop it).</Text></View>
          <View style={[styles.settingsDivider, { backgroundColor: theme.border }]} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Delete board ${active.name}`} accessibilityHint={boardDeleteReason ?? 'Deletes this board and its pad assignments.'} accessibilityState={{ disabled: Boolean(boardDeleteReason) }} disabled={Boolean(boardDeleteReason)} onPress={confirmDeleteBoard} style={[styles.deleteBoardButton, { borderColor: theme.danger, opacity: boardDeleteReason ? 0.55 : 1 }]}>
            <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '800' }}>Delete this board</Text>
          </Pressable>
          {boardDeleteReason ? <Text style={[styles.preferenceNote, { color: theme.muted }]}>{boardDeleteReason}</Text> : null}
          <ActionButton label="Done" onPress={() => { cancelPadHold(); setSettingsOpen(false); setBoardNameEditing(false); }} theme={theme} variant="primary" />
        </Panel>
        </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>

    <Modal visible={boardSelectorOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={closeBoardSelector}>
      {compactBoardSelector && boardSelectorRect ? <View style={styles.compactBoardSelectorRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeBoardSelector} accessibilityRole="button" accessibilityLabel="Close board selector" />
        <View accessibilityViewIsModal style={[styles.compactBoardSelector, { left: compactBoardMenuLeft, top: compactBoardMenuTop, width: compactBoardMenuWidth, maxHeight: compactBoardMenuMaxHeight, backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ScrollView style={{ maxHeight: compactBoardListMaxHeight }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {matchingBoards.map((board) => {
              const selected = board.id === active.id;
              return <Pressable key={board.id} onPress={() => { closeBoardSelector(); switchBoard(board); }} accessibilityRole="button" accessibilityLabel={board.name} accessibilityState={{ selected }} style={({ pressed }) => [styles.compactBoardSelectorRow, { backgroundColor: selected ? theme.surfaceAlt : pressed ? theme.surfaceAlt : 'transparent' }]}>
                <Icon name="controller" size={17} color={selected ? theme.accent : theme.muted} />
                <Text numberOfLines={1} style={[styles.compactBoardSelectorLabel, { color: selected ? theme.accent : theme.text, fontWeight: selected ? '800' : '600' }]}>{board.name}</Text>
                {selected ? <Icon name="check" size={16} color={theme.accent} /> : null}
              </Pressable>;
            })}
            {matchingBoards.length === 0 ? <View style={styles.boardSelectorEmpty}><Text style={[styles.boardSelectorEmptyText, { color: theme.muted }]}>No boards yet.</Text></View> : null}
          </ScrollView>
          <View style={[styles.boardSelectorDivider, { backgroundColor: theme.border }]} />
          <Pressable onPress={() => { closeBoardSelector(); setBoardName(''); setNewBoard(true); }} accessibilityRole="button" accessibilityLabel="Create new board" style={({ pressed }) => [styles.compactBoardSelectorAction, { backgroundColor: pressed ? theme.surfaceAlt : 'transparent' }]}>
            <Icon name="plus" size={17} color={theme.accent} /><Text style={[styles.compactBoardSelectorActionText, { color: theme.accent }]}>Create new board</Text>
          </Pressable>
          {playback.active ? <Pressable onPress={() => { stop(); closeBoardSelector(); }} accessibilityRole="button" accessibilityLabel="Stop playback" style={({ pressed }) => [styles.compactBoardSelectorAction, { backgroundColor: pressed ? theme.surfaceAlt : 'transparent' }]}>
            <Icon name="stop" size={17} color={theme.danger} /><Text style={[styles.compactBoardSelectorActionText, { color: theme.danger }]}>Stop playback</Text>
          </Pressable> : null}
        </View>
      </View> : <View style={[styles.boardSelectorRoot, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeBoardSelector} accessibilityRole="button" accessibilityLabel="Close board selector" />
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.boardSelectorKeyboard}>
          <View accessibilityViewIsModal style={[styles.boardSelector, { height: Math.min(560, Math.max(0, windowHeight - insets.top - insets.bottom - 32)), maxHeight: '100%', width: Math.min(520, Math.max(0, windowWidth - insets.left - insets.right - 32)), backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.boardSelectorHeader}>
              <Text accessibilityRole="header" style={[styles.boardSelectorTitle, { color: theme.text }]}>Choose a board</Text>
              <Pressable onPress={closeBoardSelector} accessibilityRole="button" accessibilityLabel="Close board selector" hitSlop={8} style={styles.boardSelectorClose}>
                <Icon name="close" size={20} color={theme.text} />
              </Pressable>
            </View>
            <View style={[styles.boardSelectorSearch, { backgroundColor: theme.raised, borderColor: theme.border }]}>
              <Icon name="search" size={19} color={theme.muted} />
              <TextInput value={boardSelectorSearch} onChangeText={setBoardSelectorSearch} placeholder="Search boards…" placeholderTextColor={theme.muted} accessibilityLabel="Search boards" returnKeyType="search" selectionColor={theme.focus} style={[styles.boardSelectorSearchInput, { color: theme.text }]} />
              {boardSelectorSearch ? <Pressable onPress={() => setBoardSelectorSearch('')} accessibilityRole="button" accessibilityLabel="Clear board search" hitSlop={8}><Icon name="close" size={17} color={theme.muted} /></Pressable> : null}
            </View>
            <ScrollView style={styles.boardSelectorList} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
              {matchingBoards.map((board) => {
                const selected = board.id === active.id;
                return <Pressable key={board.id} onPress={() => { closeBoardSelector(); switchBoard(board); }} accessibilityRole="button" accessibilityLabel={board.name} accessibilityState={{ selected }} style={({ pressed }) => [styles.boardSelectorRow, { backgroundColor: selected ? theme.raised : pressed ? theme.surfaceAlt : 'transparent' }]}>
                  <Icon name="controller" size={18} color={selected ? theme.accent : theme.muted} />
                  <Text numberOfLines={2} style={[styles.boardSelectorLabel, { color: selected ? theme.accent : theme.text }]}>{board.name}</Text>
                  {selected ? <Icon name="check" size={18} color={theme.accent} /> : null}
                </Pressable>;
              })}
              {matchingBoards.length === 0 ? <View style={styles.boardSelectorEmpty}><Text style={[styles.boardSelectorEmptyText, { color: theme.muted }]}>{boardSelectorSearch.trim() ? 'No boards match your search.' : 'No boards yet.'}</Text></View> : null}
            </ScrollView>
            <View style={[styles.boardSelectorDivider, { backgroundColor: theme.border }]} />
            <Pressable onPress={() => { closeBoardSelector(); setBoardName(''); setNewBoard(true); }} accessibilityRole="button" style={({ pressed }) => [styles.boardSelectorAction, { backgroundColor: pressed ? theme.surfaceAlt : 'transparent' }]}>
              <Icon name="plus" size={18} color={theme.accent} /><Text style={[styles.boardSelectorActionText, { color: theme.accent }]}>Create new board</Text>
            </Pressable>
            {playback.active ? <Pressable onPress={() => { stop(); closeBoardSelector(); }} accessibilityRole="button" style={({ pressed }) => [styles.boardSelectorAction, { backgroundColor: pressed ? theme.surfaceAlt : 'transparent' }]}>
              <Icon name="stop" size={18} color={theme.danger} /><Text style={[styles.boardSelectorActionText, { color: theme.danger }]}>Stop playback</Text>
            </Pressable> : null}
          </View>
        </KeyboardAvoidingView>
      </View>}
    </Modal>

    <Modal visible={Boolean(popup)} transparent animationType="none" statusBarTranslucent onRequestClose={() => { setPopup(null); setSelectedPad(null); }}>
      <View style={styles.popupRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => { setPopup(null); setSelectedPad(null); }} accessibilityRole="button" accessibilityLabel="Close menu" />
        {popup ? <View style={[styles.popup, { left: popupLeft, top: popupTop, width: popupWidth, maxHeight: popupMaxHeight, backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ScrollView style={{ maxHeight: popupMaxHeight - 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {popup.kind === 'quick' ? <>
              {popupRow('Import audio or video', 'file', () => chooseQuickAction('file'), false, quickAction === 'file')}
              {popupRow('Record microphone', 'mic', () => chooseQuickAction('record'), false, quickAction === 'record')}
              {popupRow('Record device audio', 'music', () => chooseQuickAction('device-audio'), false, quickAction === 'device-audio')}
              {popupRow('Open library', 'library', () => chooseQuickAction('library'), false, quickAction === 'library')}
            </> : null}
            {popup.kind === 'pad' ? <>
              {popupRow('Replace sound', 'music', () => setPopup({ ...popup, kind: 'replace' }), !popup.pad?.pad.clipId)}
              {popupRow('Rename', 'pencil', () => {
                if (!popup.pad) return;
                const clip = popup.pad.pad.clipId ? clipById.get(popup.pad.pad.clipId) : undefined;
                setSelectedPad(popup.pad); setRename(popup.pad.pad.label ?? clip?.title ?? ''); setRenameOpen(true); setPopup(null);
              })}
              {popupRow('Move to board', 'controller', () => setPopup({ ...popup, kind: 'move' }), !popup.pad?.pad.clipId || collection.boards.length < 2)}
              {popup.pad?.pad.clipId && onPlaybackOptions ? popupRow('Playback options', 'music', () => { const id = popup.pad?.pad.clipId; setPopup(null); if (id) onPlaybackOptions(id); }) : null}
              {popupRow('Clear pad', 'close', () => {
                const target = popup.pad;
                if (!target?.pad.clipId) return;
                setPopup(null);
                Alert.alert('Clear this pad?', 'The sound will stay in your Library.', [
                  { text: 'Cancel', style: 'cancel', onPress: () => setSelectedPad(null) },
                  { text: 'Clear pad', style: 'destructive', onPress: () => {
                    stopPad(`${target.boardId}:${target.pad.id}`);
                    try { onChange(clearPad(target.boardId, target.pad.id)); } catch (error) { Alert.alert('Could not clear pad', error instanceof Error ? error.message : 'Try again.'); }
                    setSelectedPad(null);
                  } },
                ]);
              }, !popup.pad?.pad.clipId)}
            </> : null}
            {popup.kind === 'replace' && popup.pad ? <>
              {popupRow('Choose local file', 'file', () => { const target = popup.pad!; stopPad(`${target.boardId}:${target.pad.id}`); setPopup(null); setSelectedPad(null); onCreate(target.boardId, target.pad.id, 'file'); })}
              {popupRow('Open library', 'library', () => { const target = popup.pad!; stopPad(`${target.boardId}:${target.pad.id}`); setPopup(null); setSelectedPad(null); onOpenLibrary({ boardId: target.boardId, padId: target.pad.id }); })}
            </> : null}
            {popup.kind === 'move' && popup.pad ? collection.boards.filter((board) => board.id !== popup.pad?.boardId).map((board) => popupRow(board.name, 'controller', () => moveSelectedPad(board))): null}
          </ScrollView>
        </View> : null}
      </View>
    </Modal>

    <Modal visible={newBoard || renameOpen} transparent animationType="fade" onRequestClose={() => { setNewBoard(false); setRenameOpen(false); setSelectedPad(null); }}>
      <View style={styles.dialogScrim}><Panel theme={theme} style={styles.dialog}>
        <Heading title={newBoard ? 'Create board' : 'Rename pad'} theme={theme} />
        <TextInput value={newBoard ? boardName : rename} onChangeText={newBoard ? setBoardName : setRename} placeholder={newBoard ? 'Board name' : 'Pad name'} placeholderTextColor={theme.muted} maxLength={newBoard ? 40 : 100} autoFocus selectionColor={theme.focus} style={[styles.nameInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.raised }]} />
        {!newBoard && selectedPad?.pad.label ? <ActionButton label="Use sound name" onPress={() => {
          try { onChange(renamePad(selectedPad.boardId, selectedPad.pad.id, undefined)); }
          catch (error) { Alert.alert('Could not update pad', error instanceof Error ? error.message : 'Try again.'); }
          setRenameOpen(false); setSelectedPad(null);
        }} theme={theme} variant="quiet" /> : null}
        <View style={styles.actions}>
          <ActionButton label="Cancel" onPress={() => { setNewBoard(false); setRenameOpen(false); setSelectedPad(null); }} theme={theme} />
          <ActionButton label={newBoard ? 'Create board' : 'Save name'} onPress={() => { if (newBoard) createBoard(); else { finishPadRename(); } }} theme={theme} variant="primary" disabled={!(newBoard ? boardName : rename).trim()} />
        </View>
      </Panel></View>
    </Modal>
    <Modal visible={pickerTarget !== null} transparent animationType="fade" onRequestClose={() => { Keyboard.dismiss(); setPickerTarget(null); setPickerError(''); }} accessibilityViewIsModal>
      <View style={styles.pickerScrim}>
        {pickerTarget ? <KeyboardAvoidingView style={styles.pickerAvoid} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.pickerPanel, { backgroundColor: theme.background, borderColor: theme.border }]}>
            <LibraryScreen theme={theme} clips={clips} boards={collection} onPlay={(clip) => { void Promise.resolve(onPlay(clip, clip.id, active.id)).catch((error) => Alert.alert('Could not preview sound', error instanceof Error ? error.message : 'Playback could not start.')); }} onRename={() => {}} onDelete={() => {}} onAddToBoard={() => {}}
              pickerMode onPickClip={assignPickedClip} onClosePicker={() => { Keyboard.dismiss(); setPickerTarget(null); setPickerError(''); }} />
            {pickerError ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 12, lineHeight: 17 }}>{pickerError}</Text> : null}
          </View>
        </KeyboardAvoidingView> : null}
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 12 }, revealNotice: { flex: 1, fontSize: 12, textAlign: 'right', marginLeft: 8, fontWeight: '700' }, boardTitleRow: { minHeight: 23, marginBottom: -4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, boardTitle: { fontSize: 19, letterSpacing: 0.65, top: 1, lineHeight: 23, fontWeight: '700' }, boardControls: { flexDirection: 'row', alignItems: 'center', gap: 10 }, pressed: { transform: [{ translateY: 2 }] }, actions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }, boardViewportRow: { flex: 1, flexDirection: 'row', gap: 4, alignItems: 'stretch' },
  compactBoardSelectorRoot: { flex: 1, backgroundColor: 'transparent' }, compactBoardSelector: { position: 'absolute', borderWidth: 1, borderRadius: 14, padding: 6, overflow: 'hidden', elevation: 12, shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } }, compactBoardSelectorRow: { minHeight: 44, height: 44, borderRadius: 9, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 9 }, compactBoardSelectorLabel: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 15 }, compactBoardSelectorAction: { minHeight: 44, borderRadius: 9, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 9 }, compactBoardSelectorActionText: { fontSize: 12, fontWeight: '700' },
  boardSelectorRoot: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, backgroundColor: 'rgba(0,0,0,0.58)' }, boardSelectorKeyboard: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  boardSelector: { flexShrink: 1, alignSelf: 'center', borderWidth: 1, borderRadius: 20, padding: 16, gap: 12, elevation: 16, shadowColor: '#000000', shadowOpacity: 0.24, shadowRadius: 14, shadowOffset: { width: 0, height: 7 } },
  boardSelectorHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, boardSelectorTitle: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '800' }, boardSelectorClose: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  boardSelectorSearch: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, boardSelectorSearchInput: { flex: 1, minWidth: 0, padding: 0, fontSize: 16 },
  boardSelectorList: { flex: 1, flexShrink: 1, minHeight: 0 }, boardSelectorRow: { minHeight: 52, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 10 }, boardSelectorLabel: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontWeight: '700' }, boardSelectorEmpty: { minHeight: 84, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, boardSelectorEmptyText: { fontSize: 14, textAlign: 'center' },
  boardSelectorDivider: { height: StyleSheet.hairlineWidth, marginTop: 1 }, boardSelectorAction: { minHeight: 48, borderRadius: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }, boardSelectorActionText: { fontSize: 15, fontWeight: '800' },
  boardButton: { flex: 1, minWidth: 0, height: 49, paddingHorizontal: 11, borderRadius: 22, borderWidth: 1, flexDirection: 'row', gap: 6, alignItems: 'center' },
  boardName: { flex: 1, fontSize: 14, letterSpacing: 0.45, fontWeight: '700' }, editButton: { minHeight: 49, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 22, borderWidth: 1, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' },
  editButtonLabel: { flexShrink: 1, letterSpacing: 0.45, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  search: { minHeight: 48, borderWidth: 1, borderRadius: 24, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, paddingHorizontal: 2, fontSize: 16 }, grid: { alignContent: 'flex-start' }, gridRow: { gap: 8 },
  settingsReopen: { alignSelf: 'flex-start', minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }, preferenceRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 }, preferenceLabel: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 16, fontWeight: '800' }, preferenceGroup: { flexDirection: 'row', flexShrink: 0, gap: 4, borderRadius: 12, padding: 4 }, preferenceButton: { minWidth: 60, minHeight: 44, paddingHorizontal: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, preferenceNote: { fontSize: 11, lineHeight: 15, paddingHorizontal: 1, paddingVertical: 1 }, overlapRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 }, overlapLabel: { fontWeight: '700' }, switchTrack: { width: 42, height: 24, borderRadius: 12, padding: 3, justifyContent: 'center' }, switchThumb: { width: 18, height: 18, borderRadius: 9 }, loadMore: { minHeight: 48, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, pageNav: { minHeight: 48, marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10 }, pageButton: { minHeight: 48, minWidth: 86, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileWrap: { position: 'relative' }, tile: { flex: 1, position: 'relative', borderRadius: 20, borderWidth: 0, padding: 4, alignItems: 'center', overflow: 'hidden' }, occupiedTile: { padding: 0 }, quickTile: { justifyContent: 'center', boxShadow: 'inset 0 2px 3px #65388617', borderWidth: 1, borderStyle: 'dashed' }, emptyTile: { padding: 0, borderStyle: 'dashed' },
  narrowQuickTile: { padding: 1, gap: 2 },
  tileLabel: { fontFamily: 'sans-serif-black', letterSpacing: 0.25, lineHeight: 16, textAlign: 'center' },
  padIdentity: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
  narrowTitle: { fontSize: 10, lineHeight: 14, includeFontPadding: false },
  narrowIdentity: { fontSize: 9, lineHeight: 11, includeFontPadding: false },
  menuButton: { position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' }, moreGlyphPosition: { position: 'absolute', top: 3, right: 5 },
  quickMenuButton: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, alignItems: 'flex-end' }, quickMenuGlyph: { marginRight: 6, marginTop: 6 },
  dragGrip: { position: 'absolute', right: 0, bottom: 0, width: 48, height: 48 }, dragGripGlyph: { position: 'absolute', right: 3, width: 16, height: 16, borderRadius: 8, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false, fontWeight: '900', fontSize: 13, lineHeight: 16 },
  tileHighlight: { ...StyleSheet.absoluteFill, borderWidth: 3, borderRadius: 20 },
  chargeRing: { ...StyleSheet.absoluteFill, borderRadius: 20 }, chargeTrack: { ...StyleSheet.absoluteFill, borderRadius: 20, borderWidth: 4, borderColor: 'rgba(37,24,57,0.82)', shadowColor: '#ffffff', shadowOpacity: 0.75, shadowRadius: 7, elevation: 6 }, chargeTop: { position: 'absolute', top: 0, left: 0, height: 6, borderTopLeftRadius: 20, backgroundColor: '#ffffff', shadowColor: '#ffffff', shadowOpacity: 1, shadowRadius: 6, elevation: 7 }, chargeRight: { position: 'absolute', top: 0, right: 0, width: 6, borderTopRightRadius: 20, backgroundColor: '#ffffff', shadowColor: '#ffffff', shadowOpacity: 1, shadowRadius: 6, elevation: 7 }, chargeBottom: { position: 'absolute', bottom: 0, right: 0, height: 6, borderBottomRightRadius: 20, backgroundColor: '#ffffff', shadowColor: '#ffffff', shadowOpacity: 1, shadowRadius: 6, elevation: 7 }, chargeLeft: { position: 'absolute', bottom: 0, left: 0, width: 6, borderBottomLeftRadius: 20, backgroundColor: '#ffffff', shadowColor: '#ffffff', shadowOpacity: 1, shadowRadius: 6, elevation: 7 }, protectedOutline: { ...StyleSheet.absoluteFill, borderRadius: 20, borderWidth: 5, borderColor: '#26183A', shadowColor: '#ffffff', shadowOpacity: 0.9, shadowRadius: 6, elevation: 5 }, protectedOutlineInner: { ...StyleSheet.absoluteFill, top: 2, left: 2, right: 2, bottom: 2, borderRadius: 11, borderWidth: 1.5, borderColor: '#ffffff' },
  scrollRailTarget: { width: 48, minWidth: 48, alignSelf: 'stretch', alignItems: 'center' }, scrollRailVisual: { width: 24, flex: 1, borderWidth: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }, scrollRailArrow: { fontSize: 14, fontWeight: '900', lineHeight: 18 }, scrollRailTrack: { flex: 1, width: 6, marginVertical: 4, borderRadius: 4, position: 'relative', alignItems: 'center' }, scrollRailThumb: { position: 'absolute', left: -4, width: 14, minHeight: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, scrollRailGrip: { color: '#ffffff', fontSize: 11, fontWeight: '900' },
  protectedDisabledOverlay: { ...StyleSheet.absoluteFill, borderRadius: 20, backgroundColor: 'rgba(62,66,76,0.24)' }, stopProtected: { position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, stopProtectedBadge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#251b39' },
  popupRoot: { flex: 1 }, popup: { position: 'absolute', borderWidth: 1, borderRadius: 14, paddingVertical: 4, overflow: 'hidden', elevation: 14, shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  popupRow: { minHeight: 48, height: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, popupLabel: { flex: 1, fontSize: 12, fontWeight: '600' },
  dialogScrim: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.58)' }, dialog: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 16 },
  pickerScrim: { flex: 1, justifyContent: 'center', padding: 12, backgroundColor: 'rgba(0,0,0,0.58)' }, pickerAvoid: { flex: 1, justifyContent: 'center' }, pickerPanel: { width: '100%', maxWidth: 440, height: '88%', maxHeight: 760, alignSelf: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8, overflow: 'hidden' },
  boardSettingsAvoid: { flex: 1, justifyContent: 'center' }, boardSettingsScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 8 }, boardSettingsDialog: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 12 }, boardSettingsHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 }, settingsIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, settingsEyebrow: { fontSize: 10, lineHeight: 15, letterSpacing: 1.1, fontWeight: '900' }, settingsTitle: { fontSize: 18, lineHeight: 23, fontWeight: '800' }, settingsClose: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, settingsIntro: { fontSize: 11, lineHeight: 16 }, settingsDivider: { height: StyleSheet.hairlineWidth, width: '100%' }, settingsFootnote: { borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9 }, renameBoardButton: { minHeight: 40, paddingHorizontal: 12, borderRadius: 12, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8 }, boardRenameForm: { gap: 10 }, boardNameInput: { minHeight: 45, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 15 }, boardOrderRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, boardOrderActions: { flexDirection: 'row', gap: 7 }, boardOrderButton: { minHeight: 44, borderRadius: 12, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, deleteBoardButton: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  nameInput: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 16 },
});
