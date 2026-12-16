import { Animated, Image, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { contrastForeground, iconChoices } from './theme';
import type { Theme } from './theme';
import type { LocalClip } from '../data/library';
import type { PadGradientStops } from '../data/padColors';
import { PadGradient } from './PadGradient';

type Props = {
  clip: LocalClip | null;
  label: string;
  theme: Theme;
  color: string;
  foreground?: string;
  gradientStops: PadGradientStops;
  showGradient?: boolean;
  underlay?: ReactNode;
  progress?: number | null;
  artworkUri?: string | null;
  /** Kept for existing call sites; edit controls overlay the pad without narrowing its label. */
  reserveTrailingSpace?: boolean;
  onArtworkError?: (uri: string) => void;
  highlight?: Animated.Value;
  style?: ViewStyle;
};

export type SoundPadAnimationValues = { scale: Animated.Value; opacity: Animated.Value; highlight: Animated.Value };

/** Board and preview press-in treatment. Keep playback behavior at the caller. */
export function pressSoundPadAnimation(animation: SoundPadAnimationValues, reduceMotion: boolean) {
  animation.scale.stopAnimation();
  animation.opacity.stopAnimation();
  animation.highlight.stopAnimation();
  if (reduceMotion) {
    animation.scale.setValue(1);
    animation.opacity.setValue(0.92);
    return;
  }
  Animated.parallel([
    Animated.spring(animation.scale, { toValue: 0.92, speed: 30, bounciness: 0, useNativeDriver: true }),
    Animated.timing(animation.opacity, { toValue: 0.78, duration: 85, useNativeDriver: true }),
    Animated.timing(animation.highlight, { toValue: 0.55, duration: 85, useNativeDriver: true }),
  ]).start();
}

/** Board and preview release treatment. */
export function releaseSoundPadAnimation(animation: SoundPadAnimationValues, reduceMotion: boolean) {
  if (reduceMotion) {
    animation.scale.setValue(1);
    animation.opacity.setValue(1);
    animation.highlight.setValue(0);
    return;
  }
  Animated.parallel([
    Animated.timing(animation.scale, { toValue: 1, duration: 125, useNativeDriver: true }),
    Animated.timing(animation.opacity, { toValue: 1, duration: 125, useNativeDriver: true }),
    Animated.timing(animation.highlight, { toValue: 0, duration: 160, useNativeDriver: true }),
  ]).start();
}

/** Shared occupied pad face used by the board and sound previews. The caller
 * owns its press target, sizing, and board specific overlays. */
export function SoundPad({ clip, label, theme, color, foreground = contrastForeground(color), gradientStops, showGradient = true, underlay, progress = null, artworkUri: artworkUriOverride, onArtworkError, highlight, style }: Props) {
  const { width: windowWidth } = useWindowDimensions();
  const artworkUri = artworkUriOverride === undefined ? clip?.artworkUri : artworkUriOverride;
  const isPastel = (clip?.colorIndex ?? -1) >= 15;
  const useDarkLabel = isPastel || clip?.colorIndex === 3 || clip?.colorIndex === 4;
  const icon = iconChoices.find((item) => item.id === clip?.icon)?.glyph ?? (clip ? '♫' : '＋');
  const displayLabel = label.replace(/([a-z0-9])([A-Z])/g, '$1\u200B$2');

  return <View style={[styles.root, style]}>
    {clip && showGradient ? <PadGradient colors={gradientStops} style={StyleSheet.absoluteFill} /> : null}
    {underlay}
    {highlight ? <Animated.View pointerEvents="none" style={[styles.pressFlash, { opacity: highlight }]} /> : null}
    {artworkUri
      ? <Image source={{ uri: artworkUri }} onError={() => onArtworkError?.(artworkUri)} resizeMode="contain" style={styles.artwork} />
      : <View style={styles.iconArea}><Text allowFontScaling={false} style={[styles.icon, { color: clip ? foreground : theme.muted }]}>{icon}</Text></View>}
    <View style={styles.footer}>
      <Text accessibilityLabel={label} numberOfLines={2} ellipsizeMode="tail" style={[styles.label, { color: clip ? showGradient ? useDarkLabel ? '#29233B' : '#FFFFFF' : foreground : theme.muted, fontSize: windowWidth <= 365 ? 10 : 12, textShadowColor: clip && showGradient ? useDarkLabel ? '#FFFFFF50' : '#00000033' : 'transparent', textShadowOffset: clip && showGradient ? { width: 0, height: 1 } : { width: 0, height: 0 }, textShadowRadius: clip && showGradient ? 2 : 0 }]}>{displayLabel}</Text>
      {clip && progress !== null ? <View accessibilityLabel={`Playback progress ${Math.round(Math.max(0, Math.min(1, progress)) * 100)} percent`} style={[styles.progressTrack, { backgroundColor: `${foreground}44` }]}>
        <View style={[styles.progressFill, { width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, backgroundColor: foreground }]} />
      </View> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', paddingHorizontal: 5, paddingTop: 5, paddingBottom: 9, alignItems: 'center', justifyContent: 'space-between' },
  artwork: { width: '84%', maxWidth: 132, maxHeight: '73%', flex: 1, minHeight: 0, aspectRatio: 1.127, alignSelf: 'center' },
  iconArea: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  footer: { width: '100%', minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 28, color: '#ffffff', fontWeight: '800' },
  label: { color: '#ffffff', fontSize: 12, fontWeight: '800', lineHeight: 13, textAlign: 'center', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  progressTrack: { width: '92%', height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 3 },
  progressFill: { height: '100%', borderRadius: 2 },
  pressFlash: { ...StyleSheet.absoluteFill, top: -4, bottom: -4, left: -4, right: -4, borderRadius: 14, backgroundColor: '#ffffff' },
});
