import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import type { BoardCollection } from '../data/boards';
import type { LocalClip } from '../data/library';
import { ActionButton, Panel } from './controls';
import { Icon } from './Icons';
import { candyShadows, iconChoices, type Theme } from './theme';
import { contrastForeground, mixHex, textColorForBackground } from './contrast';
import { PadGradient } from './PadGradient';
import { formatTime } from './Waveform';
import { pickGalleryArtwork } from './ArtworkPicker';
import { disposeDraftArtwork, type DraftArtwork } from '../media/artwork';
import type { SoundbiteImportResult } from '../media/soundbiteTransfer';
import { formatLibraryCount } from './libraryCount';
import { getUsage } from '../data/usage';
import { backupRestoreMessage } from './backupRestoreCopy';

type SortMode = 'az' | 'newest' | 'duration';
const sortLabels: Record<SortMode, string> = { az: 'A–Z', newest: 'Newest', duration: 'Duration' };
const LibraryRowSeparator = () => <View style={{ height: 8 }} />;

export function LibraryScreen({ theme, clips, boards, assignmentTarget = null, onPlay, onRename, onDelete, onChangeArtwork, onAddToBoard, onAssignToTarget, onImportSoundbites, onImportBackup, onPlaybackOptions, pickerMode = false, isPro = false, onPickClip, onClosePicker }: {
  theme: Theme; clips: LocalClip[]; boards: BoardCollection; onPlay: (clip: LocalClip) => void;
  onRename: (clip: LocalClip, title: string) => void; onDelete: (clip: LocalClip) => void;
  onChangeArtwork?: (clip: LocalClip, artwork: DraftArtwork | null) => void;
  onAddToBoard: (clip: LocalClip, boardId: string, padId?: string) => void;
  assignmentTarget?: { boardId: string; padId?: string; expectedClipId?: string | null } | null; onAssignToTarget?: (clip: LocalClip, target: { boardId: string; padId?: string; expectedClipId?: string | null }) => void;
  onImportSoundbites?: (signal: AbortSignal) => Promise<SoundbiteImportResult | null>;
  onImportBackup?: (signal: AbortSignal) => Promise<SoundbiteImportResult | null>;
  onPlaybackOptions?: (clip: LocalClip) => void;

  pickerMode?: boolean; isPro?: boolean; onPickClip?: (clip: LocalClip) => void; onClosePicker?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LocalClip | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [choosingBoard, setChoosingBoard] = useState(false);
  const [sort, setSort] = useState<SortMode>('newest');
  const [sortMenu, setSortMenu] = useState(false);
  const [importing, setImporting] = useState(false);
  const importController = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const [clipMenu, setClipMenu] = useState<{ clip: LocalClip; left: number; top: number; width: number } | null>(null);
  const menuButtonRefs = useRef(new Map<string, View>());
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  const [failedArtworkUris, setFailedArtworkUris] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; importController.current?.abort(); };
  }, []);
  const filtered = useMemo(() => clips
    .filter((clip) => clip.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .sort((a, b) => sort === 'newest' ? b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title) : sort === 'duration' ? a.durationMs - b.durationMs || a.title.localeCompare(b.title) : a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })), [clips, query, sort]);

  function showActions(clip: LocalClip) {
    const button = menuButtonRefs.current.get(clip.id);
    if (!button) return;
    button.measureInWindow((x, y, width, height) => {
      const menuWidth = Math.max(1, Math.min(176 * Math.min(fontScale, 1.5), windowWidth - 24));
      const menuRows = 5 + Number(Boolean(onChangeArtwork)) + Number(Boolean(assignmentTarget && onAssignToTarget));
      const menuHeight = menuRows * 40 + 8;
      const left = Math.max(12, Math.min(x + width - menuWidth, windowWidth - menuWidth - 12));
      const below = y + height + 4;
      const top = below + menuHeight <= windowHeight - 16 ? below : Math.max(12, y - menuHeight - 4);
      setClipMenu({ clip, left, top, width: menuWidth });
    });
  }
  function dismissClipMenu() { setClipMenu(null); }
  function chooseMenuAction(action: 'play' | 'rename' | 'artwork' | 'board' | 'delete' | 'target') {
    const clip = clipMenu?.clip;
    setClipMenu(null);
    if (!clip) return;
    if (action === 'play') { if (!clip.missing) onPlay(clip); return; }
    if (action === 'rename') { setSelected(clip); setTitle(clip.title); setEditing(true); return; }
    if (action === 'artwork' && onChangeArtwork) { chooseArtworkSource(clip); return; }
    if (action === 'board') { setSelected(clip); setChoosingBoard(true); return; }
    if (action === 'target' && onAssignToTarget) { onAssignToTarget(clip, assignmentTarget!); return; }
    if (action === 'delete') {
      const refs = boards.boards.reduce((sum, board) => sum + board.pads.filter((pad) => pad.clipId === clip.id).length, 0);
      Alert.alert('Delete this sound?', refs ? `This removes it from the Library and clears ${refs} board ${refs === 1 ? 'pad' : 'pads'}.` : 'This removes it from your Library.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(clip) },
      ]);
    }
  }
  async function chooseGalleryArtwork(target: LocalClip) {
    try {
      const artwork = await pickGalleryArtwork();
      if (!artwork) return;
      if (!mounted.current || !onChangeArtwork) { disposeDraftArtwork(artwork); return; }
      try { onChangeArtwork(target, artwork); }
      catch (cause) { disposeDraftArtwork(artwork); throw cause; }
    } catch (cause) {
      if (mounted.current) Alert.alert('Could not choose artwork', cause instanceof Error ? cause.message : 'Choose another image and try again.');
    }
  }
  function chooseArtworkSource(target: LocalClip) {
    Alert.alert('Change artwork', 'Choose how this sound should appear in the Board and Library.', [
      { text: 'Default', onPress: () => {
        if (!mounted.current) return;
        try { onChangeArtwork?.(target, null); }
        catch (cause) { Alert.alert('Could not restore default artwork', cause instanceof Error ? cause.message : 'Try again.'); }
      } },
      { text: 'Open gallery', onPress: () => void chooseGalleryArtwork(target) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }
  function chooseImportSource() {
    if (importing) return;
    Alert.alert('Import to Library', 'For a Stimmyz backup, select the ZIP file itself. This also restores settings.\n\nFor an old Soundboard export, select the folder containing manifest.json.', [
      { text: 'Cancel', style: 'cancel' },
      ...(onImportSoundbites ? [{ text: 'Folder', onPress: () => void importSounds(onImportSoundbites, 'folder') }] : []),
      ...(onImportBackup ? [{ text: 'ZIP file', onPress: () => void importSounds(onImportBackup, 'backup') }] : []),
    ]);
  }
  async function importSounds(importer: (signal: AbortSignal) => Promise<SoundbiteImportResult | null>, source: 'backup' | 'folder') {
    if (importing) return;
    const controller = new AbortController();
    importController.current = controller;
    setImporting(true);
    try {
      const result = await importer(controller.signal);
      if (!controller.signal.aborted && result) {
        const boards = result.boardsAdded === undefined ? '' : ` ${result.boardsAdded} ${result.boardsAdded === 1 ? 'board was' : 'boards were'} restored.`;
        let note = '';
        if (source === 'backup') {
          try { note = '\n\n' + backupRestoreMessage(getUsage(), isPro); } catch { /* The restore already succeeded. */ }
        }
        Alert.alert('Import complete', `${result.imported} ${result.imported === 1 ? 'soundbite was' : 'soundbites were'} imported. ${result.skipped} ${result.skipped === 1 ? 'existing soundbite was' : 'existing soundbites were'} skipped.${boards}${note}`);
      }
    } catch (cause) {
      if (!controller.signal.aborted && !(cause instanceof Error && cause.name === 'AbortError')) {
        const detail = cause instanceof Error ? cause.message : 'Choose a valid export and try again.';
        const missingManifest = source === 'folder' && detail.includes('does not contain a complete Soundboard transfer');
        Alert.alert(source === 'backup' ? 'Could not import ZIP' : 'Could not import Soundboard folder', missingManifest
          ? 'Choose the old Soundboard folder containing manifest.json. If you have a backup ZIP, go back to Import and choose “ZIP file” instead.'
          : detail);
      }
    } finally {
      if (importController.current === controller) importController.current = null;
      if (mounted.current) setImporting(false);
    }
  }

  return <View style={styles.root}>
    {pickerMode ? <View style={styles.modalHeading}><Text style={{ color: theme.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Choose a sound</Text><Pressable onPress={onClosePicker} accessibilityRole="button" accessibilityLabel="Close sound picker" style={styles.pickerHeaderClose}><Icon name="close" size={22} color={theme.text} /></Pressable></View> : null}
    <FlatList style={styles.libraryScroll} contentContainerStyle={styles.libraryContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      data={filtered} keyExtractor={(clip) => clip.id} initialNumToRender={12} maxToRenderPerBatch={10} windowSize={7} removeClippedSubviews
      ItemSeparatorComponent={LibraryRowSeparator}
      ListHeaderComponent={
        <>
          <View style={styles.searchRow}>
            <View style={[styles.searchWrap, { boxShadow: 'inset 0 2px 4px #65388617', backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Icon name="search" size={23} color={theme.muted} />
              <TextInput value={query} onChangeText={setQuery} placeholder="Search sounds..." placeholderTextColor={theme.muted}
                accessibilityLabel="Search library" returnKeyType="search" selectionColor={theme.focus} style={[styles.search, { color: theme.text }]} />
            </View>
            <Pressable onPress={() => setSortMenu(true)} accessibilityRole="button" accessibilityLabel={`Sort library sounds, currently ${sortLabels[sort]}`} accessibilityHint="Choose A to Z, Newest, or Duration"
              style={[styles.sortButton, { boxShadow: candyShadows(theme).circle, borderColor: theme.border, backgroundColor: theme.surfaceAlt }]}>
              <Icon name="sort" size={24} color={theme.muted} />
            </Pressable>
          </View>
          <Text style={[styles.count, { color: theme.muted }]}>{formatLibraryCount(clips.length, isPro)}</Text>
          {!pickerMode && (onImportSoundbites || onImportBackup) ? <Pressable onPress={chooseImportSource} disabled={importing} accessibilityRole="button" accessibilityLabel="Import backup or old Soundboard" style={styles.legacyTransfer}><Text style={{ color: theme.text, fontSize: 13, letterSpacing: 0.08, top: 1, textDecorationLine: 'underline' }}>{importing ? 'Importing soundbites…' : 'Import backup or old Soundboard'}</Text></Pressable> : null}
        </>
      }
      renderItem={({ item: clip }) => <Panel theme={theme} style={pickerMode ? styles.pickerRow : styles.row}>
        <View style={[styles.preview, pickerMode && styles.pickerPreview, { backgroundColor: clip.color || theme.primary }]}>
          {clip.colorEnd ? <PadGradient colors={[clip.color || theme.primary, clip.colorEnd]} style={StyleSheet.absoluteFill} /> : null}
          {clip.artworkUri && !failedArtworkUris.has(clip.artworkUri) ? <Image source={{ uri: clip.artworkUri }} onError={() => setFailedArtworkUris((current) => new Set(current).add(clip.artworkUri!))} resizeMode="cover" style={StyleSheet.absoluteFill} /> : <Text style={{ color: contrastForeground(clip.color || theme.primary), fontSize: 20, fontWeight: '800' }}>{clip.missing ? '!' : iconChoices.find((item) => item.id === clip.icon)?.glyph ?? '▶'}</Text>}
        </View>
        <View style={styles.details}><Text numberOfLines={1} style={{ color: theme.text, fontSize: 13, fontWeight: '700', letterSpacing: 0.35 }}>{clip.title}</Text>
          <Text style={{ color: textColorForBackground(theme.muted, theme.text, [theme.surface]), marginTop: 7, fontSize: 11, letterSpacing: -0.1 }}>{formatTime(clip.durationMs)} · {clip.missing ? 'File unavailable' : 'Saved offline'}</Text></View>
        {pickerMode ? <View style={styles.pickerActions}>
          <Pressable onPress={() => !clip.missing && onPlay(clip)} accessibilityRole="button" accessibilityLabel={clip.missing ? `${clip.title}, file unavailable` : `Preview ${clip.title}`} disabled={clip.missing} style={[styles.playButton, styles.pickerPlayButton, { backgroundColor: mixHex(theme.accent, theme.surfaceAlt, 0.14), opacity: clip.missing ? 0.45 : 1 }]}><Icon name="play" size={19} color={theme.text} /></Pressable>
          <Pressable onPress={() => !clip.missing && onPickClip?.(clip)} accessibilityRole="button" accessibilityLabel={clip.missing ? `${clip.title}, file unavailable` : `Add ${clip.title} to this pad`} disabled={clip.missing} style={[styles.pickButton, styles.pickerAddButton, { backgroundColor: theme.actionFill, opacity: clip.missing ? 0.45 : 1 }]}><Text style={{ color: theme.accentInk, fontSize: 12, fontWeight: '800' }}>Add</Text></Pressable>
        </View> : <>
          <Pressable onPress={() => !clip.missing && onPlay(clip)} accessibilityRole="button" accessibilityLabel={clip.missing ? `${clip.title}, file unavailable` : `Play ${clip.title}`} disabled={clip.missing} style={[styles.playButton, { backgroundColor: mixHex(theme.accent, theme.surfaceAlt, 0.14) }]}><Icon name="play" size={19} color={theme.text} /></Pressable>
          <Pressable ref={(node) => { if (node) menuButtonRefs.current.set(clip.id, node); else menuButtonRefs.current.delete(clip.id); }} onPress={() => showActions(clip)} accessibilityRole="button" accessibilityLabel={`Options for ${clip.title}`} style={styles.menu}><Icon name="more" size={22} color={theme.accent} /></Pressable>
        </>}
      </Panel>}
      ListEmptyComponent={<Panel theme={theme} style={styles.empty}><Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>{query ? 'No matches' : 'Your Library is empty'}</Text>
        <Text style={{ color: textColorForBackground(theme.muted, theme.text, [theme.surface]), lineHeight: 21 }}>{query ? 'Try a different name.' : pickerMode ? 'Save a sound to your Library before assigning it.' : 'Record or import a sound to trim and save your first clip.'}</Text>
      </Panel>}

    />

    <Modal visible={sortMenu} transparent animationType="fade" onRequestClose={() => setSortMenu(false)}>
      <View style={styles.scrim}><Panel theme={theme} style={styles.sheet}>
        <View style={styles.modalHeading}><Text style={{ color: theme.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Sort library</Text><Pressable onPress={() => setSortMenu(false)} accessibilityRole="button" accessibilityLabel="Close sort options"><Text style={{ color: theme.text, fontSize: 24 }}>×</Text></Pressable></View>
        {(['az', 'newest', 'duration'] as const).map((option) => <ActionButton key={option} label={`${sortLabels[option]}${sort === option ? ' · Current' : ''}`} onPress={() => { setSort(option); setSortMenu(false); }} theme={theme} variant={sort === option ? 'primary' : 'secondary'} />)}
      </Panel></View>
    </Modal>

    <Modal visible={Boolean(clipMenu)} transparent animationType="fade" statusBarTranslucent onRequestClose={dismissClipMenu}>
      <View style={styles.menuModal}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismissClipMenu} accessibilityRole="button" accessibilityLabel="Close sound options" />
        {clipMenu ? <View style={[styles.clipMenu, { left: clipMenu.left, top: clipMenu.top, width: clipMenu.width, backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MenuItem label="Play" icon="play" theme={theme} disabled={clipMenu.clip.missing} onPress={() => chooseMenuAction('play')} />
          {onPlaybackOptions ? <MenuItem label="Playback options" icon="play" theme={theme} disabled={clipMenu.clip.missing} onPress={() => { const clip = clipMenu.clip; dismissClipMenu(); onPlaybackOptions(clip); }} /> : null}
          {assignmentTarget && onAssignToTarget ? <MenuItem label={assignmentTarget.padId ? 'Use for selected pad' : 'Add to this board'} icon="board" theme={theme} onPress={() => chooseMenuAction('target')} /> : null}
          <MenuItem label="Rename" icon="pencil" theme={theme} onPress={() => chooseMenuAction('rename')} />
          {onChangeArtwork ? <MenuItem label="Change artwork" icon="image" theme={theme} onPress={() => chooseMenuAction('artwork')} /> : null}
          <MenuItem label="Add to board" icon="plus" theme={theme} onPress={() => chooseMenuAction('board')} />
          <MenuItem label="Delete" icon="close" theme={theme} destructive onPress={() => chooseMenuAction('delete')} />
        </View> : null}
      </View>
    </Modal>

    <Modal visible={Boolean(selected) && editing} transparent animationType="fade" onRequestClose={() => { setSelected(null); setEditing(false); }}>
      <View style={styles.scrim}><Panel theme={theme} style={styles.dialog}>
        <View style={styles.modalHeading}><Text numberOfLines={1} style={{ color: theme.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Rename sound</Text><Pressable onPress={() => { setSelected(null); setEditing(false); }} accessibilityRole="button" accessibilityLabel="Close rename dialog"><Icon name="close" size={22} color={theme.text} /></Pressable></View>
        <TextInput value={title} onChangeText={setTitle} placeholder="Sound name" placeholderTextColor={theme.muted} maxLength={100} autoFocus selectionColor={theme.focus}
          style={[styles.nameInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.raised }]} />
        <ActionButton label="Save name" onPress={() => { if (selected && title.trim()) onRename(selected, title); setSelected(null); setEditing(false); }} theme={theme} variant="primary" disabled={!title.trim()} />
      </Panel></View>
    </Modal>

    <Modal visible={choosingBoard && Boolean(selected)} transparent animationType="fade" onRequestClose={() => { setChoosingBoard(false); setSelected(null); }}>
      <View style={styles.scrim}><Panel theme={theme} style={styles.dialog}>
        <View style={styles.modalHeading}><Text style={{ color: theme.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Add to board</Text><Pressable onPress={() => { setChoosingBoard(false); setSelected(null); }} accessibilityRole="button" accessibilityLabel="Close board choices"><Icon name="close" size={22} color={theme.text} /></Pressable></View>
        <Text style={{ color: theme.muted }}>Choose a board. The sound will use its next empty pad.</Text>
        <ScrollView
          style={[styles.boardChoiceScroll, { maxHeight: windowHeight * 0.55 }]}
          contentContainerStyle={styles.boardChoiceList}
          keyboardShouldPersistTaps="handled"
        >
          {boards.boards.map((board) => <ActionButton key={board.id} label={board.name} onPress={() => {
            if (selected) onAddToBoard(selected, board.id);
            setChoosingBoard(false); setSelected(null);
          }} theme={theme} />)}
        </ScrollView>
      </Panel></View>
    </Modal>
    <Modal visible={importing} transparent animationType="fade" onRequestClose={() => importController.current?.abort()} accessibilityViewIsModal>
      <View style={styles.scrim}>
        <Panel theme={theme} style={styles.importPanel}>
          <ActivityIndicator color={theme.accent} size="large" />
          <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 19, fontWeight: '800', textAlign: 'center' }}>Importing soundbites</Text>
          <Text accessibilityLiveRegion="polite" style={{ color: theme.muted, lineHeight: 20, textAlign: 'center' }}>Validating and copying audio into your private Library. Existing sounds and boards are kept; transferred boards are restored when included.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel soundbite import" onPress={() => importController.current?.abort()} style={[styles.importCancel, { borderColor: theme.border, backgroundColor: theme.surfaceAlt }]}>
            <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>Cancel import</Text>
          </Pressable>
        </Panel>
      </View>
    </Modal>
  </View>;
}

function MenuItem({ label, icon, theme, onPress, disabled = false, destructive = false }: {
  label: string; icon: 'play' | 'board' | 'pencil' | 'image' | 'plus' | 'close'; theme: Theme; onPress: () => void; disabled?: boolean; destructive?: boolean;
}) {
  const color = destructive ? theme.danger : theme.text;
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
    style={({ pressed }) => [styles.menuItem, { opacity: disabled ? 0.45 : pressed ? 0.65 : 1 }]}>
    <Icon name={icon} size={16} color={color} />
    <Text numberOfLines={1} style={{ color, fontSize: 12, fontWeight: destructive ? '700' : '500', flex: 1 }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 0 }, libraryScroll: { flex: 1 }, libraryContent: { paddingTop: 0, paddingBottom: 16 }, searchRow: { flexDirection: 'row', gap: 8, marginBottom: 13 }, searchWrap: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 24, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, search: { flex: 1, minHeight: 44, paddingHorizontal: 2, fontSize: 16 }, sortButton: { minHeight: 48, minWidth: 49, width: 49, height: 48, borderWidth: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }, legacyTransfer: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 10 }, count: { textAlign: 'right', fontSize: 12, lineHeight: 16, marginTop: -4, marginBottom: 16 }, row: { minHeight: 83, flexDirection: 'row', alignItems: 'center', padding: 10, gap: 11, borderRadius: 22 }, pickerRow: { minHeight: 108, flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8, borderRadius: 14 }, preview: { width: 61, height: 61, borderRadius: 17, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, pickerPreview: { width: 44, height: 44, borderRadius: 9 }, details: { flex: 1, minWidth: 0 }, playButton: { boxShadow: 'inset 0 2px 2px #ffffff5c, inset 0 -2px 2px #3610422b', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, pickerActions: { alignItems: 'center', gap: 4 }, pickerPlayButton: { width: 44, minHeight: 44, borderRadius: 11 }, pickerAddButton: { minWidth: 44, minHeight: 44, paddingHorizontal: 7 }, pickerHeaderClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pickButton: { minWidth: 55, minHeight: 42, borderRadius: 12, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }, menu: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'flex-start', gap: 12 }, scrim: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.62)' }, sheet: { width: '100%', maxWidth: 480, maxHeight: '90%', alignSelf: 'center', gap: 16 }, dialog: { width: '100%', maxWidth: 380, maxHeight: '90%', alignSelf: 'center', gap: 16 }, boardChoiceScroll: { flexGrow: 0, flexShrink: 1 }, boardChoiceList: { gap: 16 }, modalHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, nameInput: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 16 }, optionStack: { gap: 10 }, menuModal: { flex: 1 }, clipMenu: { position: 'absolute', paddingVertical: 4, borderWidth: 1, borderRadius: 14, elevation: 14, shadowColor: '#000', shadowOpacity: 0.32, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } }, menuItem: { minHeight: 40, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  importPanel: { width: '100%', maxWidth: 360, alignSelf: 'center', alignItems: 'center', gap: 16 }, importCancel: { minHeight: 46, minWidth: 150, paddingHorizontal: 18, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
