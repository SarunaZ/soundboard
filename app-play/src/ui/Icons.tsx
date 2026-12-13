import { Text, View } from 'react-native';

export type IconName = 'board' | 'waveform' | 'database' | 'library' | 'device-audio' | 'controller' | 'pencil' | 'chevron' | 'close' | 'back' | 'arrow-right' | 'file' | 'mic' | 'check' | 'music' | 'image' | 'search' | 'play' | 'stop' | 'plus' | 'spark' | 'sun' | 'sort' | 'more' | 'upload' | 'video' | 'settings';

export function Icon({ name, size = 22, color = '#FFFFFF', cutColor = '#FFFFFF' }: { name: IconName; size?: number; color?: string; cutColor?: string }) {
  if (name === 'board') return <BoardIcon size={size} color={color} />;
  if (name === 'waveform') return <EditorIcon size={size} color={color} />;
  if (name === 'database' || name === 'library') return <LibraryIcon size={size} color={color} />;
  if (name === 'device-audio') return <DeviceAudioIcon size={size} color={color} />;
  if (name === 'search') return <SearchIcon size={size} color={color} />;
  if (name === 'mic') return <MicIcon size={size} color={color} />;
  if (name === 'upload') return <UploadIcon size={size * 1.12} color={color} />;
  if (name === 'file') return <FileIcon size={size} color={color} />;
  if (name === 'video') return <VideoIcon size={size} color={color} />;
  if (name === 'play') return <PlayIcon size={size} color={color} />;
  if (name === 'arrow-right') return <ArrowRightIcon size={size} color={color} />;
  if (name === 'chevron' || name === 'back') return <ChevronIcon size={size} color={color} direction={name === 'back' ? 'left' : 'down'} />;
  if (name === 'check') return <CheckIcon size={size} color={color} />;
  if (name === 'close') return <CloseIcon size={size} color={color} />;
  if (name === 'more') return <MoreIcon size={size} color={color} />;
  if (name === 'settings') return <SettingsIcon size={size} color={color} />;
  if (name === 'plus') return <PlusIcon size={size} color={color} />;
  if (name === 'controller') return <ControllerIcon size={size} color={color} cutColor={cutColor} />;
  if (name === 'pencil') return <PencilIcon size={size} color={color} />;
  if (name === 'image') return <ImageIcon size={size} color={color} />;
  if (name === 'sort') return <SortIcon size={size} color={color} />;
  if (name === 'stop') return <View accessible={false} style={{ width: size * 0.58, height: size * 0.58, borderRadius: size * 0.1, backgroundColor: color }} />;
  const glyphs: Record<'music' | 'spark' | 'sun', string> = { music: '♫', spark: '✦', sun: '☼' };
  return <Text accessible={false} style={{ color, fontSize: size, lineHeight: size * 1.12, fontWeight: '700', textAlign: 'center', includeFontPadding: false }}>{glyphs[name as 'music' | 'spark' | 'sun']}</Text>;
}

export function BoardIcon({ size = 29, color = '#8B5CF6' }: { size?: number; color?: string }) {
  const scale = size / 24;
  const tile = 9 * scale;
  return <View accessible={false} style={{ width: size, height: size }}>
    {[{ left: 2, top: 2 }, { left: 13, top: 2 }, { left: 2, top: 13 }, { left: 13, top: 13 }].map(({ left, top }, key) => <View key={key} style={{ position: 'absolute', left: left * scale, top: top * scale, width: tile, height: tile, borderRadius: 2 * scale, backgroundColor: color }} />)}
  </View>;
}

export function EditorIcon({ size = 29, color = '#8B5CF6' }: { size?: number; color?: string }) {
  const scale = size / 24;
  const bars = [{ x: 2, h: 4 }, { x: 6, h: 10 }, { x: 10, h: 20 }, { x: 14, h: 6 }, { x: 18, h: 14 }, { x: 22, h: 4 }];
  const stroke = 2.1 * scale;
  return <View accessible={false} style={{ width: size, height: size }}>
    {bars.map(({ x, h }, index) => <View key={index} style={{ position: 'absolute', left: x * scale - stroke / 2, top: (12 - h / 2) * scale, width: stroke, height: h * scale, borderRadius: stroke, backgroundColor: color }} />)}
  </View>;
}

export function LibraryIcon({ size = 29, color = '#8B5CF6' }: { size?: number; color?: string }) {
  const scale = size / 24;
  const stroke = 1.65 * scale;
  return <View accessible={false} style={{ width: size, height: size }}>
    <View style={{ position: 'absolute', left: 2.2 * scale, top: 3.2 * scale, width: 14.5 * scale, height: 15 * scale, borderWidth: stroke, borderColor: color, opacity: 0.58, borderRadius: 3 * scale }} />
    <View style={{ position: 'absolute', left: 6.5 * scale, top: 6.5 * scale, width: 15.3 * scale, height: 15 * scale, borderWidth: stroke, borderColor: color, borderRadius: 3 * scale, backgroundColor: color }} />
    <View style={{ position: 'absolute', left: 12 * scale, top: 10.3 * scale, width: 0, height: 0, borderTopWidth: 3.65 * scale, borderBottomWidth: 3.65 * scale, borderLeftWidth: 5.5 * scale, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#FFFFFF' }} />
  </View>;
}

export function DeviceAudioIcon({ size = 48, color = '#FFFFFF' }: { size?: number; color?: string }) {
  const stroke = Math.max(1.7, size * 0.06);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: size * 0.43, height: size * 0.78, borderWidth: stroke, borderColor: color, borderRadius: size * 0.11 }} />
    <View style={{ position: 'absolute', bottom: size * 0.15, width: size * 0.09, height: size * 0.09, borderRadius: size, backgroundColor: color }} />
    <View style={{ position: 'absolute', right: size * 0.07, width: size * 0.19, height: size * 0.38, borderRightWidth: stroke, borderColor: color, borderRadius: size, transform: [{ scaleX: 0.75 }] }} />
    <View style={{ position: 'absolute', right: -size * 0.015, width: size * 0.28, height: size * 0.62, borderRightWidth: stroke, borderColor: color, borderRadius: size, transform: [{ scaleX: 0.75 }] }} />
  </View>;
}

export function SearchIcon({ size, color }: { size: number; color: string }) {
  const scale = size / 24;
  const stroke = 2 * scale;
  const handleWidth = Math.sqrt(50) * scale;
  return <View accessible={false} style={{ width: size, height: size }}>
    <View style={{ position: 'absolute', top: 3.7 * scale, left: 3.7 * scale, width: 14 * scale, height: 14 * scale, borderRadius: 7 * scale, borderWidth: stroke, borderColor: color }} />
    <View style={{ position: 'absolute', left: 18.5 * scale - handleWidth / 2, top: 18.5 * scale - stroke / 2, width: handleWidth, height: 2.2 * scale, backgroundColor: color, borderRadius: stroke, transform: [{ rotate: '45deg' }] }} />
  </View>;
}

export function MicIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.6, size * 0.08);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', top: size * 0.06, width: size * 0.3, height: size * 0.53, borderRadius: size, borderWidth: stroke, borderColor: color }} />
    <View style={{ position: 'absolute', top: size * 0.24, width: size * 0.66, height: size * 0.42, borderLeftWidth: stroke, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, borderBottomLeftRadius: size * 0.38, borderBottomRightRadius: size * 0.38 }} />
    <View style={{ position: 'absolute', bottom: size * 0.05, width: stroke, height: size * 0.2, backgroundColor: color }} />
    <View style={{ position: 'absolute', bottom: size * 0.04, width: size * 0.38, height: stroke, borderRadius: stroke, backgroundColor: color }} />
  </View>;
}

export function UploadIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.8, size * 0.075);
  const arrowHead = size * 0.3;
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', top: size * 0.08, width: stroke, height: size * 0.52, backgroundColor: color, borderRadius: stroke }} />
    <View style={{ position: 'absolute', top: size * 0.035, width: arrowHead, height: arrowHead, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, transform: [{ rotate: '225deg' }] }} />
    <View style={{ position: 'absolute', bottom: size * 0.08, left: size * 0.12, width: size * 0.76, height: size * 0.32, borderLeftWidth: stroke, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, borderBottomLeftRadius: size * 0.12, borderBottomRightRadius: size * 0.12 }} />
  </View>;
}

export function FileIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.6, size * 0.08);
  return <View accessible={false} style={{ width: size * 0.72, height: size * 0.86, borderWidth: stroke, borderColor: color, borderRadius: size * 0.05, overflow: 'visible' }}>
    <View style={{ position: 'absolute', top: -stroke, right: -stroke, width: size * 0.28, height: size * 0.28, borderLeftWidth: stroke, borderBottomWidth: stroke, borderColor: color, backgroundColor: 'transparent' }} />
  </View>;
}

export function VideoIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.6, size * 0.08);
  return <View accessible={false} style={{ width: size * 0.82, height: size * 0.68, borderWidth: stroke, borderColor: color, borderRadius: size * 0.13, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 0, height: 0, borderTopWidth: size * 0.19, borderBottomWidth: size * 0.19, borderLeftWidth: size * 0.3, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: color, marginLeft: size * 0.05 }} />
  </View>;
}

export function PlayIcon({ size, color }: { size: number; color: string }) {
  return <View accessible={false} style={{ width: 0, height: 0, borderTopWidth: size * 0.42, borderBottomWidth: size * 0.42, borderLeftWidth: size * 0.65, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: color, marginLeft: size * 0.08 }} />;
}

export function ChevronIcon({ size, color, direction }: { size: number; color: string; direction: 'left' | 'down' }) {
  const corner = size * 0.36;
  const stroke = Math.max(1.8, size * 0.1);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: corner, height: corner, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, transform: [{ rotate: direction === 'left' ? '135deg' : '45deg' }] }} />
  </View>;
}

export function ArrowRightIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.6, size * 0.08);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', left: size * 0.1, width: size * 0.76, height: stroke, backgroundColor: color, borderRadius: stroke }} />
    <View style={{ position: 'absolute', right: size * 0.08, width: size * 0.34, height: size * 0.34, borderTopWidth: stroke, borderRightWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }} />
  </View>;
}

export function CheckIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.8, size * 0.1);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: size * 0.33, height: stroke, borderRadius: stroke, backgroundColor: color, transform: [{ rotate: '45deg' }], marginLeft: -size * 0.18, marginTop: size * 0.1 }} />
    <View style={{ position: 'absolute', width: size * 0.54, height: stroke, borderRadius: stroke, backgroundColor: color, transform: [{ rotate: '-48deg' }], marginLeft: size * 0.1, marginTop: -size * 0.08 }} />
  </View>;
}

export function CloseIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.7, size * 0.095);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: size * 0.76, height: stroke, borderRadius: stroke, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
    <View style={{ position: 'absolute', width: size * 0.76, height: stroke, borderRadius: stroke, backgroundColor: color, transform: [{ rotate: '-45deg' }] }} />
  </View>;
}

export function MoreIcon({ size, color }: { size: number; color: string }) {
  const scale = size / 24;
  const dot = 4 * scale;
  return <View accessible={false} style={{ width: size, height: size }}>
    {[5, 12, 19].map((y) => <View key={y} style={{ position: 'absolute', left: 12 * scale - dot / 2, top: y * scale - dot / 2, width: dot, height: dot, borderRadius: dot, backgroundColor: color }} />)}
  </View>;
}

export function PlusIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.8, size * 0.095);
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: size * 0.76, height: stroke, borderRadius: stroke, backgroundColor: color }} />
    <View style={{ position: 'absolute', width: stroke, height: size * 0.76, borderRadius: stroke, backgroundColor: color }} />
  </View>;
}

export function ControllerIcon({ size, color, cutColor = '#FFFFFF' }: { size: number; color: string; cutColor?: string }) {
  return <View accessible={false} style={{ width: size, height: size * 0.7, borderRadius: size * 0.24, backgroundColor: color, alignItems: 'center', justifyContent: 'center', marginVertical: size * 0.15 }}>
    <View style={{ position: 'absolute', left: size * 0.13, width: size * 0.29, height: size * 0.07, borderRadius: 1, backgroundColor: cutColor }} />
    <View style={{ position: 'absolute', left: size * 0.24, width: size * 0.07, height: size * 0.29, borderRadius: 1, backgroundColor: cutColor }} />
    <View style={{ position: 'absolute', right: size * 0.15, top: size * 0.16, width: size * 0.08, height: size * 0.08, borderRadius: size, backgroundColor: cutColor }} />
    <View style={{ position: 'absolute', right: size * 0.1, top: size * 0.31, width: size * 0.08, height: size * 0.08, borderRadius: size, backgroundColor: cutColor }} />
  </View>;
}

export function PencilIcon({ size, color }: { size: number; color: string }) {
  return <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: size * 0.68, height: size * 0.2, borderWidth: Math.max(1.2, size * 0.06), borderColor: color, borderRadius: size * 0.04, transform: [{ rotate: '-45deg' }] }} />
    <View style={{ position: 'absolute', bottom: size * 0.17, left: size * 0.18, width: size * 0.22, height: size * 0.12, borderTopWidth: Math.max(1.2, size * 0.06), borderLeftWidth: Math.max(1.2, size * 0.06), borderColor: color, transform: [{ rotate: '-45deg' }] }} />
  </View>;
}

export function ImageIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.5, size * 0.08);
  return <View accessible={false} style={{ width: size * 0.86, height: size * 0.7, borderWidth: stroke, borderColor: color, borderRadius: size * 0.12, overflow: 'hidden' }}>
    <View style={{ position: 'absolute', left: size * 0.15, top: size * 0.12, width: size * 0.12, height: size * 0.12, borderRadius: size, backgroundColor: color }} />
    <View style={{ position: 'absolute', bottom: -size * 0.08, left: size * 0.04, width: size * 0.48, height: size * 0.35, borderTopWidth: stroke, borderLeftWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }} />
    <View style={{ position: 'absolute', bottom: -size * 0.07, right: size * 0.03, width: size * 0.37, height: size * 0.28, borderTopWidth: stroke, borderLeftWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }} />
  </View>;
}

export function SortIcon({ size, color }: { size: number; color: string }) {
  const stroke = Math.max(1.4, size * 0.07);
  return <View accessible={false} style={{ width: size, height: size, justifyContent: 'center' }}>
    {[0, 1, 2].map((key) => <View key={key} style={{ width: size * (0.48 - key * 0.12), height: stroke, borderRadius: stroke, backgroundColor: color, marginVertical: size * 0.07 }} />)}
    <View style={{ position: 'absolute', right: size * 0.22, top: size * 0.12, width: stroke, height: size * 0.7, backgroundColor: color }} />
    <View style={{ position: 'absolute', right: size * 0.08, bottom: size * 0.1, width: size * 0.28, height: size * 0.28, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }} />
  </View>;
}

export function SettingsIcon({ size, color }: { size: number; color: string }) {
  const scale = size / 24;
  const stroke = 2 * scale;
  const teeth = [
    { left: 10.2, top: 1.5, angle: 0 }, { left: 10.2, top: 19.5, angle: 0 },
    { left: 1.5, top: 10.2, angle: 90 }, { left: 19.5, top: 10.2, angle: 90 },
    { left: 3.1, top: 3.1, angle: 45 }, { left: 15.9, top: 3.1, angle: -45 },
    { left: 3.1, top: 15.9, angle: -45 }, { left: 15.9, top: 15.9, angle: 45 },
  ];
  return <View accessible={false} style={{ width: size, height: size }}>
    <View style={{ position: 'absolute', left: 4.5 * scale, top: 4.5 * scale, width: 15 * scale, height: 15 * scale, borderWidth: stroke, borderColor: color, borderRadius: 8 * scale }} />
    <View style={{ position: 'absolute', left: 9 * scale, top: 9 * scale, width: 6 * scale, height: 6 * scale, borderWidth: stroke, borderColor: color, borderRadius: 4 * scale }} />
    {teeth.map(({ left, top, angle }, index) => <View key={index} style={{ position: 'absolute', left: left * scale, top: top * scale, width: 4.5 * scale, height: 4.5 * scale, borderRadius: scale, backgroundColor: color, transform: [{ rotate: `${angle}deg` }] }} />)}
  </View>;
}
