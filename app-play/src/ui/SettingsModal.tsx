import { useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import appConfig from '../../app.json';
import openSourceNotices from '../data/openSourceNotices.json';
import { loadPlayPreferences, savePlayPreferences } from '../data/preferences';
import { exportPlayBackup, importPlayBackup } from '../media/backup';
import { setMasterVolume } from '../media/playbackEngine';
import { isDeviceAudioCaptureSupported } from '../media/deviceAudioCapture';
import { ActionButton } from './controls';
import { Icon } from './Icons';
import type { Theme, ThemeName } from './theme';
import { themes } from './theme';
import { openPrivacyPolicy as launchPrivacyPolicy } from '../onboarding/privacyLink';
import { openFeedback } from '../onboarding/feedback';
import { FREE_LIMITS, type Usage } from '../monetization/limits';
import type { BillingSnapshot } from '../monetization/playBilling';
import type { EntitlementState } from '../monetization/entitlements';
import { getUsage } from '../data/usage';
import { backupRestoreMessage } from './backupRestoreCopy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const themePickerOrder: ThemeName[] = ['Peach', 'Mint', 'Snow', 'Ice', 'Vanilla', 'Chocolate', 'Grape', 'Nut', 'Blackberry'];

function mixHex(foreground: string, background: string, foregroundWeight: number): string {
  const front = foreground.match(/^#([\da-f]{6})$/i)?.[1];
  const back = background.match(/^#([\da-f]{6})$/i)?.[1];
  if (!front || !back) return background;
  return `#${[0, 2, 4].map((offset) => Math.round(
    parseInt(back.slice(offset, offset + 2), 16) * (1 - foregroundWeight)
      + parseInt(front.slice(offset, offset + 2), 16) * foregroundWeight,
  ).toString(16).padStart(2, '0')).join('')}`;
}

export function SettingsModal({ visible, theme, appearance, bottomInset = 78, usage, boardNames, selectedBoardId, billing, entitlement, onOpenPro, onRestorePro, onAppearanceChange, onDataChanged, onBusyChange, onClose }: {
  visible: boolean; theme: Theme; appearance: ThemeName; bottomInset?: number; usage: Usage; boardNames: Array<{ id: string; name: string }>; selectedBoardId: string; billing: BillingSnapshot; entitlement: EntitlementState; onOpenPro: () => void; onRestorePro: () => void; onAppearanceChange: (value: ThemeName) => void; onDataChanged: () => void; onBusyChange: (busy: boolean) => void; onClose: () => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [masterVolume, setMasterVolumeValue] = useState(1);
  const [railWidth, setRailWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [showThemes, setShowThemes] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showNotices, setShowNotices] = useState(false);
  const [noticeSearch, setNoticeSearch] = useState('');
  const [noticePage, setNoticePage] = useState(0);
  const [selectedNoticeKey, setSelectedNoticeKey] = useState('');

  useEffect(() => {
    if (!visible) return;
    try { setMasterVolumeValue(loadPlayPreferences().masterVolume); } catch { setMasterVolumeValue(1); }
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, busy, onClose]);
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);

  function saveMaster(value: number) {
    const normalized = Math.max(0, Math.min(1, Math.round(value * 20) / 20));
    setMasterVolumeValue(normalized);
    setMasterVolume(normalized);
    try { savePlayPreferences({ masterVolume: normalized }); }
    catch (error) { Alert.alert('Could not save Playback setting', error instanceof Error ? error.message : 'Try again.'); }
  }

  async function backup(mode: 'export' | 'import') {
    if (busy) return;
    setBusy(true);
    try {
      const result = mode === 'export' ? await exportPlayBackup() : await importPlayBackup();
      if (!result) return;
      if (mode === 'export') Alert.alert('Backup exported', 'Your sounds and board settings were saved to the location you chose.');
      else {
        onDataChanged();
        let message = 'Your saved sounds and boards are ready to use.';
        try { message = backupRestoreMessage(getUsage(), entitlement.tier === 'pro'); } catch { /* the restore itself completed; keep the success message if usage cannot be read */ }
        Alert.alert('Backup restored', message);
      }
    } catch (error) { Alert.alert(mode === 'export' ? 'Could not export backup' : 'Could not restore backup', error instanceof Error ? error.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  async function reportProblem() {
    const result = await openFeedback((url) => Linking.openURL(url), (content) => Share.share(content));
    if (result === 'manual') Alert.alert('Send feedback', 'You can email support@stimmyz.app. No sound, recording, filename, or diagnostic data is attached.');
  }

  async function openPrivacyPolicy() {
    if (!(await launchPrivacyPolicy())) Alert.alert('Could not open privacy policy', 'Try opening the policy from your browser.');
  }

  const percent = Math.round(masterVolume * 100);
  const isPro = entitlement.tier === 'pro';
  const focusedBoard = boardNames.find((board) => board.id === selectedBoardId) ?? boardNames[0];
  const focusedPads = focusedBoard ? usage.placementsByBoard[focusedBoard.id] ?? 0 : 0;
  const padLimit = isPro ? '∞' : FREE_LIMITS.padsPerBoard;
  const padFill = isPro ? 100 : Math.min(100, focusedPads / FREE_LIMITS.padsPerBoard * 100);
  const localizedPrice = billing.availability === 'available' ? billing.localizedPrice : null;
  const version = appConfig.expo.version;
  const noticePageSize = 12;
  const filteredNotices = useMemo(() => {
    const query = noticeSearch.trim().toLocaleLowerCase();
    if (!query) return openSourceNotices.packages;
    return openSourceNotices.packages.filter((notice) => `${notice.name} ${notice.version} ${notice.license ?? ''}`.toLocaleLowerCase().includes(query));
  }, [noticeSearch]);
  const noticePageCount = Math.max(1, Math.ceil(filteredNotices.length / noticePageSize));
  const visibleNotices = filteredNotices.slice(noticePage * noticePageSize, (noticePage + 1) * noticePageSize);
  const selectedNotice = visibleNotices.find((notice) => `${notice.name}@${notice.version}` === selectedNoticeKey) ?? visibleNotices[0] ?? null;
  if (!visible) return null;
  const horizontalInset = windowWidth <= 365 ? 12 : 18;
  return <>
  <View style={[styles.screen, { backgroundColor: theme.background, bottom: bottomInset, paddingHorizontal: horizontalInset }]}>
    <View style={styles.pageHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to soundboard" disabled={busy} onPress={onClose}
        style={[styles.backButton, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Icon name="back" size={22} color={theme.text} />
      </Pressable>
      <View style={styles.titleGroup}>
        <Text style={[styles.eyebrow, { color: theme.accent }]}>MAKE IT YOURS</Text>
        <Text accessibilityRole="header" style={[styles.pageTitle, { color: theme.text }]}>Settings <Text style={{ color: theme.accent }}>✦</Text></Text>
      </View>
    </View>

    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <CardHeading icon="music" title="Playback" subtitle="Just the essentials" theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.volumeHeading}>
          <Text style={[styles.label, { color: theme.text }]}>Master volume</Text>
          <Text accessibilityLiveRegion="polite" style={[styles.readout, { color: theme.accent }]}>{percent}%</Text>
        </View>
        <View style={styles.sliderRow}>
          <View accessibilityRole="adjustable" accessibilityLabel="Master volume" accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent} percent` }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(event) => saveMaster(masterVolume + (event.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))}
            onTouchMove={(event) => saveMaster(event.nativeEvent.locationX / Math.max(1, railWidth))}
            onTouchEnd={(event) => saveMaster(event.nativeEvent.locationX / Math.max(1, railWidth))}
            onLayout={(event) => setRailWidth(event.nativeEvent.layout.width)} style={styles.rail}>
            <View pointerEvents="none" style={[styles.railTrack, { backgroundColor: theme.surfaceAlt }]} />
            <View pointerEvents="none" style={[styles.railFill, { width: `${percent}%`, backgroundColor: theme.accent }]} />
            <View pointerEvents="none" style={[styles.thumb, { left: `${percent}%`, backgroundColor: theme.accent }]} />
          </View>
        </View>
        <Text style={[styles.helper, { color: theme.muted }]}>Adjust soundboard loudness without changing your phone volume.</Text>
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <CardHeading icon="spark" title="Appearance" subtitle="Choose your theme" theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showThemes }} onPress={() => setShowThemes((open) => !open)} style={styles.rowButton}>
          <Icon name="spark" size={20} color={theme.accent} />
          <Text style={[styles.rowTitle, { color: theme.text }]}>Theme</Text>
          <Text style={[styles.currentTheme, { color: theme.muted }]}>{appearance}</Text>
          <View style={styles.themeArrow}><Icon name="arrow-right" size={20} color={theme.accent} /></View>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <CardHeading icon="spark" title="Stimmyz Pro" subtitle={entitlement.tier === 'pro' ? 'Pro is active' : 'More room and advanced playback'} theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={isPro ? 'View Stimmyz Pro benefits' : `Unlock Stimmyz Pro${localizedPrice ? `, ${localizedPrice}, one-time payment` : ''}`} onPress={onOpenPro}
          style={[styles.proOffer, { backgroundColor: mixHex(theme.accent, theme.surface, 0.16), borderColor: mixHex(theme.accent, theme.border, 0.32), experimental_backgroundImage: `linear-gradient(115deg, ${mixHex(theme.accent, theme.surface, 0.16)} 0%, ${theme.surface} 100%)` }]}>
          <View style={[styles.proOfferIcon, { backgroundColor: '#a4b5f6', experimental_backgroundImage: 'radial-gradient(circle at 52% 0%, #f9a0c5 0%, transparent 73%), radial-gradient(circle at 100% 55%, #f9d794 0%, transparent 70%), radial-gradient(circle at 50% 100%, #9de1d1 0%, transparent 72%)' }]}><Text style={styles.proOfferStar}>✦</Text></View>
          <View style={styles.proOfferCopy}>
            <Text style={[styles.proOfferTitle, { color: theme.text }]}>{isPro ? 'Stimmyz Pro is active' : 'Unlock your whole sound universe'}</Text>
            <Text numberOfLines={2} style={[styles.proOfferSubtitle, { color: theme.muted }]}>{isPro ? 'Unlimited product capacity and advanced playback' : `Unlimited pads, boards & sounds${localizedPrice ? ` · ${localizedPrice}` : ''}`}</Text>
          </View>
          <Icon name="arrow-right" size={20} color={theme.accent} />
        </Pressable>
        {focusedBoard ? <>
          <View style={styles.padQuotaHeading}>
            <Text numberOfLines={1} style={[styles.padQuotaLabel, { color: theme.muted }]}>Pads · {focusedBoard.name}</Text>
            <Text accessibilityLiveRegion="polite" style={[styles.padQuotaCount, { color: theme.text }]}>{focusedPads} / {padLimit}</Text>
          </View>
          <View accessibilityLabel={`${focusedBoard.name}: ${focusedPads} of ${padLimit} pads`} style={[styles.padQuotaTrack, { backgroundColor: theme.surfaceAlt }]}>
            <View style={[styles.padQuotaFill, { width: `${padFill}%`, backgroundColor: theme.accent, experimental_backgroundImage: `linear-gradient(90deg, ${theme.softGradient[0]} 0%, ${theme.accent} 100%)` }]} />
          </View>
        </> : null}
        <View accessibilityLabel="Pad placements by board" style={styles.boardUsageGrid}>
          {boardNames.map((board) => {
            const selected = board.id === (focusedBoard?.id ?? selectedBoardId);
            const count = usage.placementsByBoard[board.id] ?? 0;
            return <View key={board.id} accessible accessibilityLabel={`${board.name}: ${count} of ${padLimit} pads${selected ? ', selected board' : ''}`} style={[styles.boardUsageChip, { backgroundColor: selected ? theme.surfaceAlt : theme.surface, borderColor: selected ? theme.accent : theme.border }]}>
              <Text numberOfLines={1} style={[styles.boardUsageName, { color: theme.text }]}>{board.name}</Text>
              <Text style={[styles.boardUsageCount, { color: selected ? theme.accent : theme.muted }]}>{count} / {padLimit}</Text>
            </View>;
          })}
        </View>
        <View style={styles.usageRows}>
          <Text style={[styles.helper, { color: theme.muted }]}>Boards <Text style={{ color: theme.text, fontWeight: '900' }}>{usage.boards} / {isPro ? '∞' : FREE_LIMITS.boards}</Text></Text>
          <Text style={[styles.helper, { color: theme.muted }]}>Library <Text style={{ color: theme.text, fontWeight: '900' }}>{usage.librarySounds} / {isPro ? '∞' : FREE_LIMITS.librarySounds}</Text></Text>
        </View>
        <ActionButton label={billing.busy ? 'Checking purchase…' : 'Restore purchase'} onPress={onRestorePro} theme={theme} variant="secondary" disabled={billing.busy} />
        {billing.message ? <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: theme.muted }]}>{billing.message}</Text> : null}
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <CardHeading icon="file" title="Backup & restore" subtitle="Keep sounds and layouts when switching phones" theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <View style={styles.backupActions}>
          <ActionButton label={busy ? 'Working…' : 'Export backup'} onPress={() => void backup('export')} theme={theme} variant="secondary" disabled={busy} icon="↥" buttonStyle={styles.backupButton} />
          <ActionButton label={busy ? 'Working…' : 'Import backup'} onPress={() => void backup('import')} theme={theme} variant="secondary" disabled={busy} icon="↧" buttonStyle={styles.backupButton} />
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <CardHeading icon="spark" title="Privacy" subtitle="Your sounds stay on this device" theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Text style={[styles.helper, { color: theme.muted }]}>Stimmyz stores sounds, board settings and selected artwork in app-private storage. No usage analytics is collected by the app.</Text>
        <Pressable accessibilityRole="link" accessibilityLabel="Open Stimmyz privacy policy" onPress={() => void openPrivacyPolicy()} style={styles.policyLink}>
          <Text style={{ color: theme.text, fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' }}>Read the privacy policy</Text>
          <Text style={{ color: theme.text, fontSize: 18 }}>↗</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <CardHeading icon="file" title="About" subtitle="App version, privacy and licenses" theme={theme} />
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAbout }} onPress={() => setShowAbout((open) => !open)} style={styles.rowButton}>
          <Text style={[styles.rowTitle, { color: theme.text }]}>About Stimmyz</Text>
          <Text style={[styles.chevron, { color: theme.accent }]}>{showAbout ? '⌃' : '→'}</Text>
        </Pressable>
        {showAbout ? <View style={[styles.aboutDetails, { borderTopColor: theme.border }]}>
          <Text style={[styles.aboutLine, { color: theme.text }]}>Version {version}</Text>
          <Text style={[styles.aboutCopy, { color: theme.muted }]}>Sounds, boards and artwork are stored in this app on your device. Uninstalling the app removes that data. Exporting a backup saves a copy to the location you choose. Artwork comes from images you select in your Gallery. Google Play processes purchase details if you choose to buy Pro.</Text>
          <Text style={[styles.aboutCopy, { color: theme.muted }]}>This app uses open-source software. Its dependency notices are included below and available offline.</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showNotices }} onPress={() => setShowNotices((open) => !open)} style={styles.privacyButton}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Open-source notices ({openSourceNotices.packageCount})</Text>
            <Text style={[styles.chevron, { color: theme.accent }]}>{showNotices ? '⌃' : '→'}</Text>
          </Pressable>
          {showNotices ? <View style={[styles.noticeDetails, { borderTopColor: theme.border }]}>
            <Text style={[styles.aboutCopy, { color: theme.muted }]}>Search {openSourceNotices.packageCount} package records and select one to read its copyright, license and notice text.</Text>
            <TextInput accessibilityLabel="Search open-source packages" value={noticeSearch} onChangeText={(value) => { setNoticeSearch(value); setNoticePage(0); }} placeholder="Search packages or licenses" placeholderTextColor={theme.muted}
              style={[styles.noticeSearch, { color: theme.text, backgroundColor: theme.surfaceAlt, borderColor: theme.border }]} autoCapitalize="none" autoCorrect={false} />
            {visibleNotices.map((notice) => {
              const key = `${notice.name}@${notice.version}`;
              const selected = selectedNotice?.name === notice.name && selectedNotice.version === notice.version;
              return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${notice.name}, version ${notice.version}, license ${notice.license ?? 'not specified'}`} onPress={() => setSelectedNoticeKey(key)}
                style={[styles.noticeChoice, { backgroundColor: selected ? theme.surfaceAlt : 'transparent', borderColor: selected ? theme.accent : theme.border }]}>
                <View style={styles.noticeChoiceText}>
                  <Text numberOfLines={1} style={[styles.noticeName, { color: theme.text }]}>{notice.name}</Text>
                  <Text numberOfLines={1} style={[styles.aboutCopy, { color: theme.muted }]}>{notice.version} · {notice.license ?? 'License metadata unavailable'}</Text>
                </View>
                {selected ? <Text accessibilityLabel="Selected" style={{ color: theme.accent, fontWeight: '900' }}>✓</Text> : null}
              </Pressable>;
            })}
            {visibleNotices.length === 0 ? <Text style={[styles.aboutCopy, { color: theme.muted }]}>No packages match this search.</Text> : null}
            {noticePageCount > 1 ? <View style={styles.noticePager}>
              <Pressable accessibilityRole="button" accessibilityLabel="Previous notices page" disabled={noticePage === 0} onPress={() => setNoticePage((page) => Math.max(0, page - 1))}
                style={[styles.noticePageButton, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, opacity: noticePage === 0 ? 0.45 : 1 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>Previous</Text></Pressable>
              <Text accessibilityLiveRegion="polite" style={[styles.aboutCopy, { color: theme.muted }]}>Page {noticePage + 1} of {noticePageCount}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Next notices page" disabled={noticePage + 1 >= noticePageCount} onPress={() => setNoticePage((page) => Math.min(noticePageCount - 1, page + 1))}
                style={[styles.noticePageButton, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, opacity: noticePage + 1 >= noticePageCount ? 0.45 : 1 }]}><Text style={{ color: theme.text, fontWeight: '800' }}>Next</Text></Pressable>
            </View> : null}
            {selectedNotice ? <View style={[styles.noticeSelected, { borderTopColor: theme.border }]}>
              <Text accessibilityRole="header" style={[styles.noticeSelectedTitle, { color: theme.text }]}>{selectedNotice.name} {selectedNotice.version}</Text>
              <Text style={[styles.aboutCopy, { color: theme.muted }]}>License: {selectedNotice.license ?? 'not specified in package metadata'}</Text>
              {selectedNotice.source ? <Text selectable style={[styles.aboutCopy, { color: theme.muted }]}>Source: {selectedNotice.source}</Text> : null}
              {'buildNote' in selectedNotice && selectedNotice.buildNote ? <Text style={[styles.aboutCopy, { color: theme.muted }]}>{selectedNotice.buildNote}</Text> : null}
              {'sourceSha256' in selectedNotice && selectedNotice.sourceSha256 ? <Text selectable style={[styles.aboutCopy, { color: theme.muted }]}>Source archive SHA-256: {selectedNotice.sourceSha256}</Text> : null}
              {selectedNotice.texts.length ? selectedNotice.texts.map((noticeText) => <View key={noticeText.file} style={styles.noticeTextBlock}>
                <Text style={[styles.noticeFileName, { color: theme.accent }]}>{noticeText.file}</Text>
                <Text selectable style={[styles.noticeText, { color: theme.text }]}>{noticeText.text}</Text>
              </View>) : <Text style={[styles.aboutCopy, { color: theme.muted }]}>This package does not include a license text. The license shown above is information supplied by its publisher.</Text>}
            </View> : null}
            <Text style={[styles.aboutCopy, { color: theme.muted }]}>These notices cover libraries and tools used to build Stimmyz. Some packages provide license information without a full license text.</Text>
          </View> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPrivacy }} onPress={() => setShowPrivacy((open) => !open)} style={styles.privacyButton}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Privacy on this device</Text>
            <Text style={[styles.chevron, { color: theme.accent }]}>{showPrivacy ? '⌃' : '→'}</Text>
          </Pressable>
          {showPrivacy ? <View style={[styles.privacyDetails, { borderTopColor: theme.border }]}>
            <Text style={[styles.aboutCopy, { color: theme.muted }]}>Stimmyz stores your sounds, board settings and selected artwork in app-private storage. The app does not sync them to an account. A backup is created only when you choose Export and select a destination; that copy is managed by the destination you choose.</Text>
            <Text style={[styles.aboutCopy, { color: theme.muted }]}>Microphone recording starts only after you choose Record your voice and grant Android permission. {isDeviceAudioCaptureSupported() ? 'Device audio recording is available in this testing build; Android shows its capture consent and some apps may block capture.' : 'Device audio recording is not enabled in this build.'} Captures stay in your local Library unless you explicitly export a backup.</Text>
            <Text style={[styles.aboutCopy, { color: theme.muted }]}>The app does not attach recordings, filenames or diagnostics to a problem report. Review anything you choose to share before sending it.</Text>
          </View> : null}
          <ActionButton label="Report a problem" onPress={() => void reportProblem()} theme={theme} variant="secondary" />
        </View> : null}
      </View>
      <View style={{ height: 12 }} />
    </ScrollView>
  </View>
  <Modal visible={showThemes} transparent animationType="slide" onRequestClose={() => setShowThemes(false)} statusBarTranslucent>
    <View style={styles.themeScrim}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close theme picker" onPress={() => setShowThemes(false)} style={StyleSheet.absoluteFill} />
      <View style={[styles.themeSheet, { backgroundColor: theme.surface, borderColor: theme.border, paddingBottom: Math.max(27, insets.bottom + 12) }]}>
        <View style={styles.themeSheetHeading}>
          <Text accessibilityRole="header" style={[styles.themeSheetTitle, { color: theme.text }]}>Choose your mood <Text style={{ color: theme.accent }}>✦</Text></Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close theme picker" onPress={() => setShowThemes(false)} style={styles.themeSheetClose}><Icon name="close" size={21} color={theme.text} /></Pressable>
        </View>
        <Text style={[styles.themeSheetCopy, { color: theme.muted }]}>Nine Stimmyz themes. Your sound pad artwork and sizing stay the same.</Text>
        <ScrollView style={styles.themeOptionsScroll} contentContainerStyle={styles.themeGrid} showsVerticalScrollIndicator={false}>
          {themePickerOrder.map((name) => <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: name === appearance }} accessibilityLabel={`${name} theme`} onPress={() => onAppearanceChange(name)}
            style={[styles.themeChoice, { backgroundColor: theme.surfaceAlt, borderColor: name === appearance ? theme.accent : theme.border }]}>
            <View style={[styles.swatch, { backgroundColor: themes[name].background, borderColor: 'rgba(136,136,136,0.13)' }]} />
            <View style={styles.themeChoiceLabelRow}><Text numberOfLines={1} style={[styles.themeChoiceLabel, { color: theme.text }]}>{name}</Text>{name === appearance ? <Text accessibilityLabel="Selected" style={{ color: theme.accent, fontSize: 12, fontWeight: '900' }}>✓</Text> : null}</View>
          </Pressable>)}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={() => setShowThemes(false)} style={[styles.themeDone, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
          <Text style={[styles.themeDoneLabel, { color: theme.text }]}>Done</Text>
        </Pressable>
      </View>
    </View>
  </Modal>
  </>;
}

function CardHeading({ icon, title, subtitle, theme }: { icon: 'music' | 'spark' | 'file'; title: string; subtitle: string; theme: Theme }) {
  return <View style={styles.cardHeading}>
    <View style={styles.headingIcon}><Icon name={icon} size={23} color={theme.accent} /></View>
    <View style={styles.headingText}><Text style={[styles.cardTitle, { color: theme.text }]}>{title}</Text><Text style={[styles.cardSubtitle, { color: theme.muted }]}>{subtitle}</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 78, zIndex: 10, paddingTop: 10, paddingHorizontal: 18 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 53, marginTop: 0, marginBottom: 6 },
  backButton: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  titleGroup: { flex: 1, justifyContent: 'center' },
  eyebrow: { fontSize: 10, letterSpacing: 1.1, fontWeight: '900', lineHeight: 15 },
  pageTitle: { fontSize: 29, lineHeight: 34, fontWeight: '900', includeFontPadding: false },
  scroll: { flex: 1, minHeight: 0 },
  content: { paddingBottom: 26 },
  card: { borderWidth: 1, borderRadius: 21, paddingTop: 15, paddingHorizontal: 15, paddingBottom: 7, gap: 12, marginBottom: 14 },
  cardHeading: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 11 },
  headingIcon: { width: 26, alignItems: 'center', justifyContent: 'center' },
  headingText: { flex: 1 },
  cardTitle: { fontSize: 17, lineHeight: 21, fontWeight: '800' },
  cardSubtitle: { fontSize: 12, lineHeight: 17 },
  divider: { height: StyleSheet.hairlineWidth },
  volumeHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 },
  label: { fontSize: 14, fontWeight: '800' },
  readout: { fontSize: 14, fontWeight: '900' },
  sliderRow: { flexDirection: 'row', alignItems: 'center' },
  rail: { height: 48, flex: 1, justifyContent: 'center' },
  railTrack: { position: 'absolute', left: 0, right: 0, top: 21, height: 6, borderRadius: 3 },
  railFill: { position: 'absolute', left: 0, top: 21, height: 6, borderRadius: 3 },
  thumb: { position: 'absolute', top: 16, marginLeft: -8, width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: '#FFFFFF' },
  helper: { fontSize: 12, lineHeight: 17 },
  usageRows: { flexDirection: 'row', flexWrap: 'wrap', gap: 15 },
  proOffer: { minHeight: 68, borderWidth: 1, borderRadius: 15, paddingHorizontal: 9, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 9 },
  proOfferIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, proOfferStar: { color: '#FFFFFF', fontSize: 20, lineHeight: 24, fontWeight: '900' }, proOfferCopy: { flex: 1, minWidth: 0 }, proOfferTitle: { fontSize: 13, lineHeight: 16, fontWeight: '900' }, proOfferSubtitle: { fontSize: 10, lineHeight: 14, marginTop: 1 },
  padQuotaHeading: { minHeight: 23, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, padQuotaLabel: { flex: 1, minWidth: 0, fontSize: 11, fontWeight: '700' }, padQuotaCount: { fontSize: 11, fontWeight: '900' }, padQuotaTrack: { height: 7, borderRadius: 4, overflow: 'hidden' }, padQuotaFill: { height: '100%', borderRadius: 4 },
  boardUsageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, boardUsageChip: { width: '31%', minWidth: 82, minHeight: 50, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 6, justifyContent: 'center', gap: 2 }, boardUsageName: { fontSize: 10, lineHeight: 13, fontWeight: '800' }, boardUsageCount: { fontSize: 10, lineHeight: 13, fontWeight: '900' },
  policyLink: { minWidth: 48, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  rowButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2 },
  rowTitle: { fontSize: 14, fontWeight: '800', flexShrink: 1 },
  currentTheme: { fontSize: 12 },
  themeArrow: { marginLeft: 'auto', minWidth: 24, alignItems: 'flex-end' },
  chevron: { minWidth: 24, marginLeft: 'auto', textAlign: 'right', fontSize: 21, fontWeight: '600' },
  themeScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,7,37,0.6)' },
  themeSheet: { width: '100%', maxHeight: '82%', borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 19, paddingTop: 21, paddingBottom: 27 },
  themeSheetHeading: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  themeSheetTitle: { fontSize: 20, lineHeight: 26, fontWeight: '900' },
  themeSheetClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  themeSheetCopy: { fontSize: 12, lineHeight: 17, marginTop: 0 },
  themeOptionsScroll: { flexGrow: 0, flexShrink: 1, marginTop: 18, marginBottom: 18 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 9 },
  themeChoice: { width: '31.5%', minHeight: 84, borderWidth: 1.5, borderRadius: 13, paddingHorizontal: 7, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', gap: 7 },
  swatch: { width: 62, height: 37, maxWidth: '100%', borderRadius: 9, borderWidth: 1 },
  themeChoiceLabelRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  themeChoiceLabel: { fontSize: 12, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  themeDone: { minHeight: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, themeDoneLabel: { fontSize: 13, fontWeight: '700' },
  backupActions: { flexDirection: 'row', gap: 8 },
  backupButton: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 8 },
  aboutDetails: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 7 },
  privacyButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2 },
  privacyDetails: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 7 },
  noticeDetails: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 8 },
  noticeSearch: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, fontSize: 14 },
  noticeChoice: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 8 },
  noticeChoiceText: { flex: 1, minWidth: 0 },
  noticeName: { fontSize: 13, fontWeight: '800' },
  noticePager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  noticePageButton: { minHeight: 48, minWidth: 88, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' },
  noticeSelected: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  noticeSelectedTitle: { fontSize: 15, lineHeight: 20, fontWeight: '900' },
  noticeTextBlock: { gap: 4 },
  noticeFileName: { fontSize: 12, fontWeight: '800' },
  noticeText: { fontSize: 11, lineHeight: 15, fontFamily: 'monospace' },
  aboutLine: { fontSize: 13, fontWeight: '800' },
  aboutCopy: { fontSize: 12, lineHeight: 17 },
});
