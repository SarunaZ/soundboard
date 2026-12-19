import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, findNodeHandle, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import type { Theme } from './theme';
import { Icon } from './Icons';
import { mixHex } from './contrast';
import { trayLayout, type TraySkin } from './trayLayout';
export type { TraySkin } from './trayLayout';
type Destination = 'board' | 'editor' | 'library';
type Props = { theme: Theme; skin: TraySkin; page: Destination; onSelect: (page: Destination) => void; disabled: boolean };
const pages: { id: Destination; label: string }[] = [{ id: 'board', label: 'Board' }, { id: 'editor', label: 'Editor' }, { id: 'library', label: 'Library' }];
// Transparent 3× captures of the supplied HTML surfaces, with 14px shadow padding.
const art = {
  light: {
    cloud: require('../../assets/stimyz/tray/cloud-light.png'), compact: require('../../assets/stimyz/tray/cloud-compact-light.png'),
    jelly: require('../../assets/stimyz/tray/jelly-light.png'), compactJelly: require('../../assets/stimyz/tray/jelly-compact-light.png'),
    sample: require('../../assets/stimyz/tray/sample-light.png'), gallery: require('../../assets/stimyz/tray/gallery-light.png'), dots: require('../../assets/stimyz/tray/dots-light.png'),
  },
  dark: {
    cloud: require('../../assets/stimyz/tray/cloud-dark.png'), compact: require('../../assets/stimyz/tray/cloud-compact-dark.png'),
    jelly: require('../../assets/stimyz/tray/jelly-dark.png'), compactJelly: require('../../assets/stimyz/tray/jelly-compact-dark.png'),
    sample: require('../../assets/stimyz/tray/sample-dark.png'), gallery: require('../../assets/stimyz/tray/gallery-dark.png'), dots: require('../../assets/stimyz/tray/dots-dark.png'),
  },
};
const glyphs = {
  board: require('../../assets/stimyz/tray/board.png'), editor: require('../../assets/stimyz/tray/editor.png'), library: require('../../assets/stimyz/tray/library.png'),
};
const darkTheme = (theme: Theme) => ['Chocolate', 'Grape', 'Nut', 'Blackberry'].includes(theme.name);
const puffInk = (theme: Theme) => darkTheme(theme) ? '#fff5fe' : '#583958';

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduced;
}
function TrayGlyph({ page, size, color }: { page: Destination; size: number; color: string }) {
  return <Image accessible={false} source={glyphs[page]} style={{ width: size, height: size, tintColor: color }} />;
}
function Surface({ source, width, height }: { source: ImageSourcePropType; width: number; height: number }) {
  return <Image accessible={false} source={source} resizeMode="stretch" style={{ position: 'absolute', left: -14, top: -14, width: width + 28, height: height + 28 }} />;
}
// Convert a stopped native keyframe clock into its current visible tab position.
function positionAt(time: number, from: number, to: number) {
  const values = [from, from + (to - from) * .55, to, to], offsets = [0, .42, .78, 1];
  const segment = time < .42 ? 0 : time < .78 ? 1 : 2;
  return values[segment] + (values[segment + 1] - values[segment]) * (time - offsets[segment]) / (offsets[segment + 1] - offsets[segment]);
}
export function StimTrey({ theme, skin, page, onSelect, disabled }: Props) {
  const { height: windowHeight } = useWindowDimensions();
  const compact = windowHeight <= 720, candy = skin === 'Marshmallow';
  const { height, bottom, sides } = trayLayout(skin, windowHeight);
  const reduced = useReducedMotion();
  const selected = pages.findIndex(item => item.id === page);
  const [width, setWidth] = useState(0);
  const [frames, setFrames] = useState({ from: selected, to: selected });
  const frameRef = useRef(frames), previous = useRef({ selected, skin }), generation = useRef(0);
  const clock = useRef(new Animated.Value(1)).current;
  const bounces = useRef(pages.map(() => new Animated.Value(1))).current;
  const artwork = darkTheme(theme) ? art.dark : art.light;
  useEffect(() => {
    const token = ++generation.current, changed = previous.current.selected !== selected, sameSkin = previous.current.skin === skin;
    previous.current = { selected, skin };
    bounces.forEach(value => { value.stopAnimation(); value.setValue(1); });
    clock.stopAnimation(time => {
      if (token !== generation.current) return;
      const from = positionAt(time, frameRef.current.from, frameRef.current.to);
      const animate = changed && sameSkin && candy && !reduced;
      const next = { from: animate ? from : selected, to: selected };
      frameRef.current = next; setFrames(next); clock.setValue(animate ? 0 : 1);
      if (animate) requestAnimationFrame(() => {
        if (token !== generation.current) return;
        Animated.timing(clock, { toValue: 1, duration: 380, easing: Easing.bezier(.27, .58, .36, 1), useNativeDriver: true }).start();
        bounces[selected].setValue(0);
        Animated.sequence([Animated.delay(80), Animated.timing(bounces[selected], { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true })]).start();
      });
    });
    return () => { generation.current++; };
  }, [selected, skin, candy, reduced, clock, bounces]);
  useEffect(() => () => { clock.stopAnimation(); bounces.forEach(value => value.stopAnimation()); }, [clock, bounces]);
  const tabWidth = width / 3;
  const translateX = clock.interpolate({ inputRange: [0, .42, .78, 1], outputRange: [frames.from, frames.from + (frames.to - frames.from) * .55, frames.to, frames.to].map(value => value * tabWidth) });
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} accessibilityRole="tablist" accessibilityLabel="Main navigation" style={[s.tray, {
    height, marginHorizontal: sides, marginBottom: bottom, backgroundColor: candy ? 'transparent' : theme.navSurface, borderTopWidth: candy ? 0 : 1, borderTopColor: theme.border,
  }]}>
    {candy && width > 0 && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Surface source={compact ? artwork.compact : artwork.cloud} width={width} height={height} />
      <Animated.View style={{ position: 'absolute', left: 0, top: height * .17, width: tabWidth, height: height * .65, transformOrigin: '50% 70%', transform: [
        { translateX }, { scaleX: clock.interpolate({ inputRange: [0, .42, .78, 1], outputRange: [1, 1.09, .96, 1] }) }, { scaleY: clock.interpolate({ inputRange: [0, .42, .78, 1], outputRange: [1, .9, 1.07, 1] }) },
      ] }}><Surface source={compact ? artwork.compactJelly : artwork.jelly} width={tabWidth} height={height * .65} /></Animated.View>
    </View>}
    {pages.map((item, index) => {
      const active = selected === index, bounce = bounces[index];
      const color = candy ? active ? '#103c43' : puffInk(theme) : active ? theme.accentText : theme.muted;
      return <Pressable key={item.id} disabled={disabled} onPress={() => onSelect(item.id)} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: active, disabled }} style={({ pressed }) => [s.tab, candy ? s.candyTab : s.classicTab, { opacity: pressed ? .85 : 1 }]}>
        <Animated.View style={{ transformOrigin: '50% 100%', transform: [
          { translateY: bounce.interpolate({ inputRange: [0, .32, .64, 1], outputRange: [0, 0, -3, 0] }) },
          { scaleX: bounce.interpolate({ inputRange: [0, .32, .64, 1], outputRange: [1, 1.1, .96, 1] }) },
          { scaleY: bounce.interpolate({ inputRange: [0, .32, .64, 1], outputRange: [1, .88, 1.08, 1] }) },
        ] }}><TrayGlyph page={item.id} size={candy ? compact ? 24 : 27 : 29} color={color} /></Animated.View>
        <Text style={{ color, fontSize: candy ? 13 : 12, lineHeight: 16, letterSpacing: candy ? 0.4 : 0, top: candy ? 1 : 0, fontFamily: active && candy ? 'sans-serif-black' : undefined, fontWeight: active && candy ? 'normal' : '700', includeFontPadding: false }}>{item.label}</Text>
        {!candy && active && <View style={[s.underline, { backgroundColor: color }]} />}
      </Pressable>;
    })}
  </View>;
}
function Sample({ theme, skin, gallery = false }: { theme: Theme; skin: TraySkin; gallery?: boolean }) {
  const [width, setWidth] = useState(gallery ? 294 : 136);
  const height = gallery ? width / 3.6 : 40, artwork = darkTheme(theme) ? art.dark : art.light;
  return <View accessible={false} pointerEvents="none" onLayout={event => setWidth(event.nativeEvent.layout.width)} style={[s.sample, gallery && { width: '100%', maxWidth: undefined, height }, skin === 'Classic' && { backgroundColor: theme.navSurface, borderTopWidth: 1, borderTopColor: theme.border }]}>
    {skin === 'Marshmallow' && <Surface source={gallery ? artwork.gallery : artwork.sample} width={width} height={height} />}
    {pages.map((item, index) => <View key={item.id} style={s.sampleIcon}><TrayGlyph page={item.id} size={gallery ? 24 : 14} color={skin === 'Classic' ? index === 0 ? theme.accentText : theme.muted : index === 0 ? '#103c43' : puffInk(theme)} /></View>)}
    {skin === 'Classic' && <View style={[s.sampleUnderline, { backgroundColor: theme.accentText }]} />}
  </View>;
}
export function TrayPicker({ theme, skin, onChange }: { theme: Theme; skin: TraySkin; onChange: (skin: TraySkin) => void }) {
  const [open, setOpen] = useState(false), reduced = useReducedMotion();
  const { height, width } = useWindowDimensions();
  const opener = useRef<View | null>(null), current = useRef<View>(null), more = useRef<View>(null), closeButton = useRef<View>(null);
  const artwork = darkTheme(theme) ? art.dark : art.light;
  const selectedFill = mixHex(theme.actionFill, theme.surface, .07);
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => {
      opener.current?.focus();
      const target = findNodeHandle(opener.current);
      if (target) AccessibilityInfo.isScreenReaderEnabled().then(enabled => { if (enabled) AccessibilityInfo.setAccessibilityFocus(target); });
    });
  };
  const choose = (value: TraySkin) => { onChange(value); close(); };
  const launch = (target: View | null) => { opener.current = target; setOpen(true); };
  return <View style={s.picker}>
    <Text style={[s.legend, { color: theme.text, borderTopColor: theme.border }]}>Stim-trey</Text>
    <View style={s.choices}>
      <Pressable ref={current} accessibilityRole="button" accessibilityLabel={`Current style: ${skin}. Open Stim-trey styles`} accessibilityState={{ expanded: open }} onPress={() => launch(current.current)} style={({ pressed }) => [s.choice, { backgroundColor: selectedFill, borderColor: theme.actionFill, boxShadow: `inset 0 0 0 1px ${theme.actionFill}`, opacity: pressed ? .9 : 1 }]}>
        <Sample theme={theme} skin={skin} />
        <View style={s.caption}><View style={[s.check, { backgroundColor: theme.actionFill }]}><Icon name="check" size={12} color={theme.accentInk} /></View><Text style={{ color: theme.text, fontSize: width <= 350 ? 12 : 13, fontWeight: '700', letterSpacing: 0.3, includeFontPadding: false }}>{skin}</Text></View>
      </Pressable>
      <Pressable ref={more} accessibilityRole="button" accessibilityLabel="More Stim-trey styles" accessibilityState={{ expanded: open }} onPress={() => launch(more.current)} style={({ pressed }) => [s.choice, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? .9 : 1 }]}>
        <View style={{ width: 64, height: 40 }}><Surface source={artwork.dots} width={64} height={40} /></View><Text style={{ color: theme.text, fontSize: width <= 350 ? 12 : 13, fontWeight: '700', letterSpacing: 0.3, includeFontPadding: false }}>More styles</Text>
      </Pressable>
    </View>
    <Modal visible={open} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={close} onShow={() => { closeButton.current?.focus(); const target = findNodeHandle(closeButton.current); if (target) AccessibilityInfo.setAccessibilityFocus(target); }}>
      <View style={s.scrim}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
        <View accessibilityViewIsModal style={[s.modal, { maxHeight: height - 32, backgroundColor: theme.surface }]}>
          <ScrollView bounces={false} contentContainerStyle={s.modalContent}>
            <View style={s.heading}><Text accessibilityRole="header" style={[s.modalTitle, { color: theme.text }]}>Stim-trey styles</Text><Pressable ref={closeButton} accessibilityRole="button" accessibilityLabel="Close styles" onPress={close} style={({ pressed }) => [s.close, { backgroundColor: theme.surfaceAlt, opacity: pressed ? .85 : 1 }]}><Icon name="close" size={20} color={theme.text} /></Pressable></View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Marshmallow. ${skin === 'Marshmallow' ? 'In use' : 'Apply'}`} accessibilityState={{ selected: skin === 'Marshmallow' }} onPress={() => choose('Marshmallow')} style={({ pressed }) => [s.styleTile, {
              backgroundColor: skin === 'Marshmallow' ? selectedFill : theme.background, borderColor: skin === 'Marshmallow' ? theme.actionFill : theme.border, boxShadow: skin === 'Marshmallow' ? `inset 0 0 0 1px ${theme.actionFill}` : undefined, opacity: pressed ? .9 : 1,
            }]}>
              <Sample theme={theme} skin="Marshmallow" gallery />
              <View style={s.styleCaption}><Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>Marshmallow</Text><View style={[s.apply, { backgroundColor: skin === 'Marshmallow' ? 'transparent' : theme.actionFill, paddingHorizontal: skin === 'Marshmallow' ? 4 : 12 }]}>
                {skin === 'Marshmallow' && <Icon name="check" size={16} color={theme.actionFill} />}<Text style={{ color: skin === 'Marshmallow' ? theme.actionFill : theme.accentInk, fontSize: 13, fontWeight: '700' }}>{skin === 'Marshmallow' ? 'In use' : 'Apply'}</Text>
              </View></View>
            </Pressable>
            {skin === 'Classic' ? <Text style={[s.baseline, { color: theme.muted }]}>Classic is in use</Text> : <Pressable accessibilityRole="button" onPress={() => choose('Classic')} style={({ pressed }) => [s.restore, pressed && { backgroundColor: theme.surfaceAlt }]}><Text style={{ color: theme.text, fontSize: 14, fontWeight: '700' }}>Restore Classic</Text></Pressable>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}
const s = StyleSheet.create({
  tray: { position: 'relative', flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  candyTab: { minHeight: 64, borderRadius: 32, gap: 4 },
  classicTab: { height: '100%', paddingTop: 10, paddingBottom: 15, paddingHorizontal: 5, gap: 6 },
  underline: { position: 'absolute', bottom: 5, width: 70, height: 4, borderRadius: 99 },
  picker: { paddingBottom: 8 },
  legend: { letterSpacing: 0.35, borderTopWidth: 1, paddingTop: 12, marginBottom: 12, fontSize: 14, lineHeight: 19, fontWeight: '800', includeFontPadding: false },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, minWidth: 0, alignItems: 'center', gap: 8, paddingTop: 8, paddingHorizontal: 4, paddingBottom: 12, borderWidth: 1, borderRadius: 16 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 17 },
  check: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  sample: { width: '100%', maxWidth: 136, height: 40, flexDirection: 'row', alignItems: 'center', position: 'relative' },
  sampleIcon: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sampleUnderline: { position: 'absolute', left: '6.66%', width: '20%', height: 2, bottom: 4, borderRadius: 2 },
  scrim: { flex: 1, backgroundColor: '#1c112664', padding: 16, alignItems: 'center', justifyContent: 'center' },
  modal: { width: '100%', maxWidth: 352, borderRadius: 24, overflow: 'hidden', boxShadow: '0 12px 32px #23143130' },
  modalContent: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  modalTitle: { flexShrink: 1, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  styleTile: { paddingTop: 16, paddingHorizontal: 12, paddingBottom: 12, borderWidth: 1, borderRadius: 20, alignItems: 'center', gap: 12 },
  styleCaption: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  apply: { minHeight: 32, paddingVertical: 4, borderRadius: 20, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  restore: { marginTop: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  baseline: { marginTop: 8, lineHeight: 44, textAlign: 'center', fontSize: 14 },
});
