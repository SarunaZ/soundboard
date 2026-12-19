import { Animated, Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { candyShadows, contrastForeground, iconChoices } from './theme';
import type { Theme } from './theme';
import type { LocalClip } from '../data/library';
import type { PadGradientStops } from '../data/padColors';
import { PadGradient } from './PadGradient';
import { Icon } from './Icons';

type Props = {
  clip: LocalClip | null;
  compact?: boolean;
  label: string;
  theme: Theme;
  color: string;
  foreground?: string;
  gradientStops: PadGradientStops;
  showGradient?: boolean;
  underlay?: ReactNode;
  progress?: number | null;
  artworkUri?: string | null;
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
export function SoundPad({ clip, compact, label, theme, color, foreground = contrastForeground(color), gradientStops, showGradient = true, underlay, progress = null, artworkUri: artworkUriOverride, onArtworkError, highlight, style }: Props) {
  const artworkUri = artworkUriOverride === undefined ? clip?.artworkUri : artworkUriOverride;
  const icon = iconChoices.find((item) => item.id === clip?.icon);

  return <View style={[styles.root, compact && styles.compact, style]}>
    {clip && showGradient ? <PadGradient colors={gradientStops} style={StyleSheet.absoluteFill} /> : null}
    {underlay}
    {highlight ? <Animated.View pointerEvents="none" style={[styles.pressFlash, { opacity: highlight }]} /> : null}
    {artworkUri
      ? <Image source={{ uri: artworkUri }} onError={() => onArtworkError?.(artworkUri)} resizeMode="contain" style={styles.artwork} />
      : <View style={styles.iconArea}>
        {!clip ? <Icon name="plus" size={compact ? 20 : 26} color={theme.muted} />
          : !icon || icon.id === 'music' ? <Icon name="music" size={compact ? 18 : 26} color={foreground} />
          : <Text allowFontScaling={false} style={[styles.icon, { color: foreground, fontSize: compact ? 19 : 28 }]}>{icon.glyph}</Text>}
      </View>}
    <Text accessibilityLabel={label} numberOfLines={1} ellipsizeMode="tail" style={[styles.label, compact && styles.compactLabel, !clip && { backgroundColor: 'transparent', paddingHorizontal: 0, color: theme.muted }]}>{label}</Text>
    {clip && progress !== null ? <View accessibilityLabel={`Playback progress ${Math.round(Math.max(0, Math.min(1, progress)) * 100)} percent`} style={[styles.progressTrack, { backgroundColor: `${foreground}44` }]}>
      <View style={[styles.progressFill, { width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, backgroundColor: foreground }]} />
    </View> : null}
    {clip && showGradient ? <View pointerEvents="none" style={[styles.gloss, { boxShadow: candyShadows(theme).gloss }]} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', paddingHorizontal: 9, paddingTop: 5, paddingBottom: 8, alignItems: 'center' },
  artwork: { width: '100%', maxWidth: 132, flex: 1, minHeight: 0 },
  iconArea: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  icon: { fontWeight: '800', includeFontPadding: false },
  compact: { paddingHorizontal: 4, paddingTop: 4, paddingBottom: 5 },
  compactLabel: { letterSpacing: 0, fontSize: 11, lineHeight: 18 },
  label: { color: '#1C1528', backgroundColor: '#FFFFFF', width: '100%', borderRadius: 11, overflow: 'hidden', paddingHorizontal: 3, paddingVertical: 2, fontSize: 12, fontWeight: '700', letterSpacing: 0.25, lineHeight: 20, textAlign: 'center', includeFontPadding: false },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 2 },
  pressFlash: { ...StyleSheet.absoluteFill, borderRadius: 20, backgroundColor: '#ffffff' },
  gloss: { ...StyleSheet.absoluteFill, borderRadius: 20 },
});
