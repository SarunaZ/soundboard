import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Theme } from './theme';
import { HANDLE_WIDTH, handleCenter, clampEnd, clampStart, dragDeltaToTime, timeToPosition } from './waveformLayout';

export function formatTime(milliseconds: number): string {
  const total = Math.max(0, milliseconds);
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const hundredths = Math.floor((total % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function Waveform({ peaks, durationMs, startMs, endMs, previewPositionMs, previewActive = false, onChange, theme }: {
  peaks: number[]; durationMs: number; startMs: number; endMs: number; previewPositionMs?: number | null; previewActive?: boolean; onChange: (start: number, end: number) => void; theme: Theme;
}) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(1);
  const state = useRef({ startMs, endMs, durationMs, width, onChange, handle: 'start' as 'start' | 'end', grantMs: 0 });
  state.current = { ...state.current, startMs, endMs, durationMs, width, onChange };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      const current = state.current;
      const x = event.nativeEvent.locationX;
      const startX = timeToPosition(current.startMs, current.durationMs, current.width);
      const endX = timeToPosition(current.endMs, current.durationMs, current.width);
      current.handle = Math.abs(x - startX) <= Math.abs(x - endX) ? 'start' : 'end';
      current.grantMs = current.handle === 'start' ? current.startMs : current.endMs;
    },
    onPanResponderMove: (_event, gesture) => {
      const current = state.current;
      const target = current.grantMs + dragDeltaToTime(gesture.dx, current.durationMs, current.width);
      const start = current.handle === 'start' ? clampStart(target, current.endMs, current.durationMs) : current.startMs;
      const end = current.handle === 'end' ? clampEnd(target, current.startMs, current.durationMs) : current.endMs;
      current.onChange(start, end);
    },
  }), []);
  const bars = peaks.length ? Array.from({ length: Math.min(64, peaks.length) }, (_, index) => {
    const count = Math.min(64, peaks.length);
    const from = Math.floor(index * peaks.length / count);
    const to = Math.max(from + 1, Math.ceil((index + 1) * peaks.length / count));
    return Math.max(...peaks.slice(from, to));
  }) : Array.from({ length: 64 }, () => 0.08);
  const peakScale = peaks.length ? 0.64 / Math.max(0.1, ...bars) : 1;
  const startX = timeToPosition(startMs, durationMs, width);
  const endX = timeToPosition(endMs, durationMs, width);
  const playedColor = ['Chocolate', 'Grape', 'Nut', 'Blackberry'].includes(theme.name) ? theme.focus : theme.primary;
  const playheadMs = previewPositionMs == null ? startMs : Math.max(startMs, Math.min(endMs, previewPositionMs));
  const playheadX = timeToPosition(playheadMs, durationMs, width);
  const stackedTimes = fontScale > 1.2 || width < 300;
  return <View>
    <View onLayout={(event) => setWidth(Math.max(1, event.nativeEvent.layout.width))} {...pan.panHandlers}
      style={[styles.track, { backgroundColor: theme.raised }]} accessible accessibilityRole="adjustable"
      accessibilityLabel="Audio trim range. Use increment and decrement to adjust the end; use the named actions to adjust the start."
      accessibilityValue={{ min: 0, max: durationMs, now: endMs, text: `Start ${formatTime(startMs)}, end ${formatTime(endMs)}, selected ${formatTime(endMs - startMs)}` }}
      accessibilityActions={[{ name: 'increment', label: 'Move trim end later' }, { name: 'decrement', label: 'Move trim end earlier' }, { name: 'startEarlier', label: 'Move trim start earlier' }, { name: 'startLater', label: 'Move trim start later' }]}
      onAccessibilityAction={(event) => {
        const action = event.nativeEvent.actionName;
        if (action === 'increment') onChange(startMs, clampEnd(endMs + 100, startMs, durationMs));
        else if (action === 'decrement') onChange(startMs, clampEnd(endMs - 100, startMs, durationMs));
        else if (action === 'startEarlier') onChange(clampStart(startMs - 100, endMs, durationMs), endMs);
        else if (action === 'startLater') onChange(clampStart(startMs + 100, endMs, durationMs), endMs);
      }}>
      <View pointerEvents="none" style={[styles.selection, { left: startX, width: Math.max(0, endX - startX), backgroundColor: theme.accent }]} />
      <View pointerEvents="none" style={styles.bars}>{bars.map((peak, index) => {
        const ratio = (index + 0.5) / bars.length;
        const selected = ratio >= startMs / durationMs && ratio <= endMs / durationMs;
        const played = selected && previewActive && ratio <= playheadMs / durationMs;
        return <View key={index} style={[styles.bar, { height: `${Math.max(8, peak * peakScale * 100)}%`, backgroundColor: played ? playedColor : theme.muted }]} />;
      })}</View>
      <View pointerEvents="none" style={[styles.playhead, { left: playheadX, backgroundColor: theme.accent }]} />
      <View pointerEvents="none" style={[styles.handle, { left: handleCenter(startX, width), backgroundColor: theme.accent, borderColor: theme.surface, experimental_backgroundImage: 'linear-gradient(90deg, #DEBFFF 0%, #9569EB 100%)' }]} />
      <View pointerEvents="none" style={[styles.handle, { left: handleCenter(endX, width), backgroundColor: theme.accent, borderColor: theme.surface, experimental_backgroundImage: 'linear-gradient(90deg, #DEBFFF 0%, #9569EB 100%)' }]} />
    </View>
    {stackedTimes ? <View style={styles.stackedTimes}>
      <View style={styles.timeEndpoints}><Text style={[styles.timeText, { color: theme.text }]}>{formatTime(startMs)}</Text><Text style={[styles.timeText, { color: theme.text }]}>{formatTime(endMs)}</Text></View>
      <Text style={[styles.timeText, { color: theme.accent, textAlign: 'center', alignSelf: 'stretch' }]}>{formatTime(endMs - startMs)} selected</Text>
    </View> : <View style={styles.times}>
      <Text style={[styles.timeText, { color: theme.text }]}>{formatTime(startMs)}</Text>
      <Text style={[styles.timeText, { color: theme.accent }]}>{formatTime(endMs - startMs)} selected</Text>
      <Text style={[styles.timeText, { color: theme.text }]}>{formatTime(endMs)}</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  track: { height: 174, borderRadius: 16, overflow: 'hidden', justifyContent: 'center', position: 'relative', paddingHorizontal: 8 },
  selection: { position: 'absolute', top: 3, bottom: 3, opacity: 0.312 },
  bars: { height: '100%', paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', gap: 2 },
  bar: { flex: 1, minWidth: 1, maxWidth: 4, borderRadius: 5, opacity: 0.48 },
  handle: { position: 'absolute', top: -2, bottom: -2, width: HANDLE_WIDTH, marginLeft: -HANDLE_WIDTH / 2, borderRadius: 14, alignItems: 'center', justifyContent: 'center', zIndex: 2, borderWidth: 2, borderColor: '#FFFFFF' },
  playhead: { position: 'absolute', top: 2, bottom: 2, width: 3, marginLeft: -1.5, opacity: 0.95, zIndex: 1, borderRadius: 2 },
  timeText: { fontSize: 12, letterSpacing: 0.14, lineHeight: 16, fontWeight: '700' },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 9, marginBottom: 17, alignItems: 'center', gap: 4 },
  stackedTimes: { marginTop: 9, marginBottom: 17, gap: 3 }, timeEndpoints: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
