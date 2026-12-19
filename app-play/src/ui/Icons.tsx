import { Image } from 'react-native';

// Transparent masks rendered from the handoff's 24-unit SVG symbols.
const icons = {
  board: require('../../assets/stimyz/tray/board.png'),
  waveform: require('../../assets/stimyz/tray/editor.png'),
  library: require('../../assets/stimyz/tray/library.png'),
  database: require('../../assets/stimyz/tray/library.png'),
  search: require('./icons/search.png'),
  pencil: require('./icons/pencil.png'),
  controller: require('./icons/controller.png'),
  chevron: require('./icons/chevron.png'),
  more: require('./icons/more.png'),
  plus: require('./icons/plus.png'),
  file: require('./icons/file.png'),
  upload: require('./icons/upload.png'),
  video: require('./icons/video.png'),
  music: require('./icons/music.png'),
  'device-audio': require('./icons/device-audio.png'),
  'arrow-right': require('./icons/arrow-right.png'),
  mic: require('./icons/mic.png'),
  play: require('./icons/play.png'),
  pause: require('./icons/pause.png'),
  repeat: require('./icons/repeat.png'),
  stop: require('./icons/stop.png'),
  back: require('./icons/arrow.png'),
  close: require('./icons/close.png'),
  image: require('./icons/image.png'),
  sort: require('./icons/sort.png'),
  check: require('./icons/check.png'),
  settings: require('./icons/gear.png'),
  spark: require('./icons/spark.png'),
};

export type IconName = keyof typeof icons;

export function Icon({ name, size = 22, color = '#FFFFFF' }: { name: IconName; size?: number; color?: string }) {
  return <Image accessible={false} source={icons[name]} style={{ width: size, height: size, tintColor: color }} />;
}
